/**
 * FILE GUIDE: HTTP and MongoDB smoke tests using a disposable, randomly named database. Never point this
 * suite at an irreplaceable database server; it creates and drops its test database.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { dayKey } from '../src/rules.js';
import { createApp } from '../src/app.js';
import { Attendance, Holiday, Request, Shift, Store, User } from '../src/models.js';

// Always create an isolated database. Never seed or drop the client's database.
test('HTTP authentication, geofenced attendance and role access smoke test', async () => {
  if (!process.env.TEST_MONGO_URI) throw Error('Set TEST_MONGO_URI to a disposable MongoDB server before running integration tests.');
  const dbName = `uma_test_${randomUUID().replaceAll('-', '')}`;
  process.env.JWT_SECRET = randomUUID() + randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI, { dbName, serverSelectionTimeoutMS: 10000 });
  let server;
  try {
    await Promise.all([Attendance, Holiday, Request, Shift, Store, User].map(model => model.init()));
    const store = await Store.create({ code: 'T01', name: 'Test store', lat: 22.57, lng: 88.36, active: true });
    const shift = await Shift.create({ name: 'Test shift', start: '00:00', end: '23:59', maxBreaks: 2 });
    const password = 'TestPassword123!';
    await User.create({ employeeId: 'TEST001', name: 'Test Employee', role: 'employee', status: 'active', store: store._id, shift: shift._id, passwordHash: await bcrypt.hash(password, 4) });
    server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const call = (path, method = 'GET', token = '', body) => fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    assert.equal((await call('/health')).status, 200);
    assert.equal((await call('/me')).status, 401);
    assert.equal((await call('/auth/login', 'POST', '', { employeeId: 'TEST001', password: 'wrong' })).status, 401);
    const login = await call('/auth/login', 'POST', '', { employeeId: 'TEST001', password });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    // The calendar exposes only an employee’s own month and rejects malformed inputs.
    const month = '2026-12';
    const calendar = await call(`/attendance/calendar?month=${month}`, 'GET', token);
    assert.equal(calendar.status, 200);
    assert.equal((await calendar.json()).length, 31);
    const quarter = await call('/attendance/calendar?quarter=2026-Q4', 'GET', token);
    assert.equal(quarter.status, 200);
    assert.equal((await quarter.json()).length, 92);
    assert.equal((await call('/attendance/calendar?quarter=2026-Q5', 'GET', token)).status, 400);
    assert.equal((await call('/attendance/calendar?quarter=2026-Q4&month=2026-12', 'GET', token)).status, 400);
    assert.equal((await call('/attendance/calendar?month=2026-13', 'GET', token)).status, 400);
    assert.equal((await call(`/attendance/calendar?month=${month}&employee=111111111111111111111111`, 'GET', token)).status, 403);
    assert.equal((await call('/holidays', 'PUT', token, { day: '2026-12-25', name: 'Holiday' })).status, 403);
    assert.equal((await call('/locations', 'GET', token)).status, 403);
    assert.equal((await call('/attendance/check-in', 'POST', token, { lat: 0, lng: 0, accuracy: 10 })).status, 403);
    assert.equal((await call('/attendance/break-start', 'POST', token, {})).status, 409);
    // Exercise a complete real API workflow with a generated test image, not a physical camera.
    const otherStore = await Store.create({ code: 'T02', name: 'Second store', lat: 22.60, lng: 88.40, active: true });
    const jpeg = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#99bb99' } }).jpeg().toBuffer();
    const payload = { lat: store.lat, lng: store.lng, accuracy: 10, selfie: `data:image/jpeg;base64,${jpeg.toString('base64')}` };
    assert.equal((await call('/attendance/check-in', 'POST', token, payload)).status, 201);
    assert.equal((await call('/attendance/check-in', 'POST', token, payload)).status, 409);
    assert.equal((await call('/attendance/break-start', 'POST', token, {})).status, 200);
    assert.equal((await call('/attendance/check-out', 'POST', token, { lat: otherStore.lat, lng: otherStore.lng, accuracy: 10 })).status, 409);
    assert.equal((await call('/attendance/break-end', 'POST', token, { lat: 0, lng: 0, accuracy: 10 })).status, 403);
    assert.equal((await call('/attendance/break-end', 'POST', token, { lat: otherStore.lat, lng: otherStore.lng, accuracy: 10 })).status, 200);
    assert.equal((await call('/attendance/check-out', 'POST', token, { lat: otherStore.lat, lng: otherStore.lng, accuracy: 10 })).status, 200);
    const record = await Attendance.findOne({ day: dayKey() }).lean();
    assert.equal(record.active, false);
    assert.equal(String(record.outStore), String(otherStore._id));
    const actualCalendar = await call(`/attendance/calendar?month=${record.day.slice(0, 7)}`, 'GET', token);
    const row = (await actualCalendar.json()).find(item => item.day === record.day);
    assert.equal(row.status, record.classification);
    assert.equal(row.attendance.active, false);
    assert.equal(row.attendance.breaks.length, 1);
    assert.equal('selfie' in row.attendance, false);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
