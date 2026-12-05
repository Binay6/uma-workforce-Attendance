/**
 * FILE GUIDE: Employee directory and admin assignment changes. Verify role/status, shift and store
 * constraints; prevent disabling or changing role with open attendance and clear incompatible
 * tracking state.
 */

import { Attendance, Shift, Store, User } from '../models.js';
import { fail, publicUser } from '../security.js';
import { objectId } from '../utils/input.js';
import { clearEmployeeLocation } from '../services/locationService.js';

/** Admin sees all accounts; manager sees employees assigned to their store. */
export const listUsers = async (req, res) => {
  const filter =
    req.user.role === 'admin'
      ? {}
      : req.user.store
        ? { store: req.user.store, role: 'employee' }
        : { _id: null };
  res.json((await User.find(filter).populate('store shift').sort('employeeId')).map(publicUser));
};

export const updateUser = async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) fail(404, 'Employee not found.');
  if (user.role === 'admin') fail(400, 'Admin account cannot be modified here.');
  const {
    role = user.role,
    status = user.status,
    store = user.store,
    shift = user.shift,
    maxBreaks = user.maxBreaks,
    weekOffs = user.weekOffs,
  } = req.body;
  if (
    !['employee', 'manager'].includes(role) ||
    !['pending', 'active', 'disabled'].includes(status)
  )
    fail(400, 'Invalid role or status.');
  // Values supplied by the browser must be strings or null, not query objects.
  if (req.body.store !== undefined && store !== null) objectId(store, 'store');
  if (req.body.shift !== undefined && shift !== null) objectId(shift, 'shift');
  if (store && !(await Store.exists({ _id: store, active: true }))) fail(400, 'Store is invalid.');
  if (shift && !(await Shift.exists({ _id: shift }))) fail(400, 'Shift is invalid.');
  if (status === 'active' && (!store || (role === 'employee' && !shift)))
    fail(400, 'Assign store and employee shift before activation.');
  if (maxBreaks !== null && (!Number.isInteger(maxBreaks) || maxBreaks < 0 || maxBreaks > 20))
    fail(400, 'Break limit must be 0–20 or null.');
  if (!Array.isArray(weekOffs) || weekOffs.some((x) => !Number.isInteger(x) || x < 0 || x > 6))
    fail(400, 'Invalid week-off days.');
  if (
    (status !== 'active' || role !== 'employee') &&
    (await Attendance.exists({ employee: user._id, active: true }))
  ) {
    fail(
      409,
      'Resolve the employee’s open attendance before changing role or disabling the account.',
    );
  }
  const clearTracking =
    status !== 'active' || role !== 'employee' || String(shift ?? '') !== String(user.shift ?? '');
  Object.assign(user, {
    role,
    status,
    store: store || null,
    shift: shift || null,
    maxBreaks,
    weekOffs: [...new Set(weekOffs)],
  });
  await user.save();
  if (clearTracking)
    await clearEmployeeLocation(user._id).catch(() =>
      console.error('Location cleanup after account change failed.'),
    );
  res.json(publicUser(user));
};
