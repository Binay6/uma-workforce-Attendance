/**
 * FILE GUIDE: Dependency-free tests for pure attendance and geofence rules. These tests are fast and
 * deterministic; they do not replace MongoDB and HTTP integration tests.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayKey,
  validDate,
  coordinates,
  distanceMeters,
  findStore,
  findNearestStore,
  RADIUS,
  shiftActive,
  canStartBreak,
  csvCell,
  workedMinutes,
} from '../src/rules.js';
test('IST day changes at midnight', () =>
  assert.equal(dayKey(new Date('2026-12-04T18:31:00Z')), '2026-12-05'));
test('strict real dates', () => {
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(validDate('2026-02-28'), true);
});
test('reject invalid coordinates', () => {
  assert.equal(coordinates(91, 0), false);
  assert.equal(coordinates('22', 88), false);
});
test('distance at same point', () => assert.equal(distanceMeters(22, 88, 22, 88), 0));
test('geofence inside and outside', () => {
  const s = { lat: 22, lng: 88 };
  assert.ok(findStore([s], 22.0005, 88));
  assert.equal(findStore([s], 22.001, 88), null);
});
test('nearest store', () =>
  assert.equal(
    findStore(
      [
        { lat: 22.0005, lng: 88 },
        { lat: 22, lng: 88 },
      ],
      22,
      88,
    ).distance,
    0,
  ));
test('day shift', () =>
  assert.equal(shiftActive({ start: '09:00', end: '18:00' }, new Date('2026-12-04T04:00Z')), true));
test('overnight shift', () =>
  assert.equal(shiftActive({ start: '22:00', end: '06:00' }, new Date('2026-12-04T20:00Z')), true));
test('outside shift', () =>
  assert.equal(
    shiftActive({ start: '09:00', end: '18:00' }, new Date('2026-12-04T20:00Z')),
    false,
  ));
test('break limit and open break', () => {
  assert.equal(canStartBreak([], 0), false);
  assert.equal(canStartBreak([{ start: 1 }], 2), false);
  assert.equal(canStartBreak([{ start: 1, end: 2 }], 2), true);
});
test('CSV injection mitigation', () => assert.equal(csvCell('=1+1'), '"\'=1+1"'));
test('worked minutes subtract breaks', () =>
  assert.equal(
    workedMinutes({
      checkIn: '2026-12-04T01:00Z',
      checkOut: '2026-12-04T03:00Z',
      breaks: [{ start: '2026-12-04T01:30Z', end: '2026-12-04T01:45Z' }],
    }),
    105,
  ));

test('diagnostics can identify a store beyond the geofence without accepting it', () => {
  const store = { code: 'S1', lat: 22, lng: 88, active: true };
  const nearest = findNearestStore([store], 22.002, 88);
  assert.equal(nearest.store, store);
  assert.ok(nearest.distance > RADIUS);
  assert.equal(findStore([store], 22.002, 88), null);
});

test('nearest diagnostics ignore disabled and invalid stores', () => {
  const stores = [
    { code: 'OFF', lat: 22, lng: 88, active: false },
    { code: 'BAD', lat: '22', lng: 88, active: true },
  ];
  assert.equal(findNearestStore(stores, 22, 88), null);
  assert.equal(findStore(stores, 22, 88), null);
  assert.equal(findNearestStore([], 22, 88), null);
});

test('identical coordinates remain eligible at zero distance', () => {
  const store = { code: 'S1', lat: 22, lng: 88, active: true };
  assert.equal(findStore([store], 22, 88).distance, 0);
});

test('geofence boundary remains inclusive without rounding', () => {
  const store = { code: 'S1', lat: 0, lng: 0 };
  const delta = (RADIUS / 6371000) * (180 / Math.PI);
  assert.ok(findStore([store], delta * (1 - 1e-8), 0));
  assert.equal(findStore([store], delta * (1 + 1e-8), 0), null);
});
