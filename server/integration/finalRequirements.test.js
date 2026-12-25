/** End-to-end release acceptance on a new, disposable MongoDB database. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { Attendance, Holiday, Request, Shift, Store, User } from '../src/models.js';
import { dayKey, dailyCutoff } from '../src/rules.js';
import { closeOverdueAttendance } from '../src/services/autoCheckout.js';

test('final requirements: password recovery, multiple managers, employee exit, GPS and auto-checkout', async t => {
  if (!process.env.TEST_MONGO_URI) throw Error('Use a disposable MongoDB server with TEST_MONGO_URI.');
  const dbName = 'uma_test_' + randomUUID().replaceAll('-','');
  process.env.JWT_SECRET = randomUUID()+randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI,{dbName,serverSelectionTimeoutMS:10000});
  let server;
  try {
    await Promise.all([Attendance,Holiday,Request,Shift,Store,User].map(m=>m.init()));
    const [a,b] = await Store.create([{code:'T1',name:'Store One',lat:22.57,lng:88.36},{code:'T2',name:'Store Two',lat:22.6,lng:88.4}]);
    const shift = await Shift.create({commonKey:'workforce',name:'Common shift',start:'10:00',end:'19:00',maxBreaks:2});
    const pwd = 'Integration!Password1', next = 'Integration!Password2';
    const passwordHash = await bcrypt.hash(pwd,4);
    const today = dayKey();
    const yesterday = dayKey(new Date(Date.now()-86400000));
    const tomorrow = dayKey(new Date(Date.now()+86400000));
    const create = (employeeId,role,store,status='active') => User.create({employeeId,name:employeeId,role,store:store?._id,status,shift:shift._id,joiningDate:'2025-01-01',passwordHash});
    const [admin,m1,m2,m3,e1,e2,disabled] = await Promise.all([
      create('TADMIN','admin',null),create('TM1','manager',a),create('TM2','manager',a),create('TM3','manager',b),
      create('TE1','employee',a),create('TE2','employee',b),create('TD','employee',a,'disabled')
    ]);
    server = createApp().listen(0,'127.0.0.1');
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
    const base='http://127.0.0.1:'+server.address().port+'/api';
    async function call(path,method='GET',token='',body) {
      const r = await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      const data = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
      return {status:r.status,data};
    }
    async function login(user,password=pwd) {
      const r = await call('/auth/login','POST','',{employeeId:user.employeeId,password});
      assert.equal(r.status,200,JSON.stringify(r.data));return r.data.token;
    }
    const tokens=await Promise.all([admin,m1,m2,m3,e1,e2].map(x=>login(x)));
    const [ad,one,two,other,employee,employee2] = tokens;
    const reset=(actor,target)=>call('/users/'+target._id+'/reset-password','POST',actor,{});
    let requestId;
    await t.test('two managers see same request; exactly one decision; other store blocked',async()=>{
      const r=await call('/requests','POST',employee,{kind:'leave',from:tomorrow,to:tomorrow,reason:'Test approved leave'});
      assert.equal(r.status,201);requestId=r.data._id;
      for(const token of [one,two,ad]) assert.ok((await call('/requests','GET',token)).data.some(x=>x._id===requestId));
      assert.ok(!(await call('/requests','GET',other)).data.some(x=>x._id===requestId));
      const review=token=>call('/requests/'+requestId+'/review','PATCH',token,{status:'approved'});
      assert.equal((await review(other)).status,403);
      const outcomes=await Promise.all([review(one),review(two),review(ad)]);
      assert.deepEqual(outcomes.map(x=>x.status).sort(),[200,409,409]);
      const calendar=await call('/attendance/calendar?month='+tomorrow.slice(0,7),'GET',employee);
      assert.equal(calendar.data.find(x=>x.day===tomorrow).status,'leave');
      await Holiday.create({day:tomorrow,name:'Test holiday'});
      const holiday=await call('/attendance/calendar?month='+tomorrow.slice(0,7),'GET',employee);
      assert.equal(holiday.data.find(x=>x.day===tomorrow).status,'holiday');
    });
    await t.test('holiday leave validation, multi-day counts and cross-store holiday visibility',async()=>{
      const plus=n=>dayKey(new Date(Date.now()+n*86400000));
      const later=plus(3), end=plus(4);
      const submit=(from,to)=>call('/requests','POST',employee2,{kind:'leave',from,to,reason:'Test holiday exclusions'});
      assert.equal((await submit(tomorrow,tomorrow)).status,400);
      const mixed=await submit(tomorrow,plus(2));
      assert.equal(mixed.status,201);
      assert.equal((await call('/requests/'+mixed.data._id+'/review','PATCH',other,{status:'approved'})).status,200);
      const list=await call('/requests','GET',employee2);
      assert.equal(list.data.find(x=>x._id===mixed.data._id).leaveDays,1);
      const pending=await submit(later,end);
      assert.equal(pending.status,201);
      for(const date of [later,end]) await Holiday.create({day:date,name:'New test holiday'});
      const path='/requests/'+pending.data._id+'/review';
      assert.equal((await call(path,'PATCH',ad,{status:'approved'})).status,400);
      assert.equal((await call(path,'PATCH',ad,{status:'rejected',note:'Now holidays'})).status,200);
      const cal=await call('/attendance/calendar?month='+tomorrow.slice(0,7),'GET',employee2);
      assert.equal(cal.data.find(x=>x.day===tomorrow).holiday,'Test holiday');
      assert.equal(cal.data.find(x=>x.day===tomorrow).status,'holiday');
      await Holiday.create({day:plus(2),name:'Added after approval'});
      const updated=await call('/requests','GET',employee2);
      assert.equal(updated.data.find(x=>x._id===mixed.data._id).leaveDays,0);
    });
    await t.test('manager personal request must go to admin; half-day without record is projected',async()=>{
      const r=await call('/requests','POST',one,{kind:'half-day',from:yesterday,to:yesterday,reason:'Half day'});
      assert.equal(r.status,201);
      const path='/requests/'+r.data._id+'/review';
      assert.equal((await call(path,'PATCH',one,{status:'approved'})).status,403);
      assert.equal((await call(path,'PATCH',two,{status:'approved'})).status,403);
      assert.equal((await call(path,'PATCH',ad,{status:'approved'})).status,200);
      const cal=await call('/attendance/calendar?month='+yesterday.slice(0,7),'GET',one);
      const half=cal.data.find(x=>x.day===yesterday);
      assert.equal(half.status,'half-day');assert.equal(half.attendance,null);
      assert.equal((await call('/requests','POST',employee,{kind:'week-off',from:today,to:today,reason:'Obsolete'})).status,400);
    });
    await t.test('manager check-in, GPS accuracy, two breaks, cross-store checkout and personal calendar',async()=>{
      const selfie='data:image/jpeg;base64,'+(await sharp({create:{width:32,height:32,channels:3,background:'#c1d5a4'}}).jpeg().toBuffer()).toString('base64');
      const geo={lat:a.lat,lng:a.lng,accuracy:10};
      assert.equal((await call('/attendance/check-in','POST',one,{...geo,accuracy:161,selfie})).status,400);
      assert.equal((await call('/attendance/check-in','POST',one,{...geo,selfie})).status,201);
      for(let i=0;i<2;i++){
        assert.equal((await call('/attendance/break-start','POST',one,{})).status,200);
        assert.equal((await call('/attendance/break-end','POST',one,{lat:0,lng:0,accuracy:10})).status,403);
        assert.equal((await call('/attendance/break-end','POST',one,geo)).status,200);
      }
      assert.equal((await call('/attendance/break-start','POST',one,{})).status,409);
      assert.equal((await call('/attendance/check-out','POST',one,{lat:b.lat,lng:b.lng,accuracy:10})).status,200);
      const own=await call('/attendance/calendar?month='+today.slice(0,7),'GET',one);
      assert.equal(own.data.find(x=>x.day===today).attendance.breaks.length,2);
      assert.equal((await call('/attendance/calendar?month='+today.slice(0,7)+'&employee='+m1._id,'GET',two)).status,403);
    });
    await t.test('password reset privileges, single-use recovery, old password and session revoked',async()=>{
      assert.equal((await reset(other,e1)).status,403);
      assert.equal((await reset(employee,e2)).status,403);
      assert.equal((await reset(one,m2)).status,403);
      assert.equal((await reset(ad,disabled)).status,403);
      const resetResult=await reset(two,e1);
      assert.equal(resetResult.status,200);
      const temp=resetResult.data.temporaryPassword;
      assert.ok(new Date(resetResult.data.expiresAt)>new Date());
      assert.equal((await call('/me','GET',employee)).status,401);
      assert.equal((await call('/auth/login','POST','',{employeeId:e1.employeeId,password:pwd})).status,401);
      const recovery=await login(e1,temp);
      assert.deepEqual((await call('/me','GET',recovery)).data,{mustChangePassword:true});
      assert.equal((await call('/requests','GET',recovery)).status,403);
      const change=(oldPassword,newPassword,confirmPassword)=>call('/auth/change-password','POST',recovery,{oldPassword,newPassword,confirmPassword});
      assert.equal((await change(pwd,next,next)).status,400);
      assert.equal((await change(temp,next,'mismatch')).status,400);
      assert.equal((await change(temp,next,next)).status,200);
      assert.equal((await call('/me','GET',recovery)).status,401);
      assert.equal((await call('/auth/login','POST','',{employeeId:e1.employeeId,password:temp})).status,401);
      const final=await login(e1,next);
      assert.equal((await call('/requests','GET',final)).status,200);
      assert.equal((await User.findById(e1._id).select('+passwordHash')).passwordHash===next,false);
      // Verify an expired temporary password and admin-only manager reset.
      const mgrReset=await reset(ad,m2);
      assert.equal(mgrReset.status,200);
      await User.updateOne({_id:m2._id},{$set:{temporaryPasswordExpiresAt:new Date(Date.now()-1000)}});
      assert.equal((await call('/auth/login','POST','',{employeeId:m2.employeeId,password:mgrReset.data.temporaryPassword})).status,401);
      assert.equal((await call('/auth/change-password','POST',final,{oldPassword:next,newPassword:pwd,confirmPassword:pwd})).status,200);
      assert.equal((await call('/me','GET',final)).status,401);
      await login(e1,pwd);
    });
    await t.test('mandatory DOL blocks invalid deactivation; history remains and access revoked',async()=>{
      const path='/users/'+e2._id;
      assert.equal((await call(path,'PATCH',ad,{status:'disabled'})).status,400);
      assert.equal((await call(path,'PATCH',ad,{status:'disabled',leavingDate:tomorrow})).status,400);
      assert.equal((await call(path,'PATCH',ad,{status:'disabled',leavingDate:today})).status,200);
      assert.equal((await call('/me','GET',employee2)).status,403);
      assert.equal((await User.findById(e2._id)).leavingDate,today);
      const all=await call('/attendance/calendar?month='+today.slice(0,7)+'&employee='+e2._id,'GET',ad);
      assert.equal(all.status,200);
      assert.equal((await call(path,'PATCH',ad,{status:'active',leavingDate:null})).status,200);
      assert.equal((await call('/me','GET',employee2)).status,401);
      await login(e2);
    });
    await t.test('restart catch-up closes old attendance once and marks the open break automatic',async()=>{
      const entry=await Attendance.create({employee:e1._id,day:yesterday,checkIn:new Date(yesterday+'T10:00:00+05:30'),inStore:a._id,maxBreaks:2,breaks:[{start:new Date(yesterday+'T13:00:00+05:30')}]});
      assert.equal(await closeOverdueAttendance(new Date(),e1._id),1);
      assert.equal(await closeOverdueAttendance(new Date(),e1._id),0);
      const closed=await Attendance.findById(entry._id);
      assert.equal(closed.active,false);assert.equal(closed.checkoutType,'automatic');
      assert.equal(+closed.checkOut,+dailyCutoff(yesterday));assert.equal(closed.breaks[0].autoClosed,true);
      assert.equal(closed.needsReview,true);
    });
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
