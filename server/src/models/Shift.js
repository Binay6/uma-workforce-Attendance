/**
 * FILE GUIDE: Shift configuration schema. Start/end values represent IST clock times, and attendance
 * stores an immutable snapshot for past sessions.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const shiftSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    // Only the canonical v1.3 shift has this marker; legacy records remain untouched.
    commonKey: { type: String, enum: ['workforce'] },
    // These values represent local IST clock times, not absolute UTC timestamps.
    start: { type: String, required: true },
    end: { type: String, required: true },
    maxBreaks: { type: Number, default: 2, min: 0, max: 20 },
  },
  schemaOptions,
);

shiftSchema.index({ commonKey: 1 }, { unique: true, sparse: true });

export const Shift = mongoose.model('Shift', shiftSchema);
