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
  // Pending registrations must use the shared decision endpoint, including admin decisions.
  if (user.status === 'pending' && status !== 'pending')
    fail(409, 'Use the registration approval action first.');
  if (user.status !== 'pending' && status === 'pending')
    fail(400, 'An existing account cannot return to registration review.');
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

/** Both staff roles can decide a pending registration; only its assigned manager can decide it.
 * The conditional write and version increment prevent concurrent decisions or stale admin edits.
 * A rejection disables the account, without deleting its audit history.
 */
export const decideRegistration = async (req, res) => {
  const id = objectId(req.params.id, 'employee');
  const { decision } = req.body;
  if (!['approve', 'reject'].includes(decision)) fail(400, 'Choose approve or reject.');
  const filter = { _id: id, role: 'employee', status: 'pending' };
  if (req.user.role === 'manager') {
    if (!req.user.store) fail(403, 'No assigned store.');
    filter.store = req.user.store;
  } else if (req.user.role !== 'admin') {
    fail(403, 'You do not have permission.');
  }
  const pending = await User.findOne(filter);
  if (!pending) fail(409, 'Registration is no longer pending or is outside your store.');
  // Recheck the exact account version/store at the final write, not just on the read.
  filter.__v = pending.__v;
  filter.store = pending.store ?? null;
  const at = new Date();
  const set = {
    status: decision === 'approve' ? 'active' : 'disabled',
    registrationReviewedBy: req.user._id,
    registrationReviewedAt: at,
  };
  if (decision === 'approve') {
    if (!pending.store || !(await Store.exists({ _id: pending.store, active: true })))
      fail(400, 'Assign an active store before approving.');
    // Until the common-shift migration is complete, require one unambiguous 10 AM shift.
    // Never invent a normal shift end or silently choose between competing shifts.
    const candidates = await Shift.find({ start: '10:00', end: { $gt: '10:00' } }).limit(2);
    if (candidates.length !== 1)
      fail(409, 'Admin must configure one 10:00 AM common shift before approval.');
    set.shift = candidates[0]._id;
    set.maxBreaks = 2;
    set.weekOffs = [];
  }
  const updated = await User.findOneAndUpdate(filter, {
    $set: set,
    $inc: { __v: 1 },
    $push: { employeeHistory: {
      by: req.user._id, at, action: 'registration-' + decision, fields: ['status']
    } },
  }, { new: true, runValidators: true });
  if (!updated) fail(409, 'Registration changed or was already decided. Refresh the list.');
  res.json(publicUser(updated));
};
