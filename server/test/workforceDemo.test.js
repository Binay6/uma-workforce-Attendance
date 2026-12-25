import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Attendance, Request, User } from '../src/models.js';
import { demoDatabaseName, validateDemoSeedConfig, workforceAccounts, workforceDemoPlan, demoStores } from '../src/services/workforceDemoRules.js';
import { buildCalendar } from '../src/services/calendarRules.js';
import { buildReport } from '../src/services/reportRules.js';
import { seedWorkforceDemo } from '../src/services/workforceDemoSeed.js';

const now=new Date('2026-12-21T21:30:00+05:30');
const from='2026-11-01';
const safe={DEMO_SEED:'true',NODE_ENV:'development',MONGO_URI:'mongodb://localhost:27017/uma_workforce_v132_demo'};

test('large demo seed is blocked for production, wrong or missing DB, flags and invalid date ranges',async()=>{
  assert.deepEqual(validateDemoSeedConfig(safe,now),{dbName:'uma_workforce_v132_demo',from,today:'2026-12-21'});
  assert.equal(demoDatabaseName('mongodb+srv://user:pw@cluster.example/uma_workforce_v132_demo_test?retryWrites=true'),'uma_workforce_v132_demo_test');
  for (const overrides of [
    {NODE_ENV:'production'}, {DEMO_SEED:'false'}, {MONGO_URI:'mongodb://localhost/uma_workforce'},
    {MONGO_URI:'mongodb://localhost/'}, {MONGO_URI:'mongodb://localhost/uma_workforce_v132_demo-other'},
    {MONGO_URI:'mongodb://localhost/other?db=uma_workforce_v132_demo'},
    {DEMO_HISTORY_FROM:'2027-01-01'}, {DEMO_HISTORY_FROM:'2024-01-01'}, {DEMO_HISTORY_FROM:'2026-11-31'},
  ]) assert.throws(()=>validateDemoSeedConfig({...safe,...overrides},now));
  await assert.rejects(seedWorkforceDemo({from,now}),/dedicated demo database/);
});

test('exactly 50 employees, three managers and one admin, balanced across three stores',()=>{
  const accounts=workforceAccounts(),employees=accounts.filter(a=>a.role==='employee'),managers=accounts.filter(a=>a.role==='manager');
  assert.equal(accounts.length,54);
  assert.equal(new Set(accounts.map(a=>a.employeeId)).size,54);
  assert.equal(employees.length,50);assert.equal(managers.length,3);
  assert.deepEqual(demoStores.map((_,i)=>employees.filter(x=>x.storeIndex===i).length),[17,17,16]);
  assert.deepEqual(demoStores.map((_,i)=>managers.filter(x=>x.storeIndex===i).length),[1,1,1]);
  assert.equal(employees.filter(a=>a.payrollType==='payroll').length,40);
  assert.equal(employees.filter(a=>a.payrollType==='non-payroll').length,10);
});

test('sample history contains all statuses for each employee and no future timestamps',()=>{
  const plan=workforceDemoPlan(from,now);
  assert.equal(plan.histories.length,53);
  assert.equal(plan.today,'2026-12-21');
  assert.ok(plan.holidays.some(h=>h.day==='2026-12-25'));
  assert.deepEqual(plan,workforceDemoPlan(from,now));
  for(const person of plan.histories){
    assert.equal(person.days.length,51);
    assert.equal(person.days[0].day,from);
    assert.equal(person.days.at(-1).day,plan.today);
    for(const status of ['present','late','half-day','leave','absent','holiday'])
      assert.ok(person.days.some(d=>d.status===status),person.employeeId+': '+status);
    for(const d of person.days){
      if(d.checkIn){
        assert.ok(d.checkIn<d.checkOut&&d.checkOut<=now);
        assert.ok(d.breaks.every(b=>b.start>=d.checkIn&&b.end<=d.checkOut&&b.end>=b.start));
      }else assert.equal(d.checkOut,undefined);
      if(d.reviewedAt) assert.ok(d.reviewedAt<=now);
      if(['absent','pending','holiday','leave'].includes(d.status)) assert.equal(d.checkIn,undefined);
    }
  }
  for(const id of ['DEMOEMP050','DEMOMGR003'])
    assert.equal(plan.histories.find(p=>p.employeeId===id).days.at(-1).status,'pending');
});

test('morning seed never invents future clock times and today remains pending before cutoff',()=>{
  const morning=new Date('2026-12-21T07:00:00+05:30');
  const plan=workforceDemoPlan(from,morning);
  assert.ok(plan.histories.every(p=>p.days.at(-1).status==='pending'));
});

test('all 53 synthetic histories project to consistent calendars and payroll, using the existing models',async()=>{
  const plan=workforceDemoPlan(from,now),days=plan.histories[0].days.map(d=>d.day);
  const employees=[],attendance=[],requests=[];
  const storeIds=demoStores.map(()=>new mongoose.Types.ObjectId());
  const reviewers=demoStores.map(()=>new mongoose.Types.ObjectId());
  for(const person of plan.histories){
    const employee=new User({employeeId:person.employeeId,name:person.name,role:person.role,
      status:'active',joiningDate:from,store:storeIds[person.storeIndex],payrollType:person.payrollType,passwordHash:'test-hash'});
    await employee.validate();
    employees.push({_id:employee._id,employeeId:employee.employeeId,name:employee.name,role:employee.role,
      joiningDate:from,status:'active',payrollType:person.payrollType,store:{name:demoStores[person.storeIndex].name}});
    const personAttendance=[],personRequests=[];
    for(const d of person.days){
      if(d.status==='leave'||d.status==='half-day'){
        const req=new Request({employee:employee._id,kind:d.status==='leave'?'leave':'half-day',from:d.day,to:d.day,
          reason:'Synthetic',status:'approved',reviewedBy:reviewers[person.storeIndex],reviewedAt:d.reviewedAt});
        await req.validate();
        personRequests.push(req.toObject());
      }
      if(d.checkIn){
        const rec=new Attendance({employee:employee._id,day:d.day,checkIn:d.checkIn,checkOut:d.checkOut,breaks:d.breaks,
          inStore:storeIds[person.storeIndex],outStore:storeIds[person.storeIndex],maxBreaks:2,
          classification:d.status==='half-day'?'half-day':d.late?'late':'present',lateArrival:d.late,active:false,
          source:'manual',manualBy:reviewers[person.storeIndex],checkoutType:'manual'});
        await rec.validate();
        personAttendance.push(rec.toObject());
      }
    }
    const projected=buildCalendar({days,employee:employees.at(-1),attendance:personAttendance,requests:personRequests,holidays:plan.holidays,now});
    assert.deepEqual(projected.map(x=>x.status),person.days.map(x=>x.status));
    attendance.push(...personAttendance);requests.push(...personRequests);
  }
  const report=buildReport({type:'payroll',days,employees,attendance,requests,holidays:plan.holidays,now});
  assert.equal(report.rows.length,53);
  for(const row of report.rows){
    assert.equal(row.length,11);
    const [full,half,late,leave,absent,holiday,pending]=row.slice(4);
    assert.equal(full+half+leave+absent+holiday+pending,51);
    assert.ok(late<=full+half);
    assert.ok(full&&half&&leave&&absent&&holiday);
  }
});
