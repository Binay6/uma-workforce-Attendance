/** Admin manages the single workforce shift; keep existing API paths. */
import { Shift, User } from '../models.js';
import { fail } from '../security.js';
import { shiftFields, commonShift } from '../services/shiftService.js';

export const listShifts = async (req, res) => {
  const shift = await commonShift(false);
  res.json(shift ? [shift] : []);
};

async function saveCommonShift(body) {
  const values = shiftFields(body);
  // Unique sparse marker prevents duplicate canonical shifts during concurrent saves.
  const shift = await Shift.findOneAndUpdate({ commonKey: 'workforce' },
    { $set: values, $setOnInsert: { commonKey: 'workforce' } },
    { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true });
  // Existing employee references remain useful to older clients. Do not touch former employees.
  // The attendance and tracking APIs also read the canonical record directly.
  await User.updateMany({ role: { $in: ['employee', 'manager'] }, status: { $in: ['active', 'pending'] } },
    { $set: { shift: shift._id, maxBreaks: 2 }, $inc: { __v: 1 } });
  return shift;
}

export const createShift = async (req, res) => res.status(201).json(await saveCommonShift(req.body));
export const updateShift = async (req, res) => {
  const shift = await commonShift();
  if (String(shift._id) !== req.params.id) fail(404, 'Common shift not found.');
  res.json(await saveCommonShift(req.body));
};
