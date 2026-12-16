# Uma Workforce — v1.2 implementation requirements supplement

This file records the v1.2 changes to the existing Uma Workforce MERN specification. It supplements rather than replaces the earlier full business specification; preserve all v1.1 behavior not explicitly changed here.

- Use the user-tested v1.1 MERN archive as the baseline. Maintain its APIs, permissions, database model and business rules for check-in, selfie, GPS, check-out, breaks, leave, corrections, reports and foreground tracking.
- Provide a mobile-first responsive web application for employee, manager and admin roles, while retaining desktop usability. All shared forms, navigation, tables, camera previews, calendars and actions must fit narrow screens.
- Show current IST month by default in Attendance. Allow month and calendar-quarter selection (Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec) and access to prior records. Show separate monthly and quarter totals through today; future days are not counted. Date selection shows check-in/out, breaks and work duration where available.
- Green present, red confirmed absent or missed check-in (distinct text), blue approved leave, purple holiday, orange half-day/late, grey weekly off, neutral pending/future/unknown. Derive statuses from actual records, approved requests and schedule; never auto-finalize absences. Overnight shifts must not be flagged missing prematurely. Managers retain manual classification authority.
- Admins configure company-wide holidays; calendars and employee schedules reflect them without overwriting attendance. Employees see themselves; managers see assigned-store employees; admins see all. No selfie bytes or GPS evidence in calendar responses.
- Seed realistic past attendance for a dedicated demo employee, including leave, missing days, late, half-day and holidays. Do not create current or future attendance or fabricate GPS/selfie evidence. Seed only in disposable development databases; preserve existing data on reseed.
- Provide file guides and beginner-friendly comments explaining important lines/functions, reasons, dependencies and failure cases. Organize code into readable modules and retain formatting tooling.
- Regression tests must protect the existing workflows and new calendar rules; verify live API, browser and Android permission flows before production. Report unverified work explicitly.

## Implementation defaults to confirm

Full calendar quarters contain 90–92 days. Display current quarter by default, but keep attendance records beyond it rather than deleting text data. Existing selfie retention is 45 days. Company-wide holidays and current schedule estimates are used for historical dates without records. Demo seed uses separate database and HIST001 account. Final retention policy and holiday scope require client review.
