import test from 'node:test';
import assert from 'node:assert/strict';
import { countLeaveDays } from '../src/services/leaveRules.js';

test('single-date holiday cannot count as leave; working day can', () => {
  assert.equal(countLeaveDays('2026-12-25','2026-12-25',[{day:'2026-12-25'}]),0);
  assert.equal(countLeaveDays('2026-12-26','2026-12-26',[{day:'2026-12-25'}]),1);
});

test('inclusive cross-year and multi-day ranges exclude unique holiday dates', () => {
  assert.equal(countLeaveDays('2026-12-31','2027-01-02',[
    {day:'2027-01-01'}, {day:'2027-01-01'}, {day:'2027-01-03'}
  ]),2);
  assert.equal(countLeaveDays('2024-02-28','2024-03-01',[{day:'2024-02-29'}]),2);
  assert.equal(countLeaveDays('2026-12-24','2026-12-25',[{day:'2026-12-24'},{day:'2026-12-25'}]),0);
});
