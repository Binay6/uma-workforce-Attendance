/**
 * FILE GUIDE: Store endpoint map. Store configuration writes are admin-only; check the existing role
 * guards before changing any path.
 */

import { admin } from '../middleware/access.js';
import { auth } from '../security.js';
import { listStores, createStore, updateStore } from '../controllers/storesController.js';

// Keep the method, path and authorization order visible in one place.
export function registerStoresRoutes(route) {
  route('get', '/stores', auth, listStores);
  route('post', '/stores', auth, admin, createStore);
  route('patch', '/stores/:id', auth, admin, updateStore);
}
