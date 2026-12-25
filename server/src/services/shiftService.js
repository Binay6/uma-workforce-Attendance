/** Shared common shift configuration and lookup. Historical attendance snapshots are immutable. */
import { Shift } from '../models.js';
import { fail } from '../utils/errors.js';
import { validClock, SHIFT_START, DAILY_BREAK_LIMIT } from '../rules.js';

export function shiftFields(body) {
  if (body.start !== SHIFT_START || !validClock(body.end) || body.end <= SHIFT_START ||
      body.maxBreaks !== DAILY_BREAK_LIMIT)
    fail(400, 'Common shift must start at 10:00 AM, end later on the same day and allow two breaks.');
  return { name: 'Common shift', start: SHIFT_START, end: body.end, maxBreaks: DAILY_BREAK_LIMIT };
}

/** Do not silently choose an old shift or invent the real business closing time. */
export async function commonShift(required = true) {
  const configured = await Shift.findOne({ commonKey: 'workforce' });
  if (!configured && required) fail(409, 'Admin must configure the common shift first.');
  return configured;
}
