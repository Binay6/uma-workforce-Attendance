/** Fast credential/authorization tests with mocked persistence.
 * The integration suite separately checks actual MongoDB/HTTP behavior.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { User } from '../src/models.js';
import { auth, authAllowPasswordChange, tokenFor } from '../src/security.js';
import { changePassword, resetPassword } from '../src/controllers/passwordController.js';

test('credential policy, store scope, session revocation and forced change', async (t) => {
  process.env.JWT_SECRET = randomUUID() + randomUUID();
  const initial = 'Initial-password-123';
  const fresh = 'Personal-password-456';
  const temporary = 'Temporary-password-789';
  const initialHash = await bcrypt.hash(initial, 4);
  const storeA = 'aaaaaaaaaaaaaaaaaaaaaaaa', storeB = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const create = (id, role, store, status = 'active') => ({
    _id: id, role, store, status, __v: 0, passwordHash: initialHash,
    passwordVersion: 0, mustChangePassword: false, employeeHistory: [],
  });
  const employee = create('111111111111111111111111', 'employee', storeA);
  const manager = create('222222222222222222222222', 'manager', storeA);
  const outsider = create('333333333333333333333333', 'employee', storeB);
  const admin = create('444444444444444444444444', 'admin', null);
  const disabled = create('555555555555555555555555', 'employee', storeA, 'disabled');
  const accounts = [employee, manager, outsider, admin, disabled];
  const matches = (user, filter) => Object.entries(filter).every(([key, value]) =>
    value && typeof value === 'object' && '$in' in value
      ? value.$in.includes(user[key])
      : user[key] === value);
  const query = value => ({ select: async () => value, then: resolve => Promise.resolve(value).then(resolve) });
  t.mock.method(User, 'findById', id => query(accounts.find(x => x._id === String(id))));
  t.mock.method(User, 'findOne', filter => query(accounts.find(x => matches(x, filter))));
  t.mock.method(User, 'updateOne', async (filter, update) => {
    const user = accounts.find(x => matches(x, filter));
    if (!user) return { modifiedCount: 0 };
    assert.equal(typeof update.$set.passwordHash, 'string');
    assert.deepEqual(update.$unset, { location: 1 });
    assert.deepEqual(Object.keys(update.$push.employeeHistory).sort(), ['action','at','by','fields']);
    Object.assign(user, update.$set);
    for (const [key, value] of Object.entries(update.$inc)) user[key] = (user[key] ?? 0) + value;
    user.employeeHistory.push(update.$push.employeeHistory);
    return { modifiedCount: 1 };
  });
  const response = () => ({ json: x => x });
  const change = (actor, currentPassword, newPassword) => changePassword({user: actor, body: {currentPassword,newPassword}}, response());
  const reset = (actor, target, currentPassword, temporaryPassword = temporary) => resetPassword(
    {user: actor, params: {id: target._id}, body:{currentPassword,temporaryPassword}}, response());
  const authStatus = async (middleware, token) => {
    let status;
    await middleware({headers:{authorization:'Bearer ' + token}}, {}, err => { status = err?.status ?? 200; });
    return status;
  };
  const rejects = (task, status) => assert.rejects(task, err => err.status === status);
  const originalToken = tokenFor(employee);
  await rejects(change(employee, 'wrong', fresh), 400);
  await rejects(change(employee, initial, 'short'), 400);
  await rejects(change(employee, initial, '😀'.repeat(20)), 400);
  await rejects(change(employee, initial, initial), 400);
  await rejects(reset(employee, outsider, initial), 403);
  await rejects(reset(manager, outsider, initial), 403);
  await rejects(reset(manager, admin, initial), 403);
  await rejects(reset(manager, disabled, initial), 403);
  await rejects(reset(manager, employee, 'wrong'), 400);
  await change(employee, initial, fresh);
  assert.equal(await bcrypt.compare(initial, employee.passwordHash), false);
  assert.equal(await bcrypt.compare(fresh, employee.passwordHash), true);
  assert.equal(await authStatus(auth, originalToken), 401);
  const freshToken = tokenFor(employee);
  assert.equal(await authStatus(auth, freshToken), 200);

  await reset(manager, employee, initial);
  assert.equal(await authStatus(auth, freshToken), 401);
  assert.equal(await bcrypt.compare(temporary, employee.passwordHash), true);
  assert.equal(employee.mustChangePassword, true);
  const temporaryToken = tokenFor(employee);
  assert.equal(await authStatus(auth, temporaryToken), 403);
  assert.equal(await authStatus(authAllowPasswordChange, temporaryToken), 200);
  await change(employee, temporary, fresh);
  assert.equal(employee.mustChangePassword, false);
  assert.equal(await authStatus(authAllowPasswordChange, temporaryToken), 401);
  assert.equal(await authStatus(auth, tokenFor(employee)), 200);
  assert.deepEqual(employee.employeeHistory.map(x => x.action),
    ['password-change', 'password-reset', 'password-change']);
  await reset(admin, outsider, initial);
  outsider.temporaryPasswordExpiresAt = new Date(0);
  assert.equal(await authStatus(authAllowPasswordChange, tokenFor(outsider)), 403);
  await reset(admin, manager, initial);
  assert.equal(manager.mustChangePassword, true);
});
