/** FILE GUIDE: Pure frontend calendar navigation and display totals. Test without browser or server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { monthsForQuarter, moveMonth, quarterFor, summarizeDays } from '../src/utils/calendar.js';

test('quarter selection and year boundary navigation', () => {
  assert.equal(quarterFor('2026-12'), '2026-Q4');
  assert.deepEqual(monthsForQuarter('2026-Q4'), ['2026-10', '2026-11', '2026-12']);
  assert.equal(moveMonth('2026-12', 1), '2027-01');
  assert.equal(quarterFor(moveMonth('2027-01', -1)), '2026-Q4');
});

test('quarter and month totals include today but exclude upcoming holidays and leave', () => {
  const statuses = [
    'present',
    'late',
    'half-day',
    'absent',
    'missing',
    'leave',
    'holiday',
    'week-off',
    'pending',
    'unknown',
    'holiday',
    'leave',
  ];
  const days = statuses.map((status, index) => ({
    day: `2026-12-${String(index + 1).padStart(2, '0')}`,
    status,
  }));
  assert.deepEqual(summarizeDays(days, '2026-12-10'), {
    elapsed: 10,
    attended: 2,
    halfDay: 1,
    absent: 1,
    missing: 1,
    leave: 1,
    holiday: 1,
    weekOff: 1,
    pending: 2,
  });
  assert.equal(summarizeDays(days, '2026-11-30').elapsed, 0);
});
