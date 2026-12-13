# Uma Workforce — MERN v1.3.0

Attendance, leave and workforce management for Uma Enterprise. This is the development release of the ten approved v1.3 changes, isolated from production main (v1.2). It is a responsive web app; PWA conversion is deferred to v1.3.1.

## Run locally on Windows / VS Code

Use Node.js 22 and MongoDB Community Server or a separate MongoDB Atlas test database. Do not reuse the live client database.

1. Download the release/v1.3.0 branch as a ZIP (GitHub Code → Download ZIP), extract it, and open the project folder containing package.json in VS Code.
2. Start your local MongoDB service. In the project root PowerShell terminal:

```powershell
Copy-Item server/.env.example server/.env
npm ci
npm run seed
npm run dev
```

Open http://localhost:5173; API health: http://localhost:4000/api/health. The example database is intentionally separate from v1.2. Seed only on a disposable demo database. For Atlas, edit MONGO_URI in server/.env to use a new test database. Never commit credentials. If npm.ps1 is blocked use npm.cmd. If an existing index conflicts, use a new demo database rather than deleting production indexes.

The five demo accounts ADMIN001, MGR001, EMP001, EMP002, HIST001 use UmaDemo@123 only on disposable local demo data. The seeded coordinates are placeholders. Configure your own test coordinates in Stores. Demo shift end is 19:00 solely as a fixture; admin must enter the actual company closing time before production use.

## What changed

- Daily automatic checkout at 23:59 IST; restart catch-up, distinct auto flag and review of automatically closed break/working time.
- Monthly and quarterly calendar, check-in/out time in date cells, overlapping late counts and separate half-days.
- Flexible week-offs, no recurring week-off assignments; eligible completed dates without attendance/approved leave/holiday are week-offs.
- One common shift (10:00 start, two daily breaks), normal end configured by admin; historical snapshots retained.
- Late after 10:10:00 IST; two break intervals and total/net time; geofence at check-in, checkout and break end. Radius 150 m, accuracy rejection threshold 160 m, separate rules.
- Shared manager/admin approvals with first-decision concurrency protection. Managers see assigned store only.
- Self-registration with selected store, personal/employment details; admin-only manual employee/manager creation, edit, exit and deactivation. Existing admin accounts remain protected; use the admin provisioning command rather than creating admins from the employee screen. Passwords hashed. Personal details restricted.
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
2. Back up production data and test migration on a copy. Configure a common shift before new attendance/approvals. Enter verified joining/leaving dates and payroll types for legacy accounts; do not fabricate them. Unknown employment periods are not projected as week-offs. Reports use current assigned-store/payroll metadata where historical transfer/payroll snapshots do not exist.
3. Preserve former employees and historical attendance, ensure real role restrictions and mobile layout work, verify all exports in Excel, test camera/GPS and load/concurrency (500 employees), and review privacy, retention and weekly-rest compliance.
4. Use unique production JWT secret, HTTPS, DEMO_SEED=false, protected MongoDB credentials, backups and monitoring. Do not deploy demo accounts or sample stores. Do not merge/deploy until tests and client acceptance are complete.

This branch is a release candidate, not a production certification. No changes to production main or its deployments are required to test it.
