/**
 * FILE GUIDE: Named role middleware. Routes use admin, staff or employee guards after authentication;
 * controllers still verify ownership and store scope.
 */

import { roles } from '../security.js';

/** Centralized role guards: routers declare which roles may enter each endpoint. */
// export const admin = roles('admin'),
//   staff = roles('admin', 'manager'),
//   employee = roles('employee');
  export const admin = roles('admin'),
  staff = roles('admin', 'manager'),
  employee = roles('employee'),
  attendanceUser = roles('employee', 'manager');
