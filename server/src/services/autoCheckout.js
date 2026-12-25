/** Idempotent server-side closure. Never claim a verified GPS return. */
import { Attendance } from '../models.js';
import { dailyCutoff, dayKey } from '../rules.js';
import { clearEmployeeLocation } from './locationService.js';

export async function closeOverdueAttendance(now = new Date(), employee) {
  const day = dayKey(now);
  const due = now >= dailyCutoff(day) ? { $lte: day } : { $lt: day };
  let closed = 0;
  const query = Attendance.find({ active: true, day: due, ...(employee ? { employee } : {}) });
  for await (const record of query.cursor()) {
    const cutoff = dailyCutoff(record.day);
    if (cutoff <= record.checkIn || record.breaks.some(b => b.start > cutoff || (b.end && b.end > cutoff))) {
      // Invalid legacy overnight records need human review, not invented times.
      await Attendance.updateOne({ _id: record._id, active: true }, { $set: { needsReview: true } });
      continue;
    }
    for (const b of record.breaks) {
      if (!b.end) { b.end = cutoff; b.autoClosed = true; }
    }
    record.checkOut = cutoff;
    record.originalCheckOut ??= cutoff;
    record.checkoutType = 'automatic';
    record.needsReview = true;
    record.active = false;
    try { await record.save(); }
    catch (error) {
      if (['VersionError','DocumentNotFoundError'].includes(error.name)) continue;
      throw error;
    }
    closed++;
    await clearEmployeeLocation(record.employee, record._id).catch(() =>
      console.error('Automatic checkout location cleanup failed.'));
  }
  return closed;
}
