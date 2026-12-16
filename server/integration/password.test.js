import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Store, User } from '../src/models.js';

test('password change, scoped reset, temporary password and session revocation', async () => {
  if (!process.env.TEST_MONGO_URI) throw Error('Set TEST_MONGO_URI to a disposable MongoDB.');
  process.env.JWT_SECRET = randomUUID() + randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI, {
    dbName: 'uma_password_' + randomUUID().replaceAll('-', ''), serverSelectionTimeoutMS: 10000,
  });
  let server;
  try {
    const original = 'Original-password-123';
    const next = 'Different-password-456';
    const temp = 'Temporary-password-789';
    const final = 'Personal-password-901';
    const hash = await bcrypt.hash(original, 4);
    const a = await Store.create({ code: 'P01', name: 'First', lat: 22.57, lng: 88.36, active: true });
    const b = await Store.create({ code: 'P02', name: 'Second', lat: 22.60, lng: 88.40, active: true });
    const create = (employeeId, role, store, status = 'active') =>
      User.create({ employeeId, name: employeeId, role, status, store, passwordHash: hash });
    const employee = await create('EMP', 'employee', a._id);
    const outside = await create('OUT', 'employee', b._id);
    const manager = await create('MGR', 'manager', a._id);
    const admin = await create('ADMIN', 'admin', null);
    const disabled = await create('DISABLED', 'employee', a._id, 'disabled');
    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const call = (path, token = '', body) => fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const login = (employeeId, password) => call('/auth/login', '', { employeeId, password });
    const tokenFor = async (id, password) => {
      const response = await login(id, password);
      assert.equal(response.status, 200);
      return (await response.json()).token;
    };
    const change = (token, currentPassword, newPassword) => call('/auth/change-password', token, { currentPassword, newPassword });
    const reset = (token, id, currentPassword, temporaryPassword = temp) =>
      call('/users/' + id + '/reset-password', token, { currentPassword, temporaryPassword });
    const employeeToken = await tokenFor('EMP', original);
    const managerToken = await tokenFor('MGR', original);
    const adminToken = await tokenFor('ADMIN', original);
    assert.equal((await change('', original, next)).status, 401);
    assert.equal((await change(employeeToken, 'wrong', next)).status, 400);
    assert.equal((await change(employeeToken, original, 'short')).status, 400);
    assert.equal((await change(employeeToken, original, '😀'.repeat(20))).status, 400);
    assert.equal((await change(employeeToken, original, original)).status, 400);
    assert.equal((await reset(employeeToken, outside._id, original)).status, 403);
    assert.equal((await change(employeeToken, original, next)).status, 200);
    assert.equal((await call('/me', employeeToken)).status, 401);
    assert.equal((await login('EMP', original)).status, 401);
    const fresh = await tokenFor('EMP', next);

    assert.equal((await reset(managerToken, outside._id, original)).status, 403);
    assert.equal((await reset(managerToken, manager._id, original)).status, 400);
    assert.equal((await reset(managerToken, admin._id, original)).status, 403);
    assert.equal((await reset(managerToken, disabled._id, original)).status, 403);
    assert.equal((await reset(managerToken, employee._id, 'wrong')).status, 400);
    assert.equal((await reset(managerToken, employee._id, original)).status, 200);
    assert.equal((await call('/me', fresh)).status, 401);
    assert.equal((await login('EMP', next)).status, 401);
    const temporaryToken = await tokenFor('EMP', temp);
    assert.equal((await (await call('/me', temporaryToken)).json()).mustChangePassword, true);
    assert.equal((await call('/attendance/current', temporaryToken)).status, 403);
    assert.equal((await change(temporaryToken, temp, final)).status, 200);
    assert.equal((await call('/me', temporaryToken)).status, 401);
    assert.equal((await login('EMP', temp)).status, 401);
    const personalToken = await tokenFor('EMP', final);
    assert.equal((await call('/me', personalToken)).status, 200);
    const stored = await User.findById(employee._id).select('+passwordHash');
    assert.equal(await bcrypt.compare(final, stored.passwordHash), true);
    assert.equal(stored.mustChangePassword, false);
    assert.ok(stored.employeeHistory.some(item => item.action === 'password-reset'));
    assert.equal((await reset(adminToken, outside._id, original)).status, 200);
    await User.updateOne({ _id: outside._id }, { temporaryPasswordExpiresAt: new Date(0) });
    assert.equal((await login('OUT', temp)).status, 403);
    assert.equal((await reset(adminToken, manager._id, original)).status, 200);
    assert.equal((await call('/me', managerToken)).status, 401);
    assert.equal((await reset(adminToken, admin._id, original)).status, 400);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
