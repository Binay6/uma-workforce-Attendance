/** Trusted database operator only. Use a private environment, never pass passwords as CLI arguments.
 * No account is created or reactivated. Remove the secret environment variables immediately afterward.
 */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { validateConfig } from '../config.js';
import { validPassword, trim } from '../utils/input.js';
import { credentialVersion } from '../services/passwordRules.js';
validateConfig();
const employeeId = trim(process.env.RECOVER_ADMIN_ID,40).toUpperCase();
const password = process.env.RECOVER_ADMIN_PASSWORD;
if (process.env.CONFIRM_ADMIN_RECOVERY !== 'YES' || !employeeId || !validPassword(password,12))
  throw Error('Set RECOVER_ADMIN_ID, RECOVER_ADMIN_PASSWORD and CONFIRM_ADMIN_RECOVERY=YES in a private environment.');
try {
  await mongoose.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:10000});
  const user = await User.findOne({ employeeId, role:'admin', status:'active' }).select('+passwordHash');
  if (!user) throw Error('No matching active administrator.');
  user.passwordHash = await bcrypt.hash(password,12);
  user.credentialVersion = credentialVersion(user)+1;
  user.mustChangePassword = false;
  user.temporaryPasswordExpiresAt = undefined;
  user.employeeHistory.push({ by:user._id, at:new Date(), action:'operator-admin-recovery', fields:['passwordHash'] });
  await user.save();
  console.log('Administrator password changed. Existing sessions are revoked. Clear recovery environment variables.');
} finally { await mongoose.disconnect(); }
