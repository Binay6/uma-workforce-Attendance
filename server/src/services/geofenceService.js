/**
 * FILE GUIDE: Backend geofence validation. Check client coordinates and accuracy, fetch active stores,
 * and use the centralized distance rule. Do not trust a distance calculated only by the browser.
 */

import { Store } from '../models.js';
import { coordinates, findNearestStore, RADIUS } from '../rules.js';
import { fail } from '../utils/errors.js';

/** Trust only finite coordinates and GPS accuracy within 100 m. */
export async function geo(body) {
  const { lat, lng, accuracy } = body;
  // Debugging is opt-in on the server, not controlled by an employee request.
  // Use only during controlled testing. Do not write GPS coordinates to logs.
  const debug = process.env.GEOFENCE_DEBUG === 'true';
  if (
    !coordinates(lat, lng) ||
    typeof accuracy !== 'number' ||
    !Number.isFinite(accuracy) ||
    accuracy < 0 ||
    accuracy > 100
  ) {
    const detail = debug && typeof accuracy === 'number' && Number.isFinite(accuracy)
      ? ` Reported accuracy: ${accuracy} m; valid coordinates: ${coordinates(lat, lng)}.`
      : '';
    fail(400, 'Get a fresh GPS fix with accuracy within 100 m.' + detail);
  }

  // Read the same active stores from MongoDB as before. Keep the nearest result
  // even outside the radius so a failed attempt can explain the measured distance.
  const stores = await Store.find({ active: true });
  const nearest = findNearestStore(stores, lat, lng);
  if (!nearest || nearest.distance > RADIUS) {
    let message = 'You are outside the 100 m radius of all authorized stores.';
    if (debug) {
      // The authenticated employee sees only their own submitted coordinates and
      // the nearest active store (already available via the authorized store list).
      // Never include a selfie, token, other employee, or raw request body.
      message += ` GPS: (${lat}, ${lng}); accuracy: ${accuracy} m; active stores: ${stores.length}.`;
      message += nearest
        ? ` Nearest store: ${nearest.store.code}; saved GPS: (${nearest.store.lat}, ${nearest.store.lng}); distance: ${nearest.distance.toFixed(3)} m; allowed: ${RADIUS} m.`
        : ' No active store with valid coordinates found.';
    }
    fail(403, message);
  }
  // Use the unrounded distance for the decision; rounding is for display only.
  return nearest;
}
