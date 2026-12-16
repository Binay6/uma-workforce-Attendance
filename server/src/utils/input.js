/**
 * FILE GUIDE: Reusable string, ID and password validation. Reject non-string IDs to avoid query injection
 * and respect bcrypt byte limits.
 */

import { fail } from './errors.js';

/** Only accept a string. Trim surrounding whitespace and cap display fields. */
export function trim(value, max = 200) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Reject arbitrary objects before passing a client-supplied ID to MongoDB. */
export function objectId(value, label = 'ID') {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) {
    fail(400, `Invalid ${label}.`);
  }
  return value;
}

export function validPassword(value, minimum = 8) {
  // bcrypt truncates after 72 bytes, not 72 JavaScript characters. Reject
  // longer new passwords rather than silently hashing only a prefix.
  return (
    typeof value === 'string' && value.length >= minimum && Buffer.byteLength(value, 'utf8') <= 72
  );
}
