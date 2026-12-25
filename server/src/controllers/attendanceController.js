/**
 * FILE GUIDE: HTTP handlers for the attendance lifecycle. Validation, geofence checks and correction
 * approvals occur before writes; unique indexes and optimistic concurrency protect against
 * competing requests. Check model/service rules before changing this file.
 */

import { Attendance, Store, User } from '../models.js';
import {
  CLASSIFICATIONS,
  DAY_MS,
  RETENTION_DAYS,
  canStartBreak,
  csvCell,
  dayKey,
  parseInstant,
  validAttendanceTimes,
  workedMinutes,
  dailyCutoff, isLate, DAILY_BREAK_LIMIT, withinBusinessDay, attendanceClassification,
} from '../rules.js';
import { assertManaged, fail, scope } from '../security.js';
import { compressSelfie } from '../services/selfieService.js';
import {
  approvedCorrection,
  dates,
  openAttendance,
  pagination,
  populateAttendance,
  shiftSnapshot,
  storeSnapshot,
} from '../services/attendanceService.js';
import { geo } from '../services/geofenceService.js';
import { commonShift } from '../services/shiftService.js';
import { closeOverdueAttendance } from '../services/autoCheckout.js';
import { clearEmployeeLocation } from '../services/locationService.js';
import { objectId, trim } from '../utils/input.js';

/** Prefer an open attendance over today's closed record, including overnight. */
export const getCurrentAttendance = async (req, res) => {
  await closeOverdueAttendance(new Date(), req.user._id);
  const attendance = await populateAttendance(
    Attendance.findOne({
      employee: req.user._id,
      $or: [{ active: true }, { day: dayKey() }],
    }).sort({ active: -1, checkIn: -1 }),
  );
  res.json(attendance);
};

/** Validate everything before creating one attendance document. The embedded
 * selfie and unique indexes mean a rejected/racing check-in leaves no orphan image. */
export const checkIn = async (req, res) => {
  const now = new Date();
  const day = dayKey(now);
  if ((req.user.joiningDate && day < req.user.joiningDate) || (req.user.leavingDate && day > req.user.leavingDate))
    fail(403, 'Attendance is outside your recorded employment dates.');
  await closeOverdueAttendance(now, req.user._id);
  if (now >= dailyCutoff(day)) fail(409, 'Daily attendance has closed. Check in tomorrow.');
  if (await Attendance.exists({ employee: req.user._id, $or: [{ active: true }, { day }] })) {
    fail(409, 'You already checked in or have an open attendance record.');
  }
  // Read the assigned shift at check-in, then save a snapshot so later edits do not change history.
  const shift = await commonShift();
  // Reject out-of-range GPS before spending resources decoding the image.
  const match = await geo(req.body);
  const selfie = await compressSelfie(req.body.selfie);
  const attendance = await Attendance.create({
    employee: req.user._id,
    day,
    checkIn: now,
    originalCheckIn: now,
    inStore: match.store._id,
    inStoreSnapshot: storeSnapshot(match.store),
    inDistance: match.distance,
    inAccuracy: req.body.accuracy,
    shiftSnapshot: shiftSnapshot(shift),
    // Nullish coalescing preserves an explicit zero-break override; only null/undefined inherit the shift.
    maxBreaks: DAILY_BREAK_LIMIT,
    lateArrival: isLate(now),
    classification: isLate(now) ? 'late' : 'present',
    selfie,
    selfieExpiresAt: new Date(+now + RETENTION_DAYS * DAY_MS),
  });
  res.status(201).json({ message: 'Checked in successfully.', id: attendance._id });
};

/** The active record's snapshotted allowance governs breaks, not today's shift. */
export const startBreak = async (req, res) => {
  const attendance = await openAttendance(req);
  if (!canStartBreak(attendance.breaks, attendance.maxBreaks))
    fail(409, 'Break limit reached or a break is already open.');
  // Embed breaks in the same document so concurrency checks cover attendance and break state together.
  const now = new Date();
  if (now >= dailyCutoff(attendance.day)) fail(409, 'Daily attendance has closed. Refresh your attendance.');
  attendance.breaks.push({ start: now });
  if (!validAttendanceTimes(attendance.checkIn, null, attendance.breaks))
    fail(409, 'Attendance times conflict. Ask your manager to review.');
  await attendance.save(); // A competing save produces a VersionError -> HTTP 409.
  res.json({ message: 'Break started.' });
};

export const endBreak = async (req, res) => {
  const attendance = await openAttendance(req);
  const activeBreak = attendance.breaks.find((b) => !b.end);
  if (!activeBreak) fail(409, 'No open break.');
  const match = await geo(req.body);
  const now = new Date();
  if (now >= dailyCutoff(attendance.day)) fail(409, 'Daily attendance has closed. Refresh your attendance.');
  activeBreak.end = now;
  activeBreak.endStore = match.store._id;
  activeBreak.endDistance = match.distance;
  activeBreak.endAccuracy = req.body.accuracy;
  if (!validAttendanceTimes(attendance.checkIn, null, attendance.breaks))
    fail(409, 'Attendance times conflict. Ask your manager to review.');
  await attendance.save();
  res.json({ message: 'Break ended.' });
};

/** Any authorized store is allowed at checkout; the assigned store is not a GPS restriction. */
export const checkOut = async (req, res) => {
  const attendance = await openAttendance(req);
  if (attendance.breaks.some((b) => !b.end)) fail(409, 'End your break first.');
  const match = await geo(req.body);
  const now = new Date();
  if (!validAttendanceTimes(attendance.checkIn, now, attendance.breaks, now))
    fail(409, 'Attendance times conflict. Ask your manager to review.');
  if (now >= dailyCutoff(attendance.day)) fail(409, 'Daily attendance has closed. Refresh your attendance.');
  attendance.checkoutType = 'manual';
  attendance.checkOut = now;
  attendance.originalCheckOut ??= now;
  attendance.outStore = match.store._id;
  attendance.outStoreSnapshot = storeSnapshot(match.store);
  attendance.outDistance = match.distance;
  attendance.outAccuracy = req.body.accuracy;
  // Closing the record releases the unique active-attendance constraint for a future day.
  attendance.active = false;
  await attendance.save();
  // Read-time monitoring checks the open attendance independently. If the
  // auxiliary cleanup fails after the save, do not report checkout as failed.
  await clearEmployeeLocation(req.user._id, attendance._id).catch(() => {
    console.error('Location cleanup after checkout failed; stale sample will expire.');
  });
  res.json({ message: 'Checked out successfully.' });
};

/** Return arrays as before. Paginated callers can fetch large registers safely;
 * old callers get an explicit error rather than a silently truncated result. */
export const listAttendance = async (req, res) => {
  const page = pagination(req.query);
  const query = populateAttendance(
    Attendance.find({ ...(await scope(req)), ...dates(req) }).sort({
      day: -1,
      checkIn: -1,
      _id: -1,
    }),
  );
  if (page) return res.json(await query.skip(page.skip).limit(page.limit));
  const rows = await query.limit(5001);
  if (rows.length > 5000) fail(400, 'Choose a shorter date range or use pagination / CSV export.');
  res.json(rows);
};

/** CSV contains only authorized attendance, never image bytes or live locations. */
export const exportAttendance = async (req, res) => {
  const rows = await populateAttendance(
    Attendance.find({ ...(await scope(req)), ...dates(req) }).sort({
      day: -1,
      checkIn: -1,
      _id: -1,
    }),
  ).limit(50001);
  if (rows.length > 50000) fail(400, 'Shorten report range.');
  const lines = [
    [
      'Date',
      'Employee ID',
      'Name',
      'Check-in (IST)',
      'Check-out (IST)',
      'Check-in store',
      'Check-out store',
      'Breaks',
      'Worked minutes',
      'Status',
      'Source',
      'Manager note',
    ],
  ];
  const formatTime = (date) =>
    date ? new Date(date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '';
  for (const attendance of rows) {
    lines.push([
      attendance.day,
      attendance.employee?.employeeId,
      attendance.employee?.name,
      formatTime(attendance.checkIn),
      formatTime(attendance.checkOut),
      attendance.inStoreSnapshot?.name || attendance.inStore?.name,
      attendance.outStoreSnapshot?.name || attendance.outStore?.name,
      attendance.breaks.length,
      workedMinutes(attendance),
      attendance.classification,
      attendance.source,
      attendance.managerNote,
    ]);
  }
  res
    .set('Cache-Control', 'no-store')
    .attachment('uma-attendance.csv')
    .type('text/csv')
    .send('\uFEFF' + lines.map((row) => row.map(csvCell).join(',')).join('\r\n'));
};

/** Manual attendance requires an approved correction and contains no GPS claims. */
export const createManualAttendance = async (req, res) => {
  const employee = objectId(req.body.employee, 'employee');
  const storeId = objectId(req.body.store, 'store');
  const { classification } = req.body;
  const note = trim(req.body.note, 500);
  if (!note || !CLASSIFICATIONS.includes(classification))
    fail(400, 'Employee, store, classification and note required.');
  await assertManaged(req, employee);
  //const user = await User.findOne({ _id: employee, role: 'employee' });
  const user = await User.findOne({
    _id: employee,
    role: { $in: ['employee', 'manager'] },
  });
  
  const store = await Store.findOne({ _id: storeId, active: true });
  if (!user || !store) fail(400, 'Invalid employee or store.');
  const checkIn = parseInstant(req.body.checkIn);
  const checkOut = parseInstant(req.body.checkOut);
  if (!checkIn || !checkOut || !validAttendanceTimes(checkIn, checkOut))
    fail(400, 'Enter valid past attendance times with timezone.');
  const day = dayKey(checkIn);
  if (!withinBusinessDay(checkIn, checkOut)) fail(400, 'Attendance must end by 11:59 PM IST on the same day.');
  if ((user.joiningDate && day < user.joiningDate) || (user.leavingDate && day > user.leavingDate))
    fail(400, 'Attendance is outside employment dates.');
  const requestId = await approvedCorrection(user._id, day);
  if (
    await Attendance.exists({
      employee: user._id,
      checkIn: { $lt: checkOut },
      $or: [{ active: true }, { checkOut: { $gt: checkIn } }],
    })
  ) {
    fail(409, 'These times overlap another attendance record. Resolve it first.');
  }
  const shift = await commonShift();
  await Attendance.create({
    employee: user._id,
    day,
    checkIn,
    checkOut,
    inStore: store._id,
    outStore: store._id,
    inStoreSnapshot: storeSnapshot(store),
    outStoreSnapshot: storeSnapshot(store),
    shiftSnapshot: shiftSnapshot(shift),
    maxBreaks: DAILY_BREAK_LIMIT,
    classification: attendanceClassification(classification, checkIn),
    lateArrival: isLate(checkIn),
    active: false,
    source: 'manual',
    manualBy: req.user._id,
    manualRequest: requestId,
    managerNote: note,
  });
  res.status(201).json({ message: 'Manual attendance created without GPS or selfie evidence.' });
};

/** Only permitted staff may retrieve unexpired private evidence. */
export const getSelfie = async (req, res) => {
  const attendance = await Attendance.findById(req.params.id).select('+selfie');
  if (!attendance) fail(404, 'Attendance not found.');
  // await assertManaged(req, attendance.employee);
 await assertManaged(req, attendance.employee, {
  allowSelf: true
});
 
 if (
    !attendance.selfie ||
    !attendance.selfieExpiresAt ||
    attendance.selfieExpiresAt <= new Date()
  ) {
    fail(404, 'Selfie expired or unavailable.');
  }
  res.set('Cache-Control', 'private, no-store').type('image/jpeg').send(attendance.selfie);
};

/** Manual classifications remain independent of correction approvals. A reason
 * and previous/next status are recorded for traceability. */
export const classifyAttendance = async (req, res) => {
  const attendance = await Attendance.findById(req.params.id);
  if (!attendance) fail(404, 'Attendance not found.');
  await assertManaged(req, attendance.employee);
  const classification = req.body.classification;
  const note = trim(req.body.note, 500);
  if ((!CLASSIFICATIONS.includes(classification) && !(classification === 'absent' && attendance.classification === 'absent')) || !note)
    fail(400, 'A valid classification and manager note are required.');
  attendance.classificationHistory.push({
    by: req.user._id,
    at: new Date(),
    note,
    previous: attendance.classification,
    next: attendanceClassification(classification, attendance.checkIn),
  });
  attendance.classification = attendanceClassification(classification, attendance.checkIn);
  attendance.lateArrival = isLate(attendance.checkIn);
  attendance.managerNote = note;
  await attendance.save();
  res.json(attendance);
};

/** Correct timestamps only after approval. Preserve original GPS evidence and
 * all prior values, and verify the complete attendance/break timeline. */
export const correctAttendance = async (req, res) => {
  const attendance = await Attendance.findById(req.params.id);
  if (!attendance) fail(404, 'Attendance not found.');
  await assertManaged(req, attendance.employee);
  const note = trim(req.body.note, 500);
  const classification = req.body.classification;
  if (!note || (!CLASSIFICATIONS.includes(classification) && !(classification === 'absent' && attendance.classification === 'absent')))
    fail(400, 'Correction requires a note and classification.');
  const hasIn = req.body.checkIn !== undefined;
  const hasOut = req.body.checkOut !== undefined;
  if (!hasIn && !hasOut) fail(400, 'Provide corrected times, or use classification only.');
  const checkIn = hasIn ? parseInstant(req.body.checkIn) : attendance.checkIn;
  const checkOut = hasOut ? parseInstant(req.body.checkOut) : attendance.checkOut;
  if (
    !checkIn ||
    (hasOut && !checkOut) ||
    dayKey(checkIn) !== attendance.day ||
    !validAttendanceTimes(checkIn, checkOut, attendance.breaks) ||
    !withinBusinessDay(checkIn, checkOut, attendance.breaks)
  ) {
    fail(
      400,
      'Corrected times must be valid, on the original business date, and contain all recorded breaks.',
    );
  }
  if (
    +checkIn === +attendance.checkIn &&
    (checkOut ? +checkOut : null) === (attendance.checkOut ? +attendance.checkOut : null)
  ) {
    fail(400, 'Corrected timestamps must change at least one existing time.');
  }
  const requestId = await approvedCorrection(attendance.employee, attendance.day, attendance);
  // Exclude this record. Check for another interval that would intersect the
  // corrected one, including another overnight/open attendance.
  const other = await Attendance.exists({
    _id: { $ne: attendance._id },
    employee: attendance.employee,
    ...(checkOut ? { checkIn: { $lt: checkOut } } : {}),
    $or: [{ active: true }, { checkOut: { $gt: checkIn } }],
  });
  if (other) fail(409, 'Corrected times overlap another attendance record.');
  const wasActive = attendance.active;
  if (attendance.source === 'gps') {
    attendance.originalCheckIn ??= attendance.corrections[0]?.previousIn ?? attendance.checkIn;
    if (attendance.checkOut && attendance.corrections.length === 0)
      attendance.originalCheckOut ??= attendance.checkOut;
  }
  attendance.corrections.push({
    by: req.user._id,
    at: new Date(),
    note,
    request: requestId,
    previousIn: attendance.checkIn,
    previousOut: attendance.checkOut,
    previousClassification: attendance.classification,
  });
  attendance.checkIn = checkIn;
  attendance.checkOut = checkOut;
  attendance.active = !checkOut;
  if (checkOut && (hasOut || !attendance.checkoutType)) attendance.checkoutType = checkOut.getTime() === dailyCutoff(attendance.day).getTime() && attendance.checkoutType === 'automatic' ? 'automatic' : 'manual';
  attendance.classification = attendanceClassification(classification, attendance.checkIn);
  attendance.lateArrival = isLate(attendance.checkIn);
  attendance.managerNote = note;
  await attendance.save();
  if (wasActive && !attendance.active) {
    await clearEmployeeLocation(attendance.employee, attendance._id).catch(() => {
      console.error('Location cleanup after correction failed; stale sample will expire.');
    });
  }
  res.json({ message: 'Attendance corrected with audit trail.' });
};
