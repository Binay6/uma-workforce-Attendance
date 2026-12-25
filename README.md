# Uma Workforce — MERN v1.3.2

Attendance, leave and workforce management for Uma Enterprise. This release candidate is based on the exact GitHub main v1.3.1 commit 02114bda42fda8a6b7c9ca8ce7611ee693f6a839. It separates absence and approved leave, corrects holiday visibility and leave validation, and removes the unused Schedule page. Read UPDATE_v1.3.2.md for validation and staging instructions. No GitHub or production changes were made.

## Large payroll testing dataset

Use the new isolated `npm run seed:workforce` command for 50 demo employees and three managers. Follow [UPDATE_v1.3.2.md](UPDATE_v1.3.2.md) rather than the smaller demo instructions below.

## Run locally on Windows / VS Code

Use Node.js 22 and MongoDB Community Server or a separate MongoDB Atlas test database. Do not reuse the live client database.

1. Extract Uma_Workforce_v1.3.2.zip into a NEW folder and open the project folder containing package.json in VS Code. Keep the previous working folder as a backup.
2. Start your local MongoDB service. In the project root PowerShell terminal:

```powershell
Copy-Item server/.env.example server/.env
npm ci
npm run seed  # ONLY if using a new disposable demo database
npm run dev
```

Open http://localhost:5173; API health: http://localhost:4000/api/health. The example database is intentionally separate from v1.2. Seed only on a disposable demo database. For Atlas, edit MONGO_URI in server/.env to use a new test database. Never commit credentials. If npm.ps1 is blocked use npm.cmd. If an existing index conflicts, use a new demo database rather than deleting production indexes.

If you are testing with your existing data, instead securely copy your previous server/.env into the new server folder, change the database to a backup/test copy, and skip npm run seed entirely. Never seed the real customer database. The uploaded original contained a .env; consider rotating any credentials that were shared. The final ZIP intentionally contains only .env.example.

The five demo accounts ADMIN001, MGR001, EMP001, EMP002, HIST001 use UmaDemo@123 only on disposable local demo data. The seeded coordinates are placeholders. Configure your own test coordinates in Stores. Demo shift end is 19:00 solely as a fixture; admin must enter the actual company closing time before production use.

## What changed

- Daily automatic checkout at 23:59 IST; restart catch-up, distinct auto flag and review of automatically closed break/working time.
- Monthly and quarterly calendar, check-in/out time in date cells, overlapping late counts and separate half-days.
- Approved leave and absence are distinct statuses. Eligible completed missed dates become Absent after the existing 23:59 IST cutoff; there are no fixed weekly offs. Company holidays are visible independently of attendance, and holiday-only leave cannot be submitted or approved. Approved future leave remains visible in the calendar count; future holidays do not count yet. The Schedule tab is removed, but common shift settings remain.
- One common shift (10:00 start, two daily breaks), normal end configured by admin; historical snapshots retained.
- Late after 10:10:00 IST; two break intervals and total/net time; geofence at check-in, checkout and break end. Radius 150 m, accuracy rejection threshold 160 m, separate rules.
- Shared manager/admin approvals with first-decision concurrency protection. Managers see assigned-store employees and their own attendance only; multiple managers may share a store. Managers’ own requests go to admin.
- Self-registration with selected store, personal/employment details; admin-only manual employee/manager creation, edit, exit and deactivation. Existing admin accounts remain protected; use the admin provisioning command rather than creating admins from the employee screen. Joining and leaving dates validated; passwords hashed; role-scoped reset and forced 24-hour temporary-password recovery included. Personal details restricted.
- Three native Excel reports (consolidated detail, payroll attendance summary, store detail); legacy CSV endpoint retained. Exports have filters, bounded rows, no selfie/GPS coordinates, no salary calculations. The report projection uses calendar rules.

## Test and verify

```powershell
npm test
npm run build
$env:TEST_MONGO_URI = "mongodb://127.0.0.1:27017"
npm run test:integration
```

The integration suite creates and drops a randomly named database. Run only against a disposable MongoDB server. The release branch also has a GitHub Actions validation workflow (no deployment). Its actual result is available in Actions; source changes are not proof of passing CI.

For client validation, sign in as admin, set the common shift end and active store coordinates, then test employee check-in with selfie, two break starts/ends (inside/outside geofence), checkout at an authorized store, late/half-day, monthly/quarterly calendar, manager/admin competing approvals, new employee registration, private-data access, disable/exit, and each Excel report. Use HIST001 for sample historical data. Test real mobile camera/GPS on HTTPS; ordinary HTTP on a phone's LAN cannot normally access these APIs.

## Code map

- client/src/pages: role screens; components: calendar, tracking, evidence and shared UI; hooks: async state; api.js: HTTP and device APIs.
- server/src/routes: endpoint permissions; controllers: request handling; services: shared calendar, shifts, geofencing, report and automatic checkout logic; models: additive database schemas; rules.js: pure IST and attendance rules.
- server/test and client/test: deterministic unit tests; server/integration: HTTP/MongoDB test.
- server/src/services/xlsxWriter.js: bounded native OOXML export using built-in ZIP compression; no additional dependency.
- server/src/index.js: server startup, automatic checkout catch-up and periodic cleanup.

## Production release gates

1. Review and confirm the actual normal shift end and the 150 m / 160 m GPS policy. Exact cutoff execution requires reliable running hosting; a sleeping Render process catches up after restart, not while asleep.
2. Back up production data and test migration on a copy. Configure a common shift before new attendance/approvals. Enter verified joining/leaving dates and payroll types for legacy accounts; do not fabricate them. Unknown employment periods are not projected as Leave. Reports use current assigned-store/payroll metadata where historical transfer/payroll snapshots do not exist.
3. Preserve former employees and historical attendance, ensure real role restrictions and mobile layout work, verify all exports in Excel, test camera/GPS and load/concurrency (500 employees), and review privacy, retention and weekly-rest compliance.
4. Use unique production JWT secret, HTTPS, DEMO_SEED=false, protected MongoDB credentials, backups and monitoring. Do not deploy demo accounts or sample stores. Do not merge/deploy until tests and client acceptance are complete.

This package is a release candidate, not a production certification. No changes to production main or its deployments are required to test it.

## Password management

- All roles: **My profile → Change password**. Enter old password, new password and confirmation. New passwords must be at least 12 characters in the UI/production and at most 72 UTF-8 bytes.
- Forgotten employee password: authorized store manager or admin goes to **Employees → Reset password**, verifies the employee identity and shares the one-time displayed temporary password privately. Managers cannot reset other managers; admin can reset managers.
- The employee signs in with that temporary password. The app opens only the **Change password** form. Enter the temporary password in **Old password**, then choose/confirm the new password. The original password and earlier sessions were revoked on reset; the temporary password stops working after the change or 24 hours. Expired temporary passwords require a fresh reset.
- If an active admin forgets their password, the trusted database operator can use the root command `npm run recover:admin`. In a private environment set RECOVER_ADMIN_ID, RECOVER_ADMIN_PASSWORD (12+ characters), and CONFIRM_ADMIN_RECOVERY=YES before running the command. Do not share passwords or store them in source/.env.example; clear these private environment variables immediately afterward. The command changes only an existing active admin and revokes their sessions.

## PWA (final step)

The development server intentionally does not register the service worker. To test the built PWA locally, stop the dev server and run:

```powershell
npm run build
npm start
```

Open http://localhost:4000 in Chrome/Edge on your laptop. The browser may show an install option in the address bar or app. On production HTTPS Android browsers use Install app/Add to Home screen; on iOS Safari use Share → Add to Home Screen. Mobile GPS and camera require a secure origin; a local IP HTTP URL is not a substitute for production HTTPS. The worker caches only a generic offline fallback, not attendance or personal data. An internet connection is required for all app operations.
