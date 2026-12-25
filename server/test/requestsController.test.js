/** Controller-level regression tests: model methods are replaced with deterministic
 * in-memory responses. This does not substitute for a real MongoDB integration run. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Request, Holiday, User } from '../src/models.js';
import { createRequest, reviewRequest, listRequests } from '../src/controllers/requestsController.js';

const from = '2026-12-24', holiday = '2026-12-25', to = '2026-12-26';
const user = { _id: 'employee', role: 'employee', joiningDate: '2026-01-01' };
const admin = { _id: 'admin', role: 'admin' };
const response = () => ({ code: 200, status(n) { this.code=n; return this; }, json(data) { this.body=data; return this; } });
const isStatus = status => e => e.status === status;

function holidayQuery(t, dates) {
  return t.mock.method(Holiday,'find', filter => ({
    select() { return this; },
    async lean() {
      return dates.filter(day => day >= filter.day.$gte && day <= filter.day.$lte).map(day => ({day}));
    },
  }));
}
function submit(body, actor = user) {
  const res=response();
  return createRequest({user:actor,body:{reason:'Test request',...body}},res).then(()=>res);
}

test('holiday-only submission returns 400 before any request is created; mixed dates remain intact', async t => {
  holidayQuery(t,[holiday]);
  const exists=t.mock.method(Request,'exists',async()=>false);
  const create=t.mock.method(Request,'create',async data=>data);
  await assert.rejects(submit({kind:'leave',from:holiday,to:holiday}),isStatus(400));
  assert.equal(create.mock.callCount(),0);
  assert.equal(exists.mock.callCount(),0);
  const res=await submit({kind:'leave',from,to});
  assert.equal(res.code,201);
  assert.equal(res.body.from,from);
  assert.equal(res.body.to,to);
  assert.equal(create.mock.callCount(),1);
});

test('employment, duplicate and obsolete week-off validation remain enforced', async t => {
  holidayQuery(t,[]);
  t.mock.method(Request,'exists',async()=>true);
  const create=t.mock.method(Request,'create',async data=>data);
  await assert.rejects(submit({kind:'leave',from:'2025-12-31',to:'2026-01-01'}),isStatus(400));
  await assert.rejects(submit({kind:'leave',from,to}),isStatus(409));
  await assert.rejects(submit({kind:'week-off',from,to}),isStatus(400));
  assert.equal(create.mock.callCount(),0);
});

test('half-day and correction requests retain their existing one-day flow', async t => {
  const find=holidayQuery(t,['2026-01-02']);
  t.mock.method(Request,'exists',async()=>false);
  t.mock.method(Request,'create',async data=>data);
  for (const kind of ['half-day','correction']) {
    const res=await submit({kind,from:'2026-01-02',to:'2026-01-02'});
    assert.equal(res.code,201);
    assert.equal(res.body.kind,kind);
  }
  assert.equal(find.mock.callCount(),0);
});

function pending(kind='leave', start=holiday, end=holiday) {
  return { employee:user._id, kind, from:start, to:end, status:'pending', saved:0, async save(){this.saved++;} };
}
async function review(record, actor, decision='approved', note='') {
  const res=response();
  await reviewRequest({user:actor,params:{id:'test-id'},body:{status:decision,note}},res);
  return res;
}

test('approval rechecks newly declared holiday; rejection still allowed and history preserved', async t => {
  const record=pending();
  t.mock.method(Request,'findById',async()=>record);
  const dates=[];
  holidayQuery(t,dates);
  dates.push(holiday);
  await assert.rejects(review(record,admin),isStatus(400));
  assert.equal(record.status,'pending');
  assert.equal(record.saved,0);
  const res=await review(record,admin,'rejected','Now a holiday');
  assert.equal(res.body.status,'rejected');
  assert.equal(res.body.reviewNote,'Now a holiday');
  assert.equal(record.saved,1);
  await assert.rejects(review(record,admin),isStatus(409));
});

test('mixed range and half-day approvals work; manager scope is checked before holiday lookup', async t => {
  const mixed=pending('leave',from,to);
  const half=pending('half-day','2026-01-02','2026-01-02');
  let record=mixed;
  t.mock.method(Request,'findById',async()=>record);
  const lookup=holidayQuery(t,[holiday]);
  t.mock.method(User,'find',()=>({select:async()=>[]}));
  await assert.rejects(review(mixed,{role:'manager',_id:'other',store:'elsewhere'}),isStatus(403));
  assert.equal(lookup.mock.callCount(),0);
  assert.equal((await review(mixed,admin)).body.status,'approved');
  assert.equal(mixed.saved,1);
  record=half;
  assert.equal((await review(half,admin)).body.status,'approved');
  assert.equal(lookup.mock.callCount(),1);
});

test('request listing recalculates non-holiday days without editing original requests',async t=>{
  const rows=[
    {_id:'mixed',kind:'leave',from,to,status:'approved'},
    {_id:'old',kind:'week-off',from:holiday,to:holiday,status:'approved'},
    {_id:'half',kind:'half-day',from,to:from,status:'approved'},
  ];
  t.mock.method(Request,'find',filter=>{
    assert.deepEqual(filter,{employee:user._id});
    return {populate(){return this;},sort(){return this;},limit(){return this;},async lean(){return rows;}};
  });
  const dates=[holiday];
  holidayQuery(t,dates);
  const res=response();
  await listRequests({user},res);
  assert.equal(res.body[0].leaveDays,2);
  assert.equal(res.body[1].leaveDays,0);
  assert.equal(res.body[1].kind,'leave');
  assert.equal(res.body[2].leaveDays,undefined);
  dates.push(to);
  await listRequests({user},res);
  assert.equal(res.body[0].leaveDays,1);
  assert.equal(rows[0].to,to);
  assert.equal(rows[0].leaveDays,undefined);
  assert.equal(rows[1].kind,'week-off');
});
