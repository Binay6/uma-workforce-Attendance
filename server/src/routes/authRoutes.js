/**
 * FILE GUIDE: Authentication endpoint map. Login and registration are public but rate-limited; the
 * current-user endpoint requires a valid session.
 */

import { auth } from '../security.js';
import { authLimit } from '../middleware/authRateLimit.js';
import { register, login, getCurrentUser } from '../controllers/authController.js';

// Keep the method, path and authorization order visible in one place.
export function registerAuthRoutes(route) {
  route('post', '/auth/register', authLimit, register);
  route('post', '/auth/login', authLimit, login);
  route('get', '/me', auth, getCurrentUser);
}
