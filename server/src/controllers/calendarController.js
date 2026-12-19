/**
 * FILE GUIDE: Monthly attendance projection and holiday CRUD. Validate month and employee identifiers,
 * reuse existing scope checks, and query only necessary fields. Never return selfie bytes or
 * location evidence in calendar responses.
 */

import { Attendance, Holiday, Request, User } from '../models.js';
import { assertManaged, fail } from '../security.js';
import { objectId, trim } from '../utils/input.js';
import { validDate } from '../rules.js';
import { buildCalendar, monthDays, quarterDays } from '../services/calendarRules.js';

/** Restrict the monthly view to one employee and one month. Staff use the same assigned-store
 * authorization rule as the existing attendance register, including cross-store check-ins. */
export async function getCalendar(req, res) {
  // Retain the v1.2 month API and add a bounded quarter alternative (maximum 92 dates).
  if (req.query.month !== undefined && req.query.quarter !== undefined)
    fail(400, 'Choose either month or quarter.');
  const days =
    req.query.quarter !== undefined ? quarterDays(req.query.quarter) : monthDays(req.query.month);
  if (!days?.length) fail(400, 'Choose a valid month (YYYY-MM) or quarter (YYYY-Q1 to YYYY-Q4).');
  
  // const employeeId =
  //   req.user.role === 'employee' && req.query.employee === undefined
  //     ? req.user._id
  //     : objectId(req.query.employee, 'employee');
  // await assertManaged(req, employeeId);
  // const employee = await User.findOne({ _id: employeeId, role: 'employee' })
  //   .populate('shift')
  //   .lean();

  const employeeId =
  ['employee', 'manager'].includes(req.user.role) &&
  req.query.employee === undefined
    ? req.user._id
    : objectId(req.query.employee, 'employee');

await assertManaged(req, employeeId, {
  allowSelf: true
});

const employee = await User.findOne({
  _id: employeeId,
  role: { $in: ['employee', 'manager'] }
})
  .populate('shift')
  .lean();

  if (!employee) fail(404, 'Employee not found.');
  const first = days[0],
    last = days.at(-1);
  // Select only calendar fields and fetch overlapping approved requests, including requests spanning months.
  const [attendance, requests, holidays] = await Promise.all([
    Attendance.find({ employee: employeeId, day: { $gte: first, $lte: last } })
      .select('day checkIn checkOut active classification breaks checkoutType needsReview lateArrival')
      .lean(),
    Request.find({
      employee: employeeId,
      status: 'approved',
      kind: { $in: ['leave', 'week-off', 'half-day'] },
      from: { $lte: last },
      to: { $gte: first },
    })
      .select('kind from to status')
      .lean(),
    Holiday.find({ day: { $gte: first, $lte: last } })
      .select('day name')
      .lean(),
  ]);
  res.json(buildCalendar({ days, attendance, requests, holidays, employee }));
}

/** All signed-in users may read the company holiday schedule; only admins can change it. */
export async function listHolidays(req, res) {
  const days = monthDays(req.query.month);
  if (!days?.length) fail(400, 'Choose a valid month (YYYY-MM).');
  res.json(
    await Holiday.find({ day: { $gte: days[0], $lte: days.at(-1) } })
      .sort('day')
      .lean(),
  );
}

/** A unique day makes repeated saves safe, without creating duplicate holidays. */
export async function saveHoliday(req, res) {
  const { day } = req.body;
  const name = trim(req.body.name);
  if (!validDate(day) || !name) fail(400, 'Choose a valid date and holiday name.');
  res.json(
    await Holiday.findOneAndUpdate(
      { day },
      { $set: { name } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ),
  );
}

export async function deleteHoliday(req, res) {
  if (!validDate(req.params.day)) fail(400, 'Invalid holiday date.');
  await Holiday.deleteOne({ day: req.params.day });
  res.status(204).end();
}
