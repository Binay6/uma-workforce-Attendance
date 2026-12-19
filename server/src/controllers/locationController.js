/**
 * FILE GUIDE: Foreground location API. Validate employee eligibility and protect against stale location
 * writes. Staff monitoring exposes only allowed, fresh samples tied to open attendance.
 */

import { Attendance, User } from '../models.js';
import { coordinates, LOCATION_FRESH_MS, shiftActive } from '../rules.js';
import { fail, scope } from '../security.js';
import { clearEmployeeLocation, revisionCondition } from '../services/locationService.js';
import { canMonitorLocations } from '../config.js';
import { commonShift } from '../services/shiftService.js';

/** Accept a foreground sample only during an open attendance and assigned shift.
 * The receiving server's timestamp and revision guard protect against older
 * in-flight writes winning a race with stop, checkout or a newer sample. */
export const updateLocation = async (req, res) => {
  const receivedAt = new Date();
  const { lat, lng, accuracy } = req.body;
  if (!coordinates(lat, lng) || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 1000) {
    fail(400, 'Invalid location.');
  }
  const shift = await commonShift(false);
  if (!shiftActive(shift, receivedAt)) return res.status(204).end();
  const attendance = await Attendance.findOne({ employee: req.user._id, active: true }).select(
    '_id',
  );
  if (!attendance) return res.status(204).end();

  await User.updateOne(
    {
      _id: req.user._id,
      //role: 'employee',
      role: { $in: ['employee', 'manager'] },
      status: 'active',
      shift: req.user.shift,
      $and: [
        revisionCondition(req.user.locationRevision ?? 0),
        { $or: [{ 'location.at': { $lt: receivedAt } }, { 'location.at': { $exists: false } }] },
      ],
    },
    { $set: { location: { lat, lng, accuracy, at: receivedAt, attendanceId: attendance._id } } },
  );
  // Keep the existing 204 response contract, whether eligible or not. The
  // monitoring endpoint rechecks eligibility independently on every read.
  res.status(204).end();
};

export const clearLocation = async (req, res) => {
  await clearEmployeeLocation(req.user._id);
  res.status(204).end();
};

/** Display only fresh, eligible samples from the same currently open attendance.
 * A racing POST after checkout must never make a closed session visible again. */
export const listLocations = async (req, res) => {
  if (!canMonitorLocations(req.user.role))
    fail(403, 'Location monitoring is restricted to authorized administrators.');
  const now = new Date();
  const shift = await commonShift(false);
  const filter = await scope(req);
  const assigned = filter.employee ? { _id: filter.employee } : {};
  const users = await User.find({
    ...assigned,
    //role: 'employee',
    role: { $in: ['employee', 'manager'] },
    status: 'active',
    'location.at': { $gte: new Date(+now - LOCATION_FRESH_MS) },
  })
    .populate('shift')
    .select('name employeeId store shift location');
  const openRecords = await Attendance.find({
    employee: { $in: users.map((u) => u._id) },
    active: true,
  }).select('employee');
  const openByEmployee = new Map(
    openRecords.map((record) => [String(record.employee), String(record._id)]),
  );
  res.set('Cache-Control', 'no-store').json(
    users
      .filter(
        (user) =>
          shiftActive(shift, now) &&
          user.location?.attendanceId &&
          openByEmployee.get(String(user._id)) === String(user.location.attendanceId),
      )
      .map((user) => ({
        name: user.name,
        employeeId: user.employeeId,
        // Do not leak internal attendance IDs or revision counters to the UI.
        location: {
          lat: user.location.lat,
          lng: user.location.lng,
          accuracy: user.location.accuracy,
          at: user.location.at,
        },
      })),
  );
};
