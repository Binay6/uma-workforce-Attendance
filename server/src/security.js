/**
 * FILE GUIDE: Authentication and authorization boundary. JWT identifies the account, MongoDB supplies its
 * current status and role, and scope/assertManaged enforce assigned-store access. Never rely
 * on hidden UI buttons as authorization.
 */

import jwt from 'jsonwebtoken';
import { User } from './models.js';
import { HttpError, fail, wrap } from './utils/errors.js';

// Keep the original exports available to existing controllers and middleware.
export { HttpError, fail, wrap } from './utils/errors.js';

export function tokenFor(user) {
  // Identity and password version are placed in the token. Role and status are read from MongoDB
  // on every request so disabling an account invalidates subsequent API access.
  return jwt.sign({ sub: String(user._id), pv: user.passwordVersion ?? 0 }, process.env.JWT_SECRET, {
    expiresIn: '8h',
    algorithm: 'HS256',
  });
}

const authenticate = (allowPasswordChange = false) => wrap(async (req, res, next) => {
  // Reject a missing/malformed Authorization header before asking JWT to verify it.
  const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '');
  if (!match) fail(401, 'Please sign in again.');

  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    fail(401, 'Please sign in again.');
  }
  if (typeof payload !== 'object' || !/^[a-f0-9]{24}$/i.test(payload.sub ?? '')) {
    fail(401, 'Please sign in again.');
  }

  // Reload account status and role on every request; an old token cannot keep a disabled account active.
  const user = await User.findById(payload.sub);
  if (!user || user.status !== 'active') fail(403, 'Account is not active.');
  // Legacy tokens/accounts have version zero; a reset invalidates all older tokens.
  if ((payload.pv ?? 0) !== (user.passwordVersion ?? 0)) fail(401, 'Password changed. Please sign in again.');
  if (user.mustChangePassword && (!user.temporaryPasswordExpiresAt || user.temporaryPasswordExpiresAt <= new Date()))
    fail(403, 'Temporary password expired. Contact your manager or administrator.');
  if (user.mustChangePassword && !allowPasswordChange) fail(403, 'Change your temporary password first.');
  req.user = user;
  next();
});

// Only profile and own-password endpoints may use a temporary-password session.
export const auth = authenticate();
export const authAllowPasswordChange = authenticate(true);

export const roles =
  (...allowed) =>
  (req, res, next) =>
    allowed.includes(req.user?.role)
      ? next()
      : next(new HttpError(403, 'You do not have permission.'));

/** Explicit allowlist: never serialize a full User document with private fields. */
export function publicUser(u, privateFields = false) {
  return {
    _id: u._id,
    employeeId: u.employeeId,
    name: u.name,
    role: u.role,
    status: u.status,
    store: u.store,
    shift: u.shift,
    maxBreaks: u.maxBreaks,
    weekOffs: u.weekOffs, // Legacy API compatibility during migration.
    designation: u.designation,
    payrollType: u.payrollType,
    joiningDate: u.joiningDate,
    leavingDate: u.leavingDate,
    ...(privateFields === true ? { gender: u.gender, birthDate: u.birthDate, mobile: u.mobile } : {}),
  };
}

/** The employee's assigned store, not their actual check-in store, determines
 * which manager may see records or approve requests. */
export async function scope(req) {
  if (req.user.role === 'admin') return {};
  if (req.user.role === 'manager') {
    if (!req.user.store) return { employee: { $in: [] } };
    const assigned = await User.find({ store: req.user.store, role: 'employee' }).select('_id');
    return { employee: { $in: assigned.map((user) => user._id) } };
  }
  return { employee: req.user._id };
}

export async function assertManaged(req, employeeId) {
  if (req.user.role === 'admin') return;
  const filter = await scope(req);
  const permitted = filter.employee.$in ?? [filter.employee];
  if (!permitted.some((id) => String(id) === String(employeeId))) {
    fail(403, 'Employee is outside your assigned store.');
  }
}
