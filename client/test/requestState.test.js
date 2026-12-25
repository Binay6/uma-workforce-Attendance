/**
 * FILE GUIDE: Dependency-free frontend unit tests for asynchronous state, duplicate actions, tracking
 * order and IST shifts. Browser rendering and device permissions require separate tests.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRequestGate,
  createActionLock,
  createSerialQueue,
} from '../src/utils/requestState.js';
import { isShiftActive } from '../src/utils/shift.js';

test('new filter invalidates an older response', () => {
  const gate = createRequestGate();
  const old = gate.next();
  const current = gate.next();
  assert.equal(gate.isCurrent(old), false);
  assert.equal(gate.isCurrent(current), true);
  gate.invalidate();
  assert.equal(gate.isCurrent(current), false);
});

test('rapid duplicate action is blocked until release', () => {
  const lock = createActionLock();
  assert.equal(lock.acquire(), true);
  assert.equal(lock.acquire(), false);
  lock.release();
  assert.equal(lock.acquire(), true);
});

test('location clear runs after pending write even after failure', async () => {
  const queue = createSerialQueue();
  const order = [];
  let finish;
  const write = queue(async () => {
    order.push('write');
    await new Promise((resolve) => {
      finish = resolve;
    });
    throw Error('network');
  });
  const observed = assert.rejects(write, /network/);
  const clear = queue(async () => order.push('clear'));
  await Promise.resolve();
  assert.deepEqual(order, ['write']);
  finish();
  await observed;
  await clear;
  assert.deepEqual(order, ['write', 'clear']);
});

test('shift eligibility uses IST, handles midnight and excludes end', () => {
  const shift = { start: '22:00', end: '06:00' };
  assert.equal(isShiftActive(shift, new Date('2026-12-04T20:30:00Z')), true);
  assert.equal(isShiftActive(shift, new Date('2026-12-05T00:30:00Z')), false);
  assert.equal(isShiftActive({ start: 'invalid', end: '06:00' }), false);
});
