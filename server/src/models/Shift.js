/**
 * FILE GUIDE: Shift configuration schema. Start/end values represent IST clock times, and attendance
 * stores an immutable snapshot for past sessions.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const shiftSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    // These values represent local IST clock times, not absolute UTC timestamps.
    start: { type: String, required: true },
    end: { type: String, required: true },
    maxBreaks: { type: Number, default: 2, min: 0, max: 20 },
  },
  schemaOptions,
);

export const Shift = mongoose.model('Shift', shiftSchema);
