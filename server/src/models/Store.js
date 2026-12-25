/**
 * FILE GUIDE: Authorized store schema. Coordinates are the geofence center, active controls eligibility,
 * and unique codes identify stores consistently.
 */

import mongoose from 'mongoose';
import { schemaOptions } from './schemaOptions.js';

const storeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    lat: { type: Number, required: true, min: -90, max: 90 },
    lng: { type: Number, required: true, min: -180, max: 180 },
    // Deactivation blocks new attendance, without deleting historical references.
    active: { type: Boolean, default: true },
  },
  schemaOptions,
);

export const Store = mongoose.model('Store', storeSchema);
