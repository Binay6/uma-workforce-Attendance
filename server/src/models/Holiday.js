/**
 * FILE GUIDE: Company-wide holiday date schema. A unique date prevents duplicate entries. This new
 * collection is separate from existing attendance and request documents.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

/** Company-wide holiday dates are additive; existing attendance and request schemas are unchanged. */
const holidaySchema = new mongoose.Schema(
  {
    day: { type: String, required: true, unique: true },
    name: { type: String, required: true, maxlength: 200 },
  },
  schemaOptions,
);

export const Holiday = mongoose.model('Holiday', holidaySchema);
