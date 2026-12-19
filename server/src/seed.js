/**
 * FILE GUIDE: Local demonstration data initializer. It is explicitly disabled in production; upserts
 * preserve existing data. The demo coordinates and credentials must never be treated as
 * client production settings.
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Attendance, Holiday, Request, Store, Shift, User } from './models.js';
import { seedDemoHistory } from './services/demoHistory.js';
import { dayKey } from './rules.js';
if (process.env.DEMO_SEED !== 'true' || process.env.NODE_ENV === 'production')
  throw Error('Demo seed disabled.');
await mongoose.connect(process.env.MONGO_URI);
try {
  await Promise.all(
    [Store, Shift, User, Attendance, Holiday, Request].map((model) => model.init()),
  );
  const shift = await Shift.findOneAndUpdate(
    { commonKey: 'workforce' },
    // This closing time is a demo fixture only; production admin sets its own normal closing time.
    { $setOnInsert: { name: 'Common shift', commonKey: 'workforce', start: '10:00', end: '19:00', maxBreaks: 2 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  // These demo city coordinates are placeholders, not the actual ten Uma store locations.
  const coords = [
    [22.5726, 88.3639],
    [22.585, 88.42],
    [28.6139, 77.209],
    [19.076, 72.8777],
    [13.0827, 80.2707],
    [12.9716, 77.5946],
    [17.385, 78.4867],
    [23.0225, 72.5714],
    [26.9124, 75.7873],
    [18.5204, 73.8567],
  ];
  const stores = [];
  // Insert only missing demo stores; do not overwrite existing store settings on a repeated seed.
  for (let i = 0; i < 10; i++) {
    const code = `S${String(i + 1).padStart(2, '0')}`;
    stores.push(
      await Store.findOneAndUpdate(
        { code },
        {
          $setOnInsert: {
            code,
            name: `Demo Store ${i + 1}`,
            lat: coords[i][0],
            lng: coords[i][1],
            active: true,
          },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      ),
    );
  }
  for (const [employeeId, name, role, store] of [
    ['ADMIN001', 'Demo Admin', 'admin', null],
    ['MGR001', 'Demo Manager', 'manager', stores[0]._id],
    ['EMP001', 'Demo Employee', 'employee', stores[0]._id],
    ['EMP002', 'Second Employee', 'employee', stores[1]._id],
  ]) {
    await User.updateOne(
      { employeeId },
      {
        $setOnInsert: {
          employeeId,
          name,
          role,
          store,
          shift: shift._id,
          status: 'active',
          maxBreaks: 2,
          payrollType: 'payroll',
          joiningDate: dayKey(),
          passwordHash: await bcrypt.hash('UmaDemo@123', 12),
        },
      },
      { upsert: true },
    );
  }
  await seedDemoHistory(stores[0], await bcrypt.hash('UmaDemo@123', 12));
  console.log(
    'Seed complete. ADMIN001 / MGR001 / EMP001 / EMP002 / HIST001 — UmaDemo@123. Demo store coordinates are placeholders.',
  );
} finally {
  await mongoose.disconnect();
}
