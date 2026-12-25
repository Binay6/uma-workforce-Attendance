/**
 * FILE GUIDE: Store listing and admin configuration. Validate coordinates, store codes and enabled
 * status; geofenceService consumes the active stores when validating attendance.
 */

import { Store } from '../models.js';
import { coordinates } from '../rules.js';
import { fail } from '../security.js';
import { trim } from '../utils/input.js';

/** Admins see all stores; other users see only authorized active stores. */
export const listStores = async (req, res) =>
  res.json(await Store.find(req.user.role === 'admin' ? {} : { active: true }).sort('code'));

/** Create an authorized store with validated coordinates and unique code. */
export const createStore = async (req, res) => {
  const { lat, lng } = req.body;

  if (!coordinates(lat, lng) || !trim(req.body.name) || !trim(req.body.code))
    fail(400, 'Valid name, code and coordinates required.');

  res
    .status(201)
    .json(
      await Store.create({
        name: trim(req.body.name),
        code: trim(req.body.code, 30).toUpperCase(),
        lat,
        lng,
      }),
    );
};

/** Update store coordinates or deactivate it without deleting attendance history. */
export const updateStore = async (req, res) => {
  const s = await Store.findById(req.params.id);

  if (!s) fail(404, 'Store not found.');

  const { lat = s.lat, lng = s.lng } = req.body;

  if (!coordinates(lat, lng)) fail(400, 'Invalid coordinates.');

  s.lat = lat;

  s.lng = lng;

  if (req.body.name !== undefined) {
    s.name = trim(req.body.name);

    if (!s.name) fail(400, 'Name required.');
  }

  if (req.body.active !== undefined) {
    if (typeof req.body.active !== 'boolean') fail(400, 'Active must be a boolean.');

    s.active = req.body.active;
  }

  res.json(await s.save());
};
