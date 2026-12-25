/**
 * FILE GUIDE: Deterministic tests for monthly calendar boundaries, holiday/leave precedence and actual
 * attendance details. These do not exercise Express or MongoDB.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, monthDays, shiftEnd } from '../src/services/calendarRules.js';

// Reuse fixed dates to make the tests independent of the machine's timezone and current day.
const now = new Date('2026-12-05T18:00:00+05:30');
const employee = { status: 'active', joiningDate: '2026-12-01', shift: { start: '09:00', end: '17:00' } };
const calendar = (overrides) =>
  buildCalendar({
    days: monthDays('2026-12'),
    attendance: [],
    requests: [],
    holidays: [],
    employee,
    now,
    ...overrides,
  });
const find = (rows, day) => rows.find((row) => row.day === day);

test('month validation and leap-year day counts', () => {
  assert.equal(monthDays('2024-02').length, 29);
  assert.equal(monthDays('2026-02').length, 28);
  assert.equal(monthDays('2026-13'), null);
  assert.equal(monthDays({ month: '2026-12' }), null);
});
test('shift end uses IST and overnight shift ends on next day', () => {
  assert.equal(shiftEnd('2026-12-05', employee.shift).toISOString(), '2026-12-05T11:30:00.000Z');
  assert.equal(
    shiftEnd('2026-12-05', { start: '22:00', end: '06:00' }).toISOString(),
    '2026-12-06T00:30:00.000Z',
  );
});
test('no automatic absence before daily cutoff, no overnight exception', () => {
  assert.equal(
    find(calendar({ now: new Date('2026-12-05T12:00:00+05:30') }), '2026-12-05').status,
    'pending',
  );
  assert.equal(find(calendar(), '2026-12-05').status, 'pending');
  assert.equal(
    find(
      calendar({
        employee: { ...employee, shift: { start: '22:00', end: '06:00' } },
        now: new Date('2026-12-06T02:00:00+05:30'),
      }),
      '2026-12-05',
    ).status,
    'absent',
  );
  assert.equal(find(calendar(), '2026-12-07').status, 'future');
});
test('approved and legacy leave, holidays and missed days without creating attendance', () => {
  const rows = calendar({
    requests: [
      { kind: 'leave', status: 'approved', from: '2026-11-30', to: '2026-12-01' },
      { kind: 'week-off', status: 'approved', from: '2026-12-02', to: '2026-12-02' },
      { kind: 'leave', status: 'pending', from: '2026-12-03', to: '2026-12-03' },
    ],
    holidays: [{ day: '2026-12-04', name: 'Holiday' }],
  });
  assert.equal(find(rows, '2026-12-01').status, 'leave');
  assert.equal(find(rows, '2026-12-02').status, 'leave');
  assert.equal(find(rows, '2026-12-03').status, 'absent');
  assert.equal(find(rows, '2026-12-04').status, 'holiday');
  assert.equal(find(rows, '2026-12-06').status, 'future');
});
test('actual attendance wins over holidays; details include net work time and no selfie', () => {
  const record = {
    day: '2026-12-04',
    classification: 'half-day',
    active: false,
    checkIn: new Date('2026-12-04T09:00:00+05:30'),
    checkOut: new Date('2026-12-04T14:00:00+05:30'),
    breaks: [
      { start: new Date('2026-12-04T12:00:00+05:30'), end: new Date('2026-12-04T12:30:00+05:30') },
    ],
    selfie: 'secret',
  };
  const day = find(
    calendar({ attendance: [record], holidays: [{ day: record.day, name: 'Holiday' }] }),
    record.day,
  );
  assert.equal(day.status, 'half-day');
  assert.equal(day.holiday, 'Holiday');
  assert.equal(day.attendance.workedMinutes, 270);
  assert.equal('selfie' in day.attendance, false);
});
test('unknown employment dates or dates before joining are not marked leave', () => {
  assert.equal(
    find(calendar({ employee: { ...employee, shift: null } }), '2026-12-05').status,
    'pending',
  );
  assert.equal(
    find(
      calendar({ employee: { ...employee, joiningDate: '2026-12-04' } }),
      '2026-12-03',
    ).status,
    'unknown',
  );
});

test('calendar quarter is complete including leap years and 92-day Q4', async () => {
  const { quarterDays } = await import('../src/services/calendarRules.js');
  const q4 = quarterDays('2026-Q4');
  assert.equal(q4.length, 92);
  assert.equal(q4[0], '2026-10-01');
  assert.equal(q4.at(-1), '2026-12-31');
  assert.equal(quarterDays('2024-Q1').length, 91);
  assert.equal(quarterDays('2026-Q1').length, 90);
  assert.equal(quarterDays('2026-Q5'), null);
  assert.equal(quarterDays(['2026-Q4']), null);
});

test('demo history covers past two months and current month without today or future records', async () => {
  const { demoHistoryPlan } = await import('../src/services/demoHistoryRules.js');
  const plan = demoHistoryPlan(now);
  assert.equal(plan.first, '2026-10-01');
  assert.equal(plan.days.at(-1).day, '2026-12-04');
  assert.equal(new Set(plan.days.map((row) => row.day)).size, plan.days.length);
  for (const status of ['present', 'late', 'half-day', 'leave', 'automatic-leave', 'holiday'])
    assert.ok(plan.days.some((row) => row.status === status));
  assert.equal(demoHistoryPlan(new Date('2027-01-01T01:00:00+05:30')).first, '2026-11-01');
  assert.deepEqual(demoHistoryPlan(now), plan);
});

test('unknown joining date never creates guessed historical leave', () => {
  assert.equal(find(calendar({ employee: { ...employee, joiningDate: undefined } }), '2026-12-03').status, 'unknown');
});

test('approved half-day without attendance has no invented timestamps and counts once', () => {
  const rows = calendar({ requests: [{ kind:'half-day', status:'approved', from:'2026-12-03', to:'2026-12-03' }] });
  const day = find(rows, '2026-12-03');
  assert.equal(day.status, 'half-day');
  assert.equal(day.attendance, null);
  assert.equal(day.late, false);
});
test('holiday beats approved or legacy leave when no attendance exists; future leave is visible', () => {
  const rows = calendar({ requests: [
    { kind:'leave', status:'approved', from:'2026-12-03', to:'2026-12-09' },
    { kind:'week-off', status:'approved', from:'2026-12-01', to:'2026-12-01' }
  ], holidays:[{ day:'2026-12-04', name:'Holiday' },{ day:'2026-12-08', name:'Future holiday' }] });
  assert.equal(find(rows,'2026-12-01').status,'leave');
  assert.equal(find(rows,'2026-12-04').status,'holiday');
  assert.equal(find(rows,'2026-12-07').status,'leave');
  assert.equal(find(rows,'2026-12-08').status,'holiday');
});
test('employment boundaries are inclusive for disabled staff, unknown dates do not become leave', () => {
  const rows = calendar({ employee: { ...employee, status:'disabled', joiningDate:'2026-12-02', leavingDate:'2026-12-04' } });
  assert.equal(find(rows,'2026-12-01').status,'unknown');
  assert.equal(find(rows,'2026-12-02').status,'absent');
  assert.equal(find(rows,'2026-12-04').status,'absent');
  assert.equal(find(rows,'2026-12-05').status,'unknown');
});
test('legacy absence or manually classified leave does not count lateness', () => {
  const rows = calendar({ attendance: [{ day:'2026-12-04', classification:'absent', lateArrival:true, breaks:[] }] });
  assert.equal(find(rows,'2026-12-04').status,'absent');
  assert.equal(find(rows,'2026-12-04').late,false);
});

test('published holidays remain visible before joining, without joining date, and in future', () => {
  const holidays = [{ day: '2026-12-04', name: 'Company holiday' }, { day: '2026-12-25', name: 'Future holiday' }];
  for (const person of [employee, { ...employee, joiningDate: undefined }, { ...employee, joiningDate: '2026-12-06' }]) {
    const rows = calendar({ holidays, employee: person });
    assert.equal(find(rows, '2026-12-04').holiday, 'Company holiday');
    assert.equal(find(rows, '2026-12-25').holiday, 'Future holiday');
  }
  assert.equal(find(calendar({ holidays }), '2026-12-25').status, 'holiday');
  assert.equal(find(calendar({ holidays, employee: { ...employee, joiningDate: undefined } }), '2026-12-04').status, 'unknown');
});

test('cutoff is inclusive, Sunday is not a fixed weekly off, and month-end has no pending eligible days', () => {
  const before = calendar({ now: new Date('2026-12-31T23:58:59+05:30') });
  const after = calendar({ now: new Date('2026-12-31T23:59:00+05:30') });
  assert.equal(find(before, '2026-12-31').status, 'pending');
  assert.equal(find(after, '2026-12-31').status, 'absent');
  assert.equal(find(after, '2026-12-06').status, 'absent');
  assert.ok(after.every(x => x.status === 'absent'));
  assert.ok(after.every(x => x.attendance === null));
});

test('rejected leave does not excuse absence; historically classified leave is preserved', () => {
  const rows = calendar({
    requests: [{ kind: 'leave', status: 'rejected', from: '2026-12-01', to: '2026-12-02' }],
    attendance: [{ day: '2026-12-02', classification: 'leave', breaks: [] }],
  });
  assert.equal(find(rows, '2026-12-01').status, 'absent');
  assert.equal(find(rows, '2026-12-02').status, 'leave');
});
