/**
 * FILE GUIDE: User directory endpoint map. Staff read permitted users, while only admins update employee
 * assignments and account state.
 */

import { admin, staff } from '../middleware/access.js';
import { auth } from '../security.js';
import { passwordLimit } from '../middleware/authRateLimit.js';
import { resetPassword } from '../controllers/passwordController.js';
import { listUsers, updateUser, decideRegistration, getEmployeeDetails, createEmployee } from '../controllers/usersController.js';

// Keep the method, path and authorization order visible in one place.
export function registerUsersRoutes(route) {
  route('get', '/users', auth, staff, listUsers);
  route('get', '/users/:id', auth, admin, getEmployeeDetails);
  route('post', '/users', auth, admin, createEmployee);
  route('post', '/users/:id/registration-decision', auth, staff, decideRegistration);
  route('patch', '/users/:id', auth, admin, updateUser);
  route('post', '/users/:id/reset-password', auth, staff, passwordLimit, resetPassword);
}
