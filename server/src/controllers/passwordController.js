/** The current hash is replaced on reset; the original password cannot be recovered.
 * All changes use optimistic concurrency, so a competing reset/change cannot overwrite
 * a successful newer credential update. No passwords are written to the audit trail.
 */
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { fail } from '../utils/errors.js';
import { objectId, validPassword } from '../utils/input.js';
import { credentialVersion, canResetPassword, recoveryExpired, temporaryPassword, TEMPORARY_PASSWORD_MS } from '../services/passwordRules.js';

export async function changePassword(req, res) {
  const { oldPassword, newPassword, confirmPassword } = req.body;
  const minimum = process.env.NODE_ENV === 'production' ? 12 : 8;
  if (!validPassword(oldPassword, 1) || !validPassword(newPassword, minimum) ||
      newPassword !== confirmPassword || newPassword === oldPassword)
    fail(400, 'Enter your current password and a different new password, and confirm it.');
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user || user.status !== 'active' ||
      credentialVersion(user) !== credentialVersion(req.user) || recoveryExpired(user))
    fail(401, 'Session expired. Sign in again or request a new temporary password.');
  if (!(await bcrypt.compare(oldPassword, user.passwordHash)))
    fail(400, 'Current password is incorrect.');
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.credentialVersion = credentialVersion(user) + 1;
  user.mustChangePassword = false;
  user.temporaryPasswordExpiresAt = undefined;
  user.employeeHistory.push({ by: user._id, at: new Date(), action: 'password-change', fields: ['passwordHash'] });
  await user.save();
  res.json({ message: 'Password changed. Sign in with your new password.' });
}

export async function resetPassword(req, res) {
  const user = await User.findById(objectId(req.params.id, 'employee')).select('+passwordHash');
  if (!canResetPassword(req.user, user))
    fail(403, 'You cannot reset this account.');
  // Require the selected user to remain in the same role/store/status until save;
  // optimistic concurrency detects competing edits from the employee directory.
  const password = temporaryPassword();
  const hash = await bcrypt.hash(password, 12);
  const now = new Date();
  user.passwordHash = hash;
  user.credentialVersion = credentialVersion(user) + 1;
  user.mustChangePassword = true;
  user.temporaryPasswordExpiresAt = new Date(+now + TEMPORARY_PASSWORD_MS);
  user.employeeHistory.push({ by: req.user._id, at: now, action: 'password-reset', fields: ['passwordHash'] });
  await user.save();
  res.set('Cache-Control', 'no-store').json({
    temporaryPassword: password, expiresAt: user.temporaryPasswordExpiresAt,
  });
}
