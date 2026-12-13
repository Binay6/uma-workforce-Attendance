/**
 * FILE GUIDE: User directory endpoint map. Staff read permitted users, while only admins update employee
 * assignments and account state.
 */

import { admin, staff } from '../middleware/access.js';
import { auth } from '../security.js';
import { listUsers, updateUser, decideRegistration } from '../controllers/usersController.js';

// Keep the method, path and authorization order visible in one place.
export function registerUsersRoutes(route) {
  route('get', '/users', auth, staff, listUsers);
  route('post', '/users/:id/registration-decision', auth, staff, decideRegistration);
  route('patch', '/users/:id', auth, admin, updateUser);
}
