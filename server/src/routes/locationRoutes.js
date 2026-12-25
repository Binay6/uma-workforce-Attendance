/**
 * FILE GUIDE: Location endpoint map. Authentication, employee/staff role checks and controller
 * eligibility together limit tracking and monitoring.
 */

import { auth } from '../security.js';
//import { employee, staff } from '../middleware/access.js';
import { attendanceUser, staff } from '../middleware/access.js';
import { updateLocation, clearLocation, listLocations } from '../controllers/locationController.js';

// Keep the method, path and authorization order visible in one place.
export function registerLocationRoutes(route) {
  // route('post', '/location', auth, employee, updateLocation);
  // route('delete', '/location', auth, employee, clearLocation);
  route('post', '/location', auth, attendanceUser, updateLocation);
  route('delete', '/location', auth, attendanceUser, clearLocation);


  route('get', '/locations', auth, staff, listLocations);
}
