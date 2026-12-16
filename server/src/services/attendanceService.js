/**
 * FILE GUIDE: Shared attendance query helpers, snapshots, pagination and approved-correction lookup.
 * Controllers reuse these to avoid inconsistent rules between listing, editing and exporting.
 */

import { Attendance, Request } from '../models.js';
import { DAY_MS, dayKey, validDate } from '../rules.js';
import { fail } from '../utils/errors.js';

/** Populate display fields without fetching private selfie bytes. */
export const populateAttendance = (query) =>
  query.populate('employee', 'name employeeId store').populate('inStore outStore', 'name code');

/** An overnight record stays open even if today's calendar date has changed. */
export async function openAttendance(req) {
  const attendance = await Attendance.findOne({ employee: req.user._id, active: true });
  if (!attendance) fail(409, 'No open attendance.');
  return attendance;
}

export function dates(req) {
  const today = dayKey();
  const from = req.query.from ?? today.slice(0, 7) + '-01';
  const to = req.query.to ?? today;
  if (!validDate(from) || !validDate(to) || from > to) fail(400, 'Invalid date range.');
  if ((Date.parse(to) - Date.parse(from)) / DAY_MS > 366) fail(400, 'Choose at most 366 days.');
  return { day: { $gte: from, $lte: to } };
}

export const storeSnapshot = (store) => ({
  code: store.code,
  name: store.name,
  lat: store.lat,
  lng: store.lng,
});
export const shiftSnapshot = (shift) =>
  shift ? { shiftId: shift._id, name: shift.name, start: shift.start, end: shift.end } : undefined;

/** One approval authorizes one new application on this employee/date record.
 * The linked request ID is saved in the same attendance document as the
 * correction. Optimistic concurrency/unique indexes prevent competing saves. */
export async function approvedCorrection(employee, day, attendance = null) {
  const used = [
    attendance?.manualRequest,
    ...(attendance?.corrections ?? []).map((c) => c.request),
  ].filter(Boolean);
  const request = await Request.findOne({
    employee,
    kind: 'correction',
    from: day,
    to: day,
    status: 'approved',
    ...(used.length ? { _id: { $nin: used } } : {}),
  })
    .sort({ reviewedAt: -1, _id: -1 })
    .select('_id');
  if (!request) fail(400, 'Approve an unused attendance correction request for this date first.');
  return request._id;
}

/** Optional bounded pagination preserves the legacy array response contract. */
export function pagination(query) {
  if (query.page === undefined && query.limit === undefined) return null;
  const page = query.page ?? '1';
  const limit = query.limit ?? '100';
  if (
    typeof page !== 'string' ||
    typeof limit !== 'string' ||
    !/^\d+$/.test(page) ||
    !/^\d+$/.test(limit)
  ) {
    fail(400, 'Invalid pagination values.');
  }
  const pageNumber = Number(page);
  const pageSize = Number(limit);
  if (pageNumber < 1 || pageNumber > 10000 || pageSize < 1 || pageSize > 100) {
    fail(400, 'Choose page 1–10000 and limit 1–100.');
  }
  return { skip: (pageNumber - 1) * pageSize, limit: pageSize };
}
