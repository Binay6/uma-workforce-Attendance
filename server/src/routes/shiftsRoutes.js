/**
 * FILE GUIDE: Shift endpoint map. Keep authenticated reads and admin-only configuration changes separate.
 */

import { admin } from '../middleware/access.js';
import { auth } from '../security.js';
import { listShifts, createShift, updateShift } from '../controllers/shiftsController.js';

// Keep the method, path and authorization order visible in one place.
export function registerShiftsRoutes(route) {
  route('get', '/shifts', auth, listShifts);
  route('post', '/shifts', auth, admin, createShift);
  route('patch', '/shifts/:id', auth, admin, updateShift);
}
