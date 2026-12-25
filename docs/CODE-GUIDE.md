# Developer learning guide — Uma Workforce v1.2

Start with the FILE GUIDE at the top of each source file. It explains that file's role. Follow the imports and the feature's flow instead of editing multiple layers at once.

| To understand or change… | Start here | Follow into… |
|---|---|---|
| Application navigation and role-specific screens | `client/src/App.jsx` | `client/src/pages/`, `client/src/components/ui.jsx` |
| Mobile layout | `client/src/style.css` | Shared `Table`, `Panel`, calendar component; test all screen sizes |
| Login / registration | `client/src/pages/Login.jsx` | `server/src/routes/authRoutes.js`, `controllers/authController.js`, `security.js` |
| API calls / loading / errors | `client/src/api.js` | `hooks/useLoad.js`, `hooks/useAction.js`, `server/src/middleware/errorHandler.js` |
| Camera and GPS | `client/src/pages/EmployeeHome.jsx` | `client/src/api.js`, `server/src/services/selfieService.js`, `geofenceService.js` |
| Check-in, breaks, cross-store checkout | `server/src/controllers/attendanceController.js` | `services/attendanceService.js`, `rules.js`, `models/Attendance.js` |
| Monthly and quarter view | `client/src/components/AttendanceCalendar.jsx` | `utils/calendar.js`, `server/src/controllers/calendarController.js`, `services/calendarRules.js` |
| Holidays | `client/src/pages/Holidays.jsx` | `calendarRoutes.js`, `calendarController.js`, `models/Holiday.js` |
| Approved leave (legacy records supported) | `client/src/pages/Requests.jsx` | `server/src/controllers/requestsController.js`, `models/Request.js`, `calendarRules.js` |
| Manager edits and evidence | `client/src/pages/AttendancePage.jsx` | `components/AttendanceEdit.jsx`, `components/ManualAttendance.jsx`, `attendanceController.js` |
| Location tracking | `client/src/components/Tracking.jsx` | `server/src/controllers/locationController.js`, `services/locationService.js`, `security.js` |
| Store coordinates / shift setup | `client/src/pages/Stores.jsx`, `Shifts.jsx` | `server/src/controllers/storesController.js`, `shiftsController.js` |
| Selfie expiry | `server/src/rules.js` | `server/src/services/cleanupService.js`, `index.js` |
| Seed history | `server/src/seed.js` | `services/demoHistory.js`, `services/demoHistoryRules.js` |

## Example: trace a check-in

1. React's EmployeeHome captures a selfie and calls `gps()` before sending `/attendance/check-in` through `api.js`.
2. Express routes the request through authentication and role middleware. The controller checks whether attendance already exists, resolves the employee's shift, validates location and image, then writes one attendance record.
3. The schema's unique indexes protect against concurrent duplicate records. Do not remove those indexes as a quick fix.
4. React refreshes the shared current-attendance resource. The calendar later reads the same record and displays the corresponding status; it never writes an attendance record itself.

## When changing code

Keep validation on the server even if the UI validates inputs. Keep assigned-store scope checks in every relevant API. Prefer pure business-rule helpers for testable calculations. Document why a rule exists, not only what the JavaScript syntax does. Add or update tests for each changed rule, then run `npm test`, `npm run format`, `npm run build`, `npm run test:integration` and the physical-device checklist. The integration test needs a disposable MongoDB server specified by `TEST_MONGO_URI`. Do not use production credentials or database for demos.
