/**
 * FILE GUIDE: Attendance persistence and invariants. One business-date record and at most one active
 * record per employee are enforced by indexes. Evidence is embedded and expires separately;
 * historical store/shift snapshots survive configuration changes.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const ObjectId = mongoose.Schema.Types.ObjectId;
const storeSnapshot = {
  code: String,
  name: String,
  lat: Number,
  lng: Number,
};

const attendanceSchema = new mongoose.Schema(
  {
    employee: { type: ObjectId, ref: 'User', required: true },
    // Business date is the IST date of check-in; it does not change at midnight.
    day: { type: String, required: true },
    checkIn: { type: Date, required: true },
    checkOut: Date,
    inStore: { type: ObjectId, ref: 'Store', required: true },
    outStore: { type: ObjectId, ref: 'Store' },
    inDistance: Number,
    outDistance: Number,
    inAccuracy: Number,
    outAccuracy: Number,
    breaks: [{ start: Date, end: Date, autoClosed: Boolean, endStore: { type: ObjectId, ref: 'Store' }, endDistance: Number, endAccuracy: Number }],
    checkoutType: { type: String, enum: ['manual', 'automatic'] },
    needsReview: { type: Boolean, default: false },
    lateArrival: Boolean,
    // Snapshot the allowance so changing a shift cannot change an open session.
    maxBreaks: { type: Number, required: true },
    active: { type: Boolean, default: true },
    classification: {
      type: String,
      enum: ['present', 'late', 'half-day', 'leave', 'absent'], // absent is read-compatible legacy data
      default: 'present',
    },
    managerNote: String,
    source: { type: String, enum: ['gps', 'manual'], default: 'gps' },
    manualBy: { type: ObjectId, ref: 'User' },
    // Additive evidence snapshots; older v1 records are still readable.
    inStoreSnapshot: storeSnapshot,
    outStoreSnapshot: storeSnapshot,
    shiftSnapshot: {
      shiftId: { type: ObjectId, ref: 'Shift' },
      name: String,
      start: String,
      end: String,
    },
    originalCheckIn: Date,
    originalCheckOut: Date,
    manualRequest: { type: ObjectId, ref: 'Request' },
    corrections: [
      {
        by: { type: ObjectId, ref: 'User' },
        at: Date,
        note: String,
        request: { type: ObjectId, ref: 'Request' },
        previousIn: Date,
        previousOut: Date,
        previousClassification: String,
      },
    ],
    classificationHistory: [
      {
        by: { type: ObjectId, ref: 'User' },
        at: Date,
        note: String,
        previous: String,
        next: String,
      },
    ],
    // Expire image bytes, not attendance documents. No attendance TTL index.
    selfie: { type: Buffer, select: false },
    selfieExpiresAt: Date,
  },
  schemaOptions,
);

// Two competing requests can both pass a read-before-create check. The unique
// indexes below remain authoritative even when multiple API instances are used.
attendanceSchema.index({ employee: 1, day: 1 }, { unique: true });
attendanceSchema.index(
  { employee: 1, active: 1 },
  {
    unique: true,
    partialFilterExpression: { active: true },
  },
);
attendanceSchema.index({ day: 1 });
attendanceSchema.index({ selfieExpiresAt: 1 });

export const Attendance = mongoose.model('Attendance', attendanceSchema);
