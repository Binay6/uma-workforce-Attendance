/** FILE GUIDE: Pure frontend calendar navigation and display totals. Test without browser or server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { monthsForQuarter, moveMonth, quarterFor, summarizeDays, holidayLabel } from '../src/utils/calendar.js';

test('quarter selection and year boundary navigation', () => {
  assert.equal(quarterFor('2026-12'), '2026-Q4');
  assert.deepEqual(monthsForQuarter('2026-Q4'), ['2026-10', '2026-11', '2026-12']);
  assert.equal(moveMonth('2026-12', 1), '2027-01');
  assert.equal(quarterFor(moveMonth('2027-01', -1)), '2026-Q4');
});

test('quarter and month totals include today but include approved future leave, exclude future holidays', () => {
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
    late: 1,
    leave: 3,
    absent: 2,
    holiday: 1,
    pending: 1,
    unknown: 1,
  });
  assert.equal(summarizeDays(days, '2026-11-30').elapsed, 0);
});

test('holiday label appears independently of attendance status', () => {
  for (const status of ['unknown', 'present', 'late', 'half-day', 'holiday', 'future']) {
    assert.equal(holidayLabel({ status, holiday: 'Company holiday' }), 'Holiday: Company holiday');
  }
  assert.equal(holidayLabel({ status: 'absent', holiday: null }), '');
});
