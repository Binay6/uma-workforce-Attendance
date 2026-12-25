/** Development-only writer for the separate large demo dataset. No deletion,
 * no updates to existing records, no invented GPS/selfie evidence. */
import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Attendance, Holiday, Request, Shift, Store, User } from '../models.js';
import { storeSnapshot, shiftSnapshot } from './attendanceService.js';
import { DEMO_DB, DEMO_PASSWORD, demoStores, workforceAccounts, workforceDemoPlan } from './workforceDemoRules.js';

const id = value => String(value);
const requestId = (employeeId, day, kind) =>
  new mongoose.Types.ObjectId(createHash('sha256').update('uma-v132-demo:'+employeeId+':'+day+':'+kind).digest('hex').slice(0,24));
const insertOnly = (filter, fields) => ({
  updateOne:{filter,update:{$setOnInsert:fields},upsert:true,timestamps:false},
});
const validate = async (Model, fields) => {
  await new Model(fields).validate();
  return fields;
};

export async function seedWorkforceDemo({from, now=new Date()}) {
  if (process.env.DEMO_SEED !== 'true' || process.env.NODE_ENV === 'production' ||
      mongoose.connection.readyState !== 1 || !DEMO_DB.test(mongoose.connection.name))
    throw Error('Workforce demo seed is restricted to a connected, dedicated demo database.');

  const plan=workforceDemoPlan(from, now), accounts=workforceAccounts();
  const expected=new Map(accounts.map(x=>[x.employeeId,x]));
  // Refuse an existing database containing unrelated users/stores. Check before any writes.
  const [oldUsers,oldStores]=await Promise.all([
    User.find({}).select('employeeId role store').lean(), Store.find({}).select('code').lean(),
  ]);
  if(oldUsers.some(u=>!expected.has(u.employeeId)||expected.get(u.employeeId).role!==u.role)||
      oldStores.some(s=>!demoStores.some(d=>d.code===s.code)))
    throw Error('This database contains unrelated accounts or stores. Use a fresh dedicated demo database.');
  await Promise.all([Store,Shift,User,Attendance,Holiday,Request].map(m=>m.init()));
  const shift=await Shift.findOneAndUpdate({commonKey:'workforce'},{
    $setOnInsert:{name:'Common shift',commonKey:'workforce',start:'10:00',end:'19:00',maxBreaks:2,createdAt:now,updatedAt:now}
  },{upsert:true,returnDocument:'after',setDefaultsOnInsert:true,timestamps:false});
  const stores=[];
  for(const store of demoStores) stores.push(await Store.findOneAndUpdate({code:store.code},
    {$setOnInsert:{...store,active:true,createdAt:now,updatedAt:now}},{upsert:true,returnDocument:'after',setDefaultsOnInsert:true,timestamps:false}));
  const hash=await bcrypt.hash(DEMO_PASSWORD,12);
  for(const account of accounts){
    const {employeeId,name,role,storeIndex,payrollType,designation}=account;
    const fields={employeeId,name,role,status:'active',passwordHash:hash,joiningDate:from,
      ...(role!=='admin'?{store:stores[storeIndex]._id,shift:shift._id,maxBreaks:2,payrollType,designation}:{}),
      createdAt:new Date(from+'T00:00:00+05:30'),updatedAt:now};
    await User.updateOne({employeeId},{$setOnInsert:fields},{upsert:true,runValidators:true,timestamps:false});
  }
  const users=await User.find({employeeId:{$in:accounts.map(a=>a.employeeId)}}).lean();
  const byEmployeeId=new Map(users.map(u=>[u.employeeId,u]));
  const admin=byEmployeeId.get('DEMOADMIN');
  const managers=accounts.filter(a=>a.role==='manager').map(a=>byEmployeeId.get(a.employeeId));
  for(const holiday of plan.holidays) await Holiday.updateOne({day:holiday.day},
    {$setOnInsert:{...holiday,createdAt:now,updatedAt:now}},{upsert:true,runValidators:true,timestamps:false});
  const people=users.filter(u=>u.role!=='admin');
  const ids=people.map(u=>u._id);
  const [existingAttendance,existingRequests,existingHolidays]=await Promise.all([
    Attendance.find({employee:{$in:ids},day:{$gte:from,$lte:plan.today}}).select('employee day').lean(),
    Request.find({employee:{$in:ids},from:{$lte:plan.today},to:{$gte:from}}).select('employee from to').lean(),
    Holiday.find({day:{$gte:from,$lte:plan.today}}).select('day').lean(),
  ]);
  const haveAttendance=new Set(existingAttendance.map(a=>id(a.employee)+'/'+a.day));
  const requestsByEmployee=new Map();
  for(const request of existingRequests){
    const key=id(request.employee);
    if(!requestsByEmployee.has(key))requestsByEmployee.set(key,[]);
    requestsByEmployee.get(key).push(request);
  }
  const holidayDates=new Set(existingHolidays.map(h=>h.day));
  const attendanceOps=[],requestOps=[];
  for(const entry of plan.histories){
    const employee=byEmployeeId.get(entry.employeeId), store=stores[entry.storeIndex];
    // If someone changed the demo account's assignment/status, do not backfill it.
    if(employee.status!=='active'||id(employee.store)!==id(store._id))continue;
    const reviewer=entry.role==='manager'?admin:managers[entry.storeIndex];
    if(reviewer.status!=='active'||(entry.role==='employee'&&id(reviewer.store)!==id(store._id)))continue;
    for(const day of entry.days){
      if(holidayDates.has(day.day)||['holiday','pending','absent'].includes(day.status)||
        !employee.joiningDate||day.day<employee.joiningDate||(employee.leavingDate&&day.day>employee.leavingDate)||
        haveAttendance.has(id(employee._id)+'/'+day.day)||
        (requestsByEmployee.get(id(employee._id))??[]).some(r=>r.from<=day.day&&r.to>=day.day))continue;
      if(day.status==='leave'||day.status==='half-day'){
        const kind=day.status==='leave'?'leave':'half-day';
        const key=requestId(entry.employeeId,day.day,kind);
        const fields=await validate(Request,{_id:key,employee:employee._id,kind,from:day.day,to:day.day,
          reason:'Synthetic demo '+kind,status:'approved',reviewedBy:reviewer._id,
          reviewedAt:day.reviewedAt,reviewNote:'Demo only',createdAt:day.reviewedAt,updatedAt:day.reviewedAt});
        requestOps.push(insertOnly({_id:key},fields));
      }
      if(day.status==='leave')continue;
      const fields=await validate(Attendance,{employee:employee._id,day:day.day,checkIn:day.checkIn,checkOut:day.checkOut,
        breaks:day.breaks,inStore:store._id,outStore:store._id,inStoreSnapshot:storeSnapshot(store),outStoreSnapshot:storeSnapshot(store),
        shiftSnapshot:shiftSnapshot(shift),maxBreaks:2,classification:day.status==='half-day'?'half-day':day.late?'late':'present',lateArrival:day.late,
        active:false,checkoutType:'manual',source:'manual',manualBy:reviewer._id,
        managerNote:'Synthetic demo attendance; no GPS or selfie evidence.',createdAt:day.checkIn,updatedAt:day.checkOut});
      attendanceOps.push(insertOnly({employee:employee._id,day:day.day},fields));
    }
  }
  // Write half-day attendance with its own classification before the corresponding
  // approval. If interrupted, existing records remain valid and untouched. Run the
  // seed once at a time; use a fresh dedicated demo DB for a clean restart.
  const attendResult=attendanceOps.length?await Attendance.bulkWrite(attendanceOps,{ordered:true,timestamps:false}):null;
  const requestResult=requestOps.length?await Request.bulkWrite(requestOps,{ordered:true,timestamps:false}):null;
  return {employees:users.filter(u=>u.role==='employee').length,managers:users.filter(u=>u.role==='manager').length,
    admins:users.filter(u=>u.role==='admin').length,from,through:plan.today,
    attendanceInserted:attendResult?.upsertedCount??0,requestsInserted:requestResult?.upsertedCount??0};
}
