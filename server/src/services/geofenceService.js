/**
 * FILE GUIDE: Backend geofence validation. Check client coordinates and accuracy, fetch active stores,
 * and use the centralized distance rule. Do not trust a distance calculated only by the
 * browser.
 */

import { Store } from '../models.js';
import { coordinates, findStore } from '../rules.js';
import { fail } from '../utils/errors.js';

/** Trust only finite coordinates and a GPS accuracy within the allowed limit; match the nearest active store within 100 metres. */
export async function geo(body) {
  const { lat, lng, accuracy } = body;
  if (
    !coordinates(lat, lng) ||
    typeof accuracy !== 'number' ||
    !Number.isFinite(accuracy) ||
    accuracy < 0 ||
    accuracy > 160
  )
    fail(400, 'Get a fresh GPS fix with accuracy within 100 m.');
  const nearest = findStore(await Store.find({ active: true }), lat, lng);
  if (!nearest) fail(403, 'You are outside the 100 m radius of all authorized stores.');
  return nearest;
}
