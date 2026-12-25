/** Recovery uses short-lived credentials and a versioned session boundary. */
import { randomBytes } from 'node:crypto';
export const TEMPORARY_PASSWORD_MS = 24 * 60 * 60 * 1000;
export const temporaryPassword = () => randomBytes(24).toString('base64url');
export const credentialVersion = user => user.credentialVersion ?? 0;
export const recoveryPending = user => user.mustChangePassword === true;
export function recoveryExpired(user, now = Date.now()) {
  return recoveryPending(user) && (!user.temporaryPasswordExpiresAt ||
    !(new Date(user.temporaryPasswordExpiresAt).getTime() > now));
}
export function canResetPassword(actor, target) {
  if (!actor || !target || actor.status !== 'active' || target.status !== 'active' ||
      String(actor._id) === String(target._id)) return false;
  if (actor.role === 'admin') return ['employee','manager'].includes(target.role);
  return actor.role === 'manager' && target.role === 'employee' && !!actor.store &&
    !!target.store && String(actor.store) === String(target.store);
}
