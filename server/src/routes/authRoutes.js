/**
 * FILE GUIDE: Authentication endpoint map. Login and registration are public but rate-limited; the
 * current-user endpoint requires a valid session.
 */

import { Store } from '../models.js';
import { auth } from '../security.js';
import { authLimit } from '../middleware/authRateLimit.js';
import { register, login, getCurrentUser } from '../controllers/authController.js';

// Keep the method, path and authorization order visible in one place.
export function registerAuthRoutes(route) {
  // Public registration needs store choices, not coordinates or other store details.
  route('get', '/auth/stores', authLimit, async (req, res) =>
    res.json(await Store.find({ active: true }).select('name code').sort('name')));
  route('post', '/auth/register', authLimit, register);
  route('post', '/auth/login', authLimit, login);
  route('get', '/me', auth, getCurrentUser);
}
