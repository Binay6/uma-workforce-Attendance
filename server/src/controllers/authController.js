/**
 * FILE GUIDE: Registration, login and session profile endpoints. Password hashes are never returned.
 * Self-registration cannot select privileged roles or bypass admin approval.
 */

import bcrypt from 'bcryptjs';
import { User, Store } from '../models.js';
import { fail, publicUser, tokenFor } from '../security.js';
import { employeeFields } from '../services/employeeFields.js';
import { objectId, trim, validPassword } from '../utils/input.js';
import { canMonitorLocations } from '../config.js';
import { commonShift } from '../services/shiftService.js';

/** Register only a pending employee. Do not mass-assign role/status from input. */
export const register = async (req, res) => {
  const employeeId = trim(req.body.employeeId, 40).toUpperCase();
  const name = trim(req.body.name);
  const password = req.body.password;
  const minimum = process.env.NODE_ENV === 'production' ? 12 : 8;
  if (!employeeId || !name || !validPassword(password, minimum)) {
    fail(
      400,
      `Name, ID and a password of at least ${minimum} characters and at most 72 UTF-8 bytes are required.`,
    );
  }
  const fields = employeeFields(req.body, true);
  const store = objectId(req.body.store, 'store');
  if (!(await Store.exists({ _id: store, active: true }))) fail(400, 'Choose an active store.');
  await User.create({ ...fields, employeeId, name, store, leavingDate: null, passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json({ message: 'Registration submitted. Your assigned manager or admin can approve it.' });
};

/** Authenticate credentials before reporting account status. */
export const login = async (req, res) => {
  const employeeId = trim(req.body.employeeId, 40).toUpperCase();
  const password = req.body.password;
  if (
    !employeeId ||
    typeof password !== 'string' ||
    !password ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    fail(401, 'Invalid employee ID or password.');
  }
  const user = await User.findOne({ employeeId }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    fail(401, 'Invalid employee ID or password.');
  if (user.status !== 'active') fail(403, 'Account awaits approval or is disabled.');
  if (user.mustChangePassword && (!user.temporaryPasswordExpiresAt || user.temporaryPasswordExpiresAt <= new Date()))
    fail(403, 'Temporary password expired. Contact your manager or administrator.');
  res.set('Cache-Control', 'no-store').json({ token: tokenFor(user), user: user.mustChangePassword ? { mustChangePassword: true } : publicUser(user) });
};

/** Capabilities are a UI hint; the corresponding API enforces them separately. */
export const getCurrentUser = async (req, res) => {
  if (req.user.mustChangePassword) return res.json({ mustChangePassword: true });
  const user = await req.user.populate('store');
  const shift = await commonShift(false);
  res.set('Cache-Control', 'no-store').json({
    ...publicUser(user, true),
    mustChangePassword: Boolean(user.mustChangePassword),
    shift,
    maxBreaks: 2,
    weekOffs: [],
    capabilities: { monitorLocations: canMonitorLocations(user.role) },
  });
};
