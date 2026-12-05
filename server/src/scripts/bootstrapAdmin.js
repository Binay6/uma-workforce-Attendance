/**
 * FILE GUIDE: Controlled initial admin setup for deployment. Run intentionally with environment-provided
 * credentials; do not enable demo seeding in production.
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { trim, validPassword } from '../utils/input.js';
import { validateConfig } from '../config.js';

// Run only by a trusted operator with direct database access. This script
// intentionally never overwrites an existing account or logs the password.
validateConfig();
const employeeId = trim(process.env.BOOTSTRAP_ADMIN_ID, 40).toUpperCase();
const name = trim(process.env.BOOTSTRAP_ADMIN_NAME);
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (!employeeId || !name || !validPassword(password, 12) || password === 'UmaDemo@123') {
  throw Error(
    'Set BOOTSTRAP_ADMIN_ID, BOOTSTRAP_ADMIN_NAME and a new password of at least 12 characters / at most 72 UTF-8 bytes.',
  );
}
try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await User.init();
  if (await User.exists({ employeeId }))
    throw Error('Employee ID already exists. No account was changed.');
  await User.create({
    employeeId,
    name,
    role: 'admin',
    status: 'active',
    passwordHash: await bcrypt.hash(password, 12),
  });
  console.log('Administrator created. Remove the bootstrap password from your environment.');
} finally {
  await mongoose.disconnect();
}
