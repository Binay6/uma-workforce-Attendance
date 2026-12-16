/** FILE GUIDE: Development-only demo history writer. A dedicated employee keeps EMP001 free for live
 * GPS and camera demonstrations. Every insert is conditional, so rerunning does not replace records. */
import { Attendance, Holiday, Request, Shift, User } from '../models.js';
import { storeSnapshot, shiftSnapshot } from './attendanceService.js';
import { demoHistoryPlan } from './demoHistoryRules.js';

export async function seedDemoHistory(store, passwordHash) {
  if (process.env.DEMO_SEED !== 'true' || process.env.NODE_ENV === 'production') {
    throw Error('Demo history disabled.');
  }
  const { first, days } = demoHistoryPlan();
  const shift = await Shift.findOneAndUpdate(
    { commonKey: 'workforce' },
    { $setOnInsert: { name: 'Common shift', commonKey: 'workforce', start: '10:00', end: '19:00', maxBreaks: 2 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  // Backdate creation for this synthetic employee only, so older leave/week-offs are visible.
  const employee = await User.findOneAndUpdate(
    { employeeId: 'HIST001' },
    {
      $setOnInsert: {
        employeeId: 'HIST001',
        name: 'Demo History Employee',
        role: 'employee',
        status: 'active',
        store: store._id,
        shift: shift._id,
        weekOffs: [],
        maxBreaks: 2,
        joiningDate: first,
        payrollType: 'payroll',
        passwordHash,
        createdAt: new Date(`${first}T00:00:00+05:30`),
        updatedAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true, timestamps: false },
  );
  if (
    employee.name !== 'Demo History Employee' ||
    employee.role !== 'employee' ||
    String(employee.store) !== String(store._id)
  ) {
    throw Error(
      'HIST001 already belongs to a different account. Use a separate local demo database.',
    );
  }
  // Only this verified synthetic account is eligible for automatic demo-only backfill.
  await User.updateOne({ _id: employee._id, joiningDate: { $exists: false } }, { $set: { joiningDate: first } });
  await User.updateOne({ _id: employee._id, payrollType: { $exists: false } }, { $set: { payrollType: 'payroll' } });
  const manager = await User.findOne({ employeeId: 'MGR001', role: 'manager', store: store._id });
  if (!manager) throw Error('Demo history requires the seeded store manager.');
  // Never manufacture a check-in for an absent employee: the calendar derives "No check-in".
  for (const { day, status, holiday } of days) {
    if (status === 'holiday') {
      await Holiday.updateOne(
        { day },
        { $setOnInsert: { day, name: `Demo holiday: ${holiday}` } },
        { upsert: true },
      );
      continue;
    }
    if (status === 'week-off' || status === 'missing') continue;
    // Preserve existing records and requests, including manager edits and different leave spans.
    const existing = await Attendance.exists({ employee: employee._id, day });
    const request = await Request.exists({
      employee: employee._id,
      from: { $lte: day },
      to: { $gte: day },
    });
    if (existing || request || (await Holiday.exists({ day }))) continue;
    if (status === 'leave') {
      await Request.updateOne(
        { employee: employee._id, kind: 'leave', from: day, to: day },
        {
          $setOnInsert: {
            employee: employee._id,
            kind: 'leave',
            from: day,
            to: day,
            reason: 'Synthetic demo leave',
            status: 'approved',
            reviewedBy: manager._id,
            reviewedAt: new Date(`${day}T08:00:00+05:30`),
            reviewNote: 'Demo only',
          },
        },
        { upsert: true },
      );
      continue;
    }
    // Historical sample records are manual and closed: no fake GPS distances or image bytes.
    const instant = (clock) => new Date(`${day}T${clock}:00+05:30`);
    await Attendance.updateOne(
      { employee: employee._id, day },
      {
        $setOnInsert: {
          employee: employee._id,
          day,
          checkIn: instant(status === 'late' ? '10:30' : '10:00'),
          checkOut: instant(status === 'half-day' ? '13:30' : '19:00'),
          breaks: status === 'half-day' ? [] : [{ start: instant('13:00'), end: instant('13:30') }],
          inStore: store._id,
          outStore: store._id,
          inStoreSnapshot: storeSnapshot(store),
          outStoreSnapshot: storeSnapshot(store),
          shiftSnapshot: shiftSnapshot(shift),
          maxBreaks: 2,
          classification: status,
          lateArrival: status === 'late',
          active: false,
          source: 'manual',
          manualBy: manager._id,
          managerNote: 'Synthetic demonstration only; no GPS or selfie evidence.',
        },
      },
      { upsert: true, runValidators: true },
    );
  }
  console.log(
    'HIST001: sample attendance for the current and previous two months (past dates only).',
  );
}
