/** Run only against a disposable MongoDB instance with TEST_MONGO_URI. This suite
 * creates its own uniquely named demo DB and drops that particular test DB afterward. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { User,Store,Attendance,Request,Holiday } from '../src/models.js';
import { seedWorkforceDemo } from '../src/services/workforceDemoSeed.js';
import { workforceDemoPlan } from '../src/services/workforceDemoRules.js';

test('large demo seed persists all roles and mixed history, and is safe to repeat',async()=>{
  if(!process.env.TEST_MONGO_URI)throw Error('Set TEST_MONGO_URI to a disposable MongoDB server first.');
  const dbName='uma_workforce_v132_demo_test_'+randomUUID().replaceAll('-','');
  const oldFlag=process.env.DEMO_SEED, oldEnvironment=process.env.NODE_ENV;
  process.env.DEMO_SEED='true';process.env.NODE_ENV='test';
  const from='2026-11-01',now=new Date('2026-12-21T21:30:00+05:30');
  try{
    await mongoose.connect(process.env.TEST_MONGO_URI,{dbName,serverSelectionTimeoutMS:10000});
    const first=await seedWorkforceDemo({from,now});
    assert.deepEqual([first.employees,first.managers,first.admins],[50,3,1]);
    assert.equal(await Store.countDocuments(),3);
    const plan=workforceDemoPlan(from,now);
    assert.equal(await Attendance.countDocuments(),plan.histories.flatMap(h=>h.days).filter(d=>d.checkIn).length);
    assert.equal(await Request.countDocuments(),plan.histories.flatMap(h=>h.days).filter(d=>['leave','half-day'].includes(d.status)).length);
    assert.equal(await Holiday.countDocuments(),plan.holidays.length);
    assert.equal(await Attendance.countDocuments({source:'gps'}),0);
    assert.equal(await Attendance.countDocuments({selfie:{$exists:true}}),0);
    const existing=await User.findOne({employeeId:'DEMOEMP001'});
    await User.updateOne({_id:existing._id},{$set:{name:'Edited demo employee'}});
    const repeat=await seedWorkforceDemo({from,now});
    assert.equal(repeat.attendanceInserted,0);assert.equal(repeat.requestsInserted,0);
    assert.equal(await User.countDocuments(),54);
    assert.equal((await User.findById(existing._id)).name,'Edited demo employee');
  }finally{
    if(mongoose.connection.readyState===1&&mongoose.connection.name===dbName)await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    if(oldFlag===undefined)delete process.env.DEMO_SEED;else process.env.DEMO_SEED=oldFlag;
    if(oldEnvironment===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnvironment;
  }
});
