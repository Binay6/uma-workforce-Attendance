/**
 * FILE GUIDE: Attendance endpoint map. Keep static paths, HTTP methods, authentication and role
 * middleware in the documented order. Controllers contain the business workflow.
 */

import { auth, roles } from '../security.js';
//import { employee, staff } from '../middleware/access.js';
import { attendanceUser, staff } from '../middleware/access.js';
import { exportExcel } from '../controllers/reportsController.js';
import {
  getCurrentAttendance,
  checkIn,
  startBreak,
  endBreak,
  checkOut,
  listAttendance,
  exportAttendance,
  createManualAttendance,
  getSelfie,
  classifyAttendance,
  correctAttendance,
} from '../controllers/attendanceController.js';

// Keep the method, path and authorization order visible in one place.
export function registerAttendanceRoutes(route) {
  // route('get', '/attendance/current', auth, employee, getCurrentAttendance);
  // route('post', '/attendance/check-in', auth, employee, checkIn);
  // route('post', '/attendance/break-start', auth, employee, startBreak);
  // route('post', '/attendance/break-end', auth, employee, endBreak);
  // route('post', '/attendance/check-out', auth, employee, checkOut);
  route('get', '/attendance/current', auth, attendanceUser, getCurrentAttendance);
  route('post', '/attendance/check-in', auth, attendanceUser, checkIn);
  route('post', '/attendance/break-start', auth, attendanceUser, startBreak);
  route('post', '/attendance/break-end', auth, attendanceUser, endBreak);
  route('post', '/attendance/check-out',auth, attendanceUser, checkOut);
  
  route('get', '/attendance', auth, listAttendance);
  route('get', '/attendance/report.csv', auth, staff, exportAttendance);
  route('get', '/attendance/report.xlsx', auth, staff, exportExcel);
  route('post', '/attendance/manual', auth, roles('manager', 'admin'), createManualAttendance);
  route('get', '/attendance/:id/selfie', auth, staff, getSelfie);
  route('patch', '/attendance/:id/classify', auth, roles('manager', 'admin'), classifyAttendance);
  route('patch', '/attendance/:id/correct', auth, roles('manager', 'admin'), correctAttendance);
}
