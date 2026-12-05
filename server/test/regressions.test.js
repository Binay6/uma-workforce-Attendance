/**
 * FILE GUIDE: Regression tests for production safeguards and attendance invariants. Add a focused test
 * here when fixing a business-rule defect.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstant, validAttendanceTimes, findStore, distanceMeters } from '../src/rules.js';
import { canMonitorLocations, validateConfig } from '../src/config.js';

const date = (value) => new Date(`2026-12-04T${value}:00Z`);
const now = date('12:00');

test('timestamps reject normalized dates and missing timezones', () => {
  for (const value of [null, '2026-02-30T10:00:00Z', '2026-12-04', '2026-12-04T10:00:00']) {
    assert.equal(parseInstant(value), null);
  }
  assert.equal(
    parseInstant('2026-12-04T15:30:00+05:30').toISOString(),
    date('10:00').toISOString(),
  );
});

test('correction cannot overlap breaks or place them outside attendance', () => {
  const breaks = [
    { start: date('09:30'), end: date('10:00') },
    { start: date('10:30'), end: date('11:00') },
  ];
  assert.equal(validAttendanceTimes(date('09:00'), date('11:30'), breaks, now), true);
  assert.equal(validAttendanceTimes(date('09:45'), date('11:30'), breaks, now), false);
  assert.equal(validAttendanceTimes(date('09:00'), date('10:45'), breaks, now), false);
  assert.equal(
    validAttendanceTimes(
      date('09:00'),
      date('11:30'),
      [breaks[0], { start: date('09:45'), end: date('10:30') }],
      now,
    ),
    false,
  );
});

test('checkout cannot leave an open break or be in the future', () => {
  const breaks = [{ start: date('10:00') }];
  assert.equal(validAttendanceTimes(date('09:00'), null, breaks, now), true);
  assert.equal(validAttendanceTimes(date('09:00'), date('11:00'), breaks, now), false);
  assert.equal(validAttendanceTimes(date('09:00'), date('13:00'), [], now), false);
});

test('geofence uses raw distance and excludes disabled stores', () => {
  const lng = ((100.1 / 6371000) * 180) / Math.PI;
  assert.ok(distanceMeters(0, 0, 0, lng) > 100);
  assert.equal(findStore([{ lat: 0, lng }], 0, 0), null);
  assert.equal(findStore([{ lat: 0, lng: 0, active: false }], 0, 0), null);
  assert.equal(
    findStore(
      [
        { code: 'B', lat: 0, lng: 0 },
        { code: 'A', lat: 0, lng: 0 },
      ],
      0,
      0,
    ).store.code,
    'A',
  );
});

test('manager monitoring is explicitly opt-in, never employee-accessible', () => {
  const original = process.env.ALLOW_MANAGER_LOCATION;
  try {
    delete process.env.ALLOW_MANAGER_LOCATION;
    assert.equal(canMonitorLocations('admin'), true);
    assert.equal(canMonitorLocations('manager'), false);
    process.env.ALLOW_MANAGER_LOCATION = 'true';
    assert.equal(canMonitorLocations('manager'), true);
    assert.equal(canMonitorLocations('employee'), false);
  } finally {
    if (original === undefined) delete process.env.ALLOW_MANAGER_LOCATION;
    else process.env.ALLOW_MANAGER_LOCATION = original;
  }
});

test('production rejects demo configuration', () => {
  const keys = ['NODE_ENV', 'MONGO_URI', 'JWT_SECRET', 'DEMO_SEED'];
  const original = keys.map((key) => process.env[key]);
  try {
    Object.assign(process.env, {
      NODE_ENV: 'production',
      MONGO_URI: 'mongodb://localhost/test',
      JWT_SECRET: 'local-demo-example-secret-123456789',
      DEMO_SEED: 'true',
    });
    assert.throws(validateConfig, /production/);
    process.env.JWT_SECRET = 'test-only-configuration-secret-not-for-use';
    process.env.DEMO_SEED = 'false';
    assert.doesNotThrow(validateConfig);
  } finally {
    keys.forEach((key, i) => {
      if (original[i] === undefined) delete process.env[key];
      else process.env[key] = original[i];
    });
  }
});
