/**
 * FILE GUIDE: Account, role, assigned store/shift and location state. Private password hash is excluded
 * from normal reads. Location revision invalidates late writes after stopping tracking.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const ObjectId = mongoose.Schema.Types.ObjectId;
const userSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    // Never include the password hash in ordinary queries or user API responses.
    passwordHash: { type: String, required: true, select: false },
    // Increment on every credential change to revoke previously issued JWTs.
    passwordVersion: { type: Number, default: 0 },
    mustChangePassword: { type: Boolean, default: false },
    temporaryPasswordExpiresAt: Date,
    role: { type: String, enum: ['admin', 'manager', 'employee'], default: 'employee' },
    status: { type: String, enum: ['pending', 'active', 'disabled'], default: 'pending' },
    store: { type: ObjectId, ref: 'Store' },
    shift: { type: ObjectId, ref: 'Shift' },
    // null inherits the shift default; zero is a valid employee-specific override.
    maxBreaks: { type: Number, min: 0, max: 20, default: null },
    // Kept for legacy compatibility until all schedule consumers are migrated.
    weekOffs: { type: [Number], default: [0] },
    gender: String,
    birthDate: String,
    mobile: String,
    designation: String,
    payrollType: { type: String, enum: ['payroll', 'non-payroll'] },
    joiningDate: String,
    leavingDate: String,
    registrationReviewedBy: { type: ObjectId, ref: 'User' },
    registrationReviewedAt: Date,
    employeeHistory: [{ by: { type: ObjectId, ref: 'User' }, at: Date, action: String, fields: [String] }],
    // Only the latest location is retained. The attendance link prevents an old
    // position from being exposed again when a new attendance session is opened.
    location: {
      lat: Number,
      lng: Number,
      accuracy: Number,
      at: Date,
      attendanceId: { type: ObjectId, ref: 'Attendance' },
    },
    // Stop/checkout increments this counter to invalidate in-flight location writes.
    // Older documents without this field are treated as revision zero.
    locationRevision: { type: Number, default: 0 },
  },
  schemaOptions,
);

userSchema.index({ store: 1, role: 1, status: 1 });
userSchema.index({ 'location.at': 1 });

export const User = mongoose.model('User', userSchema);
