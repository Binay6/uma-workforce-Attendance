/**
 * FILE GUIDE: Retention cleanup for selfie evidence. Expire the image fields rather than deleting the
 * attendance history; keep scheduling in index.js.
 */

import { Attendance, User } from '../models.js';
import { LOCATION_FRESH_MS } from '../rules.js';

/** Remove expired selfie bytes and stale location data, not attendance records. Run periodically and at startup. */
export async function cleanup() {
  await Attendance.updateMany(
    { selfieExpiresAt: { $lte: new Date() }, selfie: { $exists: true } },
    { $unset: { selfie: 1 } },
  );
  await User.updateMany(
    { 'location.at': { $lt: new Date(Date.now() - LOCATION_FRESH_MS) } },
    { $unset: { location: 1 } },
  );
}
