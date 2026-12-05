/**
 * FILE GUIDE: Shared tracking persistence and clearing helpers. Revision and attendance checks protect
 * against a late request restoring location after tracking is stopped.
 */

import { User } from '../models.js';

/** Clear the latest sample and invalidate already-authenticated location writes.
 * The optional attendance filter avoids clearing a different/new session's data.
 * Old v1 samples lack attendanceId and are also eligible for removal. */
export async function clearEmployeeLocation(userId, attendanceId) {
  const filter = { _id: userId };
  if (attendanceId) {
    filter.$or = [
      { 'location.attendanceId': attendanceId },
      { 'location.attendanceId': { $exists: false } },
    ];
  }
  await User.updateOne(filter, { $unset: { location: 1 }, $inc: { locationRevision: 1 } });
}

/** Match old documents without a revision as zero. This is an additive migration
 * rather than rewriting the users collection during deployment. */
export function revisionCondition(revision) {
  return revision === 0
    ? { $or: [{ locationRevision: 0 }, { locationRevision: { $exists: false } }] }
    : { locationRevision: revision };
}
