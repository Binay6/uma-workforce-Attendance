import test from 'node:test';
import assert from 'node:assert/strict';
import { canResetPassword, recoveryExpired, temporaryPassword, TEMPORARY_PASSWORD_MS, credentialVersion } from '../src/services/passwordRules.js';
import { validateEmployment } from '../src/services/employeeFields.js';

const staff = { _id: 'm1', role:'manager', status:'active', store:'a' };
const employee = { _id:'e1', role:'employee', status:'active', store:'a' };
const admin = { _id:'a1', role:'admin', status:'active' };
test('store manager and admin recovery permissions, including multiple managers', () => {
  assert.equal(canResetPassword(staff,employee),true);
  assert.equal(canResetPassword({...staff,_id:'m2'},employee),true);
  assert.equal(canResetPassword({...staff,store:'b'},employee),false);
  assert.equal(canResetPassword(employee,staff),false);
  assert.equal(canResetPassword(staff,{...staff,_id:'m2'}),false);
  assert.equal(canResetPassword(admin,staff),true);
  assert.equal(canResetPassword(admin,admin),false);
  assert.equal(canResetPassword(admin,{...employee,status:'disabled'}),false);
  assert.equal(canResetPassword({...staff,status:'disabled'},employee),false);
});
test('temporary password expiry exact boundary and version defaults', () => {
  const now = Date.now();
  const user = { mustChangePassword:true, temporaryPasswordExpiresAt:new Date(now+TEMPORARY_PASSWORD_MS) };
  assert.equal(TEMPORARY_PASSWORD_MS,86400000);
  assert.equal(recoveryExpired(user,now+TEMPORARY_PASSWORD_MS-1),false);
  assert.equal(recoveryExpired(user,now+TEMPORARY_PASSWORD_MS),true);
  assert.equal(recoveryExpired({mustChangePassword:true},now),true);
  assert.equal(recoveryExpired({mustChangePassword:false},now),false);
  assert.equal(credentialVersion({}),0);
  const values = Array.from({length:20},temporaryPassword);
  assert.equal(new Set(values).size,20);
  assert.ok(values.every(x=>x.length === 32));
});
test('employment start and exit dates validated; rejected registrations are distinct', () => {
  const date = '2026-12-17', joiningDate = '2026-12-01';
  assert.throws(()=>validateEmployment({status:'active'},'pending',date),/joining/);
  assert.throws(()=>validateEmployment({status:'disabled',joiningDate},'active',date),/leaving/);
  assert.throws(()=>validateEmployment({status:'disabled',joiningDate,leavingDate:'2026-11-01'},'active',date),/precede/);
  assert.throws(()=>validateEmployment({status:'disabled',joiningDate,leavingDate:'2026-12-18'},'active',date),/future/);
  assert.doesNotThrow(()=>validateEmployment({status:'disabled',joiningDate,leavingDate:date},'active',date));
  assert.doesNotThrow(()=>validateEmployment({status:'disabled'},'pending',date));
});
