/**
 * FILE GUIDE: Employee directory and admin assignment changes. Verify role/status, shift and store
 * constraints; prevent disabling or changing role with open attendance and clear incompatible
 * tracking state.
 */

import bcrypt from 'bcryptjs';
import { Attendance, Store, User } from '../models.js';
import { fail, publicUser } from '../security.js';
import { objectId, trim, validPassword } from '../utils/input.js';
import { employeeFields, validateEmployment } from '../services/employeeFields.js';
import { credentialVersion } from '../services/passwordRules.js';
import { commonShift } from '../services/shiftService.js';
import { dayKey } from '../rules.js';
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
  const user = await User.findById(objectId(req.params.id, 'employee'));
  if (!user) fail(404, 'Employee not found.');
  if (user.role === 'admin') fail(400, 'Admin account cannot be modified here.');
  const {
    role = user.role,
    status = user.status,
    store = user.store,
  } = req.body;
  if (
    !['employee', 'manager'].includes(role) ||
    !['pending', 'active', 'disabled'].includes(status)
  )
    fail(400, 'Invalid role or status.');
  const fields = employeeFields(req.body, false, user.toObject());
  if (user.status === 'pending' && role !== user.role)
    fail(409, 'Decide the registration before changing its role.');
  // Pending registrations must use the shared decision endpoint, including admin decisions.
  if (user.status === 'pending' && status !== 'pending')
    fail(409, 'Use the registration approval action first.');
  if (user.status !== 'pending' && status === 'pending')
    fail(400, 'An existing account cannot return to registration review.');
  // A rejected registration is final. Ordinary lifecycle editing must not bypass the shared decision.
  if (status === 'active' && user.employeeHistory?.some(item => item.action === 'registration-reject'))
    fail(409, 'A rejected registration cannot be activated through employee editing.');
  if (status === 'disabled' && user.leavingDate && fields.leavingDate === null)
    fail(400, 'Keep the recorded leaving date for an inactive employee.');
  validateEmployment({ ...user.toObject(), ...fields, status }, user.status);
  // Values supplied by the browser must be strings or null, not query objects.
  if (req.body.store !== undefined && store !== null) objectId(store, 'store');
  if (store && !(await Store.exists({ _id: store, active: true }))) fail(400, 'Store is invalid.');
  if (status === 'active' && !store) fail(400, 'Assign an active store before activation.');
  const shift = status === 'active' ? (await commonShift())._id : user.shift;
  const maxBreaks = 2;
  if (
    (
  status !== 'active' ||
  role !== user.role ||
  String(store ?? '') !== String(user.store ?? ''))
   &&
  (await Attendance.exists({ employee: user._id, active: true }))
  ) {
    fail(
      409,
      'Resolve the employee’s open attendance before changing role or disabling the account.',
    );
  }
  const clearTracking =
    status !== 'active' || role !== user.role ||
String(store ?? '') !== String(user.store ?? '') || String(shift ?? '') !== String(user.shift ?? '');
  const changed = Object.keys(fields).filter(key => fields[key] !== user[key]);
  for (const [key, value] of Object.entries({ role, status, store, shift, maxBreaks })) {
    if (String(value ?? '') !== String(user[key] ?? '')) changed.push(key);
  }
  // Never revive a pre-deactivation session on a later reactivation or role change.
  if (status !== user.status || role !== user.role || String(store ?? '') !== String(user.store ?? ''))
    user.credentialVersion = credentialVersion(user) + 1;
  Object.assign(user, {
    ...fields,
    role,
    status,
    store: store || null,
    shift: shift || null,
    maxBreaks,
  });
  if (changed.length) user.employeeHistory.push({ by: req.user._id, at: new Date(), action: 'admin-update', fields: changed });
  await user.save();
  if (clearTracking)
    await clearEmployeeLocation(user._id).catch(() =>
      console.error('Location cleanup after account change failed.'),
    );
  res.set('Cache-Control', 'no-store').json(publicUser(user, true));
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
    set.shift = (await commonShift())._id;
    set.maxBreaks = 2;
    validateEmployment({ ...pending.toObject(), status: 'active' }, pending.status);
  }
  const updated = await User.findOneAndUpdate(filter, {
    $set: set,
    $inc: { __v: 1 },
    $push: { employeeHistory: {
      by: req.user._id, at, action: 'registration-' + decision, fields: ['status']
    } },
  }, { returnDocument: 'after', runValidators: true });
  if (!updated) fail(409, 'Registration changed or was already decided. Refresh the list.');
  res.json(publicUser(updated));
};

/** Private personal fields are served only by this admin-only, non-cacheable route. */
export const getEmployeeDetails = async (req, res) => {
  const user = await User.findById(objectId(req.params.id, 'employee')).populate('store shift');
  if (!user) fail(404, 'Employee not found.');
  if (user.role === 'admin') fail(403, 'Admin accounts cannot be managed here.');
  res.set('Cache-Control', 'no-store').json(publicUser(user, true));
};

/** Admin can create an employee or manager directly; never accept a client-supplied hash. */
export const createEmployee = async (req, res) => {
  const fields = employeeFields(req.body, true);
  const employeeId = trim(req.body.employeeId, 40).toUpperCase();
  const role = req.body.role ?? 'employee';
  const minimum = process.env.NODE_ENV === 'production' ? 12 : 8;
  if (!employeeId || !validPassword(req.body.password, minimum))
    fail(400, 'Employee ID and valid initial password required.');
  if (!['employee', 'manager'].includes(role))
    fail(400, 'Only employee and manager accounts can be created here.');
  if (fields.leavingDate) fail(400, 'A new employee cannot have a leaving date.');
  validateEmployment({ ...fields, status: 'active' });
  const store = objectId(req.body.store, 'store');
  if (!(await Store.exists({ _id: store, active: true }))) fail(400, 'Choose an active store.');
  const shift = await commonShift();
  const user = await User.create({
    ...fields, employeeId, role, store, shift: shift._id,
    status: 'active', maxBreaks: 2, leavingDate: null,
    passwordHash: await bcrypt.hash(req.body.password, 12),
    employeeHistory: [{ by: req.user._id, at: new Date(), action: 'admin-create', fields: ['employeeId', 'role', 'store', 'status'] }],
  });
  res.status(201).set('Cache-Control', 'no-store').json(publicUser(user, true));
};
