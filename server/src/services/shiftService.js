/**
 * FILE GUIDE: Shared validation for shift configuration. Reject invalid times and break counts; an end
 * earlier than the start is a valid overnight shift.
 */

import { fail } from '../utils/errors.js';
import { trim } from '../utils/input.js';
import { validClock } from '../rules.js';

/** Validate local clock values; an end earlier than start is an overnight shift. */
export function shiftFields(body) {
  const name = trim(body.name);
  const { start, end, maxBreaks } = body;
  if (
    !name ||
    !validClock(start) ||
    !validClock(end) ||
    start === end ||
    !Number.isInteger(maxBreaks) ||
    maxBreaks < 0 ||
    maxBreaks > 20
  ) {
    fail(400, 'Valid name, distinct shift times and 0–20 breaks required.');
  }
  return { name, start, end, maxBreaks };
}
