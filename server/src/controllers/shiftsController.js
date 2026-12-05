/**
 * FILE GUIDE: Shift listing and admin configuration. Delegate time and break validation to shiftService
 * so the policy remains centralized.
 */

import { Shift } from '../models.js';
import { fail } from '../security.js';
import { shiftFields } from '../services/shiftService.js';

/** Return configured shifts. */
export const listShifts = async (req, res) => res.json(await Shift.find().sort('name'));

/** Validate and create a new shift. */
export const createShift = async (req, res) =>
  res.status(201).json(await Shift.create(shiftFields(req.body)));

/** Update shift configuration without rewriting existing attendance snapshots. */
export const updateShift = async (req, res) => {
  const s = await Shift.findById(req.params.id);
  if (!s) fail(404, 'Shift not found.');
  Object.assign(s, shiftFields(req.body));
  res.json(await s.save());
};
