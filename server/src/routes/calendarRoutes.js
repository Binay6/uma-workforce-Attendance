/**
 * FILE GUIDE: Additive calendar and holiday endpoints. Calendar reads are employee-scoped; holiday writes
 * require admin access. Existing attendance routes remain unchanged.
 */

import { auth } from '../security.js';
import { admin } from '../middleware/access.js';
import {
  deleteHoliday,
  getCalendar,
  listHolidays,
  saveHoliday,
} from '../controllers/calendarController.js';

/** New endpoints are additive. Register before the generic API 404 handler. */
export function registerCalendarRoutes(route) {
  route('get', '/attendance/calendar', auth, getCalendar);
  route('get', '/holidays', auth, listHolidays);
  route('put', '/holidays', auth, admin, saveHoliday);
  route('delete', '/holidays/:day', auth, admin, deleteHoliday);
}
