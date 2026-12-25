/**
 * FILE GUIDE: Request endpoint map. Employees submit; managers review; controllers enforce ownership and
 * scope on individual records.
 */

import { auth, roles } from '../security.js';
// import { employee } from '../middleware/access.js';
import { attendanceUser } from '../middleware/access.js';
import { listRequests, createRequest, reviewRequest } from '../controllers/requestsController.js';

// Keep the method, path and authorization order visible in one place.
export function registerRequestsRoutes(route) {
  route('get', '/requests', auth, listRequests);
  route('post', '/requests', auth, attendanceUser, createRequest);
  route('patch', '/requests/:id/review', auth, roles('manager', 'admin'), reviewRequest);
}
