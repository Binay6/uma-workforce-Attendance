/** Exercise real Express routing, JWT/role middleware and JSON error responses with
 * mocked model operations. Mongo persistence is covered by the separate integration suite. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { User, Request, Attendance, Holiday } from '../src/models.js';
import { tokenFor } from '../src/security.js';
import { inflateRawSync } from 'node:zlib';

const query = rows => ({
  select(){return this;}, populate(){return this;}, sort(){return this;}, limit(){return this;},
  async lean(){return rows;}
});
const id = n => n.toString(16).padStart(24,'0');
const person = (n,role,store,joiningDate='2026-01-01') => ({
  _id:id(n), role, store, status:'active', joiningDate, employeeId:'TEST'+n, name:role+n, payrollType:'payroll'
});
const holiday = {day:'2026-01-02',name:'Company holiday'};
function sheetXML(bytes) {
  for(let i=0; bytes.readUInt32LE(i)===0x04034b50;) {
    const length=bytes.readUInt32LE(i+18), nameLength=bytes.readUInt16LE(i+26), extraLength=bytes.readUInt16LE(i+28);
    const name=bytes.toString('utf8',i+30,i+30+nameLength), start=i+30+nameLength+extraLength;
    if(name==='xl/worksheets/sheet1.xml') return inflateRawSync(bytes.subarray(start,start+length)).toString();
    i=start+length;
  }
  throw Error('Missing worksheet');
}

test('HTTP calendar, leave rejection, permissions and exported payroll workbook',async t=>{
  const first=person(1,'employee',id(10)), second=person(2,'employee',id(11)), admin=person(3,'admin',null), manager=person(4,'manager',id(10));
  second.joiningDate=undefined;
  const people=[first,second,admin,manager];
  const reqs=[];
  const holidayDates=[holiday];
  t.mock.method(User,'findById',async key=>people.find(p=>String(p._id)===String(key)));
  t.mock.method(User,'findOne',filter=>query(people.find(p=>String(p._id)===String(filter._id))));
  t.mock.method(User,'find',filter=>{
    if(filter.role==='employee') return {select:async()=>[first].filter(p=>p.store===filter.store)};
    return query([first]);
  });
  t.mock.method(Holiday,'find',filter=>query(holidayDates.filter(h=>h.day>=filter.day.$gte&&h.day<=filter.day.$lte)));
  t.mock.method(Attendance,'find',()=>query([]));
  t.mock.method(Request,'find',()=>query(reqs));
  t.mock.method(Request,'exists',async()=>false);
  t.mock.method(Request,'create',async data=>{
    const record={...data,_id:id(20),status:'pending',async save(){}};
    reqs.push(record);return record;
  });
  t.mock.method(Request,'findById',async key=>reqs.find(r=>String(r._id)===String(key)));
  const previous=process.env.JWT_SECRET;
  process.env.JWT_SECRET=randomUUID()+randomUUID();
  const server=createApp().listen(0,'127.0.0.1');
  try {
    await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
    const base='http://127.0.0.1:'+server.address().port+'/api';
    const call=(path,user,method='GET',body)=>fetch(base+path,{method,headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+tokenFor(user)}:{})},...(body?{body:JSON.stringify(body)}:{})});
    assert.equal((await call('/attendance/calendar?month=2026-01')).status,401);
    for(const user of [first,second]) {
      const res=await call('/attendance/calendar?month=2026-01',user);
      assert.equal(res.status,200);
      const rows=await res.json();
      assert.equal(rows.find(x=>x.day===holiday.day).holiday,holiday.name);
      assert.equal(rows.find(x=>x.day==='2026-01-01').status,user===first?'absent':'unknown');
    }
    assert.equal((await call('/attendance/calendar?month=2026-01&employee='+second._id,manager)).status,403);
    const blocked=await call('/requests',first,'POST',{kind:'leave',from:holiday.day,to:holiday.day,reason:'Test'});
    assert.equal(blocked.status,400);
    assert.match((await blocked.json()).message,/company holidays/);
    const created=await call('/requests',first,'POST',{kind:'leave',from:'2026-01-03',to:'2026-01-03',reason:'Test'});
    assert.equal(created.status,201);
    const request=await created.json();
    holidayDates.push({day:'2026-01-03',name:'Later holiday'});
    assert.equal((await call('/requests/'+request._id+'/review',first,'PATCH',{status:'approved'})).status,403);
    assert.equal((await call('/requests/'+request._id+'/review',manager,'PATCH',{status:'approved'})).status,400);
    assert.equal((await call('/requests/'+request._id+'/review',admin,'PATCH',{status:'rejected',note:'Holiday'})).status,200);
    const path='/attendance/report.xlsx?type=payroll&from=2026-01-01&to=2026-01-02';
    assert.equal((await call(path,first)).status,403);
    const exported=await call(path,admin);
    assert.equal(exported.status,200);
    assert.match(exported.headers.get('content-type'),/spreadsheetml/);
    const xml=sheetXML(Buffer.from(await exported.arrayBuffer()));
    assert.match(xml,/<t xml:space="preserve">Approved leave<\/t>/);
    assert.match(xml,/<t xml:space="preserve">Absent days<\/t>/);
    assert.match(xml,/<c r="I2"><v>1<\/v><\/c>/); // Absent
    assert.match(xml,/<c r="J2"><v>1<\/v><\/c>/); // Holiday
    assert.match(xml,/<c r="K2"><v>0<\/v><\/c>/); // Pending
  } finally {
    await new Promise(resolve=>server.close(resolve));
    if(previous===undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET=previous;
  }
});
