/**
 * FILE GUIDE: Leave, week-off and correction request schema. Status and reviewer metadata preserve the
 * decision; attendance corrections link back to their approved request.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const ObjectId = mongoose.Schema.Types.ObjectId;
const requestSchema = new mongoose.Schema(
  {
    employee: { type: ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['leave', 'correction', 'week-off', 'half-day'], required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewNote: String,
    reviewedAt: Date,
  },
  schemaOptions,
);

requestSchema.index({ employee: 1, status: 1 });
requestSchema.index({ employee: 1, kind: 1, from: 1, status: 1 });

export const Request = mongoose.model('Request', requestSchema);
