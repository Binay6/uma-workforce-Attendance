/** Credential operations are separate from employee master-data edits.
 * All authorization and password validation happen on the server.
 */
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { fail } from '../security.js';
import { objectId, validPassword } from '../utils/input.js';

function checkNewPassword(password) {
  if (!validPassword(password, 12))
    fail(400, 'Use at least 12 characters and at most 72 UTF-8 bytes.');
}

async function verifyActor(req, currentPassword) {
  if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 72)
    fail(400, 'Enter your current password.');
  const actor = await User.findById(req.user._id).select('+passwordHash');
  if (!actor || actor.status !== 'active' || (actor.passwordVersion ?? 0) !== (req.user.passwordVersion ?? 0))
    fail(401, 'Please sign in again.');
  if (!(await bcrypt.compare(currentPassword, actor.passwordHash)))
    fail(400, 'Your current password is incorrect.');
  return actor;
}

async function replacePassword(user, password, actorId, temporary) {
  checkNewPassword(password);
  if (await bcrypt.compare(password, user.passwordHash))
    fail(400, 'Choose a password different from the current password.');
  const passwordHash = await bcrypt.hash(password, 12);
  // Compare the previously read account/version and hash, so concurrent resets,
  // role/store edits or deactivation cannot silently overwrite each other.
  const updated = await User.updateOne({
    _id: user._id, __v: user.__v, passwordHash: user.passwordHash,
    status: 'active', role: user.role, store: user.store ?? null,
  }, {
    $set: { passwordHash, mustChangePassword: temporary,
      temporaryPasswordExpiresAt: temporary ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null },
    // Also clear the last tracking sample and invalidate in-flight location writes.
    // Attendance itself is never modified.
    $unset: { location: 1 },
    $inc: { passwordVersion: 1, locationRevision: 1, __v: 1 },
    $push: { employeeHistory: { by: actorId, at: new Date(),
      action: temporary ? 'password-reset' : 'password-change', fields: ['password'] } },
  }, { runValidators: true });
  if (!updated.modifiedCount) fail(409, 'Account changed. Refresh and try again.');
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  checkNewPassword(newPassword);
  const actor = await verifyActor(req, currentPassword);
  await replacePassword(actor, newPassword, actor._id, false);
  res.json({ message: 'Password changed. Sign in with your new password.' });
}

export async function resetPassword(req, res) {
  const { currentPassword, temporaryPassword } = req.body;
  checkNewPassword(temporaryPassword);
  // Re-authenticate the manager/admin; a stolen open session alone cannot reset someone.
  const actor = await verifyActor(req, currentPassword);
  const id = objectId(req.params.id, 'employee');
  if (String(actor._id) === id) fail(400, 'Use Change password for your own account.');
  const filter = { _id: id, status: 'active', role: { $in: ['employee', 'manager'] } };
  if (actor.role === 'manager') {
    if (!actor.store) fail(403, 'No assigned store.');
    filter.role = 'employee';
    filter.store = actor.store;
  } else if (actor.role !== 'admin') {
    fail(403, 'You do not have permission.');
  }
  const target = await User.findOne(filter).select('+passwordHash');
  if (!target) fail(403, 'This active account is not available for password reset.');
  await replacePassword(target, temporaryPassword, actor._id, true);
  res.json({ message: 'Password reset. Share the temporary password privately with the verified employee.' });
}
