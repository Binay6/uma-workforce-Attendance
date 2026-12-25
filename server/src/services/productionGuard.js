/**
 * FILE GUIDE: Deployment guardrails. Reject unsafe demo credentials in production; do not bypass this to
 * make a production startup succeed.
 */

import bcrypt from 'bcryptjs';
import { User } from '../models.js';

/** A copied demo database can otherwise keep its well-known passwords even
 * after DEMO_SEED is disabled. Refuse production startup until they are rotated. */
export async function rejectDemoCredentials() {
  if (process.env.NODE_ENV !== 'production') return;
  const users = await User.find({
    employeeId: { $in: ['ADMIN001', 'MGR001', 'EMP001', 'EMP002', 'MGR002', 'HIST001'] },
  }).select('+passwordHash');
  for (const user of users) {
    if (await bcrypt.compare('UmaDemo@123', user.passwordHash)) {
      throw Error(
        'Remove or securely rotate all seeded demo credentials before production startup.',
      );
    }
  }
}
