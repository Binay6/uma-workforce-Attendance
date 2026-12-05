# Uma Workforce — MERN v1.2 (mobile and calendar release candidate)

A standalone demo-ready source-code implementation for Uma Enterprise: around 500 employees, 10 stores, Android-first responsive web UI. Separate from the earlier Python implementation; no migration is performed. This is a web application, not an Android APK. It is not yet production-certified.

## 1. Run on Windows / VS Code

Install Node.js 22 LTS (22.16+ recommended), VS Code and MongoDB Community Server, or use an existing MongoDB Atlas connection. Make sure your local MongoDB service is running. Alternatively, with Docker Desktop installed, run `docker compose up -d` from this folder (no Docker required if MongoDB is installed). Only one MongoDB option is necessary.

1. Extract the ZIP. Open the **uma-workforce-mern** folder in VS Code.
2. Open a PowerShell terminal in that folder. Run:

```powershell
node -v
npm -v
Copy-Item server/.env.example server/.env
npm install
npm run seed
npm run dev
```

`npm install` downloads dependencies; it requires internet access. Run seed only after MongoDB is started. If using Atlas, replace `MONGO_URI` in `server/.env` with your Atlas connection string including `/uma_workforce_v12_demo` before the seed; configure database credentials and network access first. Do not commit the real URI. On macOS/Linux replace `Copy-Item ...` with `cp server/.env.example server/.env`.

3. Open **http://localhost:5173** in Chrome or Edge. API health: **http://localhost:4000/api/health**. Keep the terminal open. Stop with Ctrl+C.
4. To restart later, start MongoDB and run `npm run dev`. Re-seeding is optional and does not reset existing demo accounts or store edits. Keep your working v1.1 folder and MongoDB data unchanged. The new example configuration points to a separate `uma_workforce_v12_demo` database; use only a disposable demo database for seed, never real client data. If using an existing database, take a backup and validate on a copy without seeding.

Troubleshooting: if MongoDB reports `IndexOptionsConflict` on `employeeId_1`, do not drop indexes on a live database. Use the new demo database in the example configuration; inspect and migrate existing indexes deliberately on a backed-up copy. If PowerShell blocks npm.ps1, use `npm.cmd install`, `npm.cmd run seed`, `npm.cmd run dev`, or select Command Prompt as the VS Code terminal. `ECONNREFUSED 127.0.0.1:27017` means MongoDB is not reachable. `EADDRINUSE` means another process uses port 4000/5173. If Node reports an unknown `--env-file` flag, update Node. Avoid opening the HTML directly from disk.

## 2. Demo credentials

All five seeded accounts use `UmaDemo@123` (case sensitive). These credentials are for disposable demo data only.

| Employee ID | Role | Assigned store |
|---|---|---|
| ADMIN001 | Admin | Company-wide |
| MGR001 | Store manager | Demo Store 1 |
| EMP001 | Employee | Demo Store 1 |
| EMP002 | Employee | Demo Store 2 |
| HIST001 | Historical demo employee | Demo Store 1 |

The seed creates ten placeholder stores and a broad demo shift (00:00–23:59 IST), with two breaks. Demo Store 1's initial coordinates are NOT your current location or actual client store. The seed is intentionally idempotent. Use different browser profiles or windows with separate sessions if you want multiple accounts open at the same time.

### Monthly and quarterly attendance demo

1. Sign in as **HIST001** (password `UmaDemo@123`). Open Attendance; the current IST month appears by default.
2. Pick the current quarter and a month in its dropdown. For December 2026, Q4 offers October, November and December. Select November to see synthetic historical attendance. Use arrows or quarter selection for earlier periods.
3. Tap a date for recorded check-in, checkout, breaks and net work time. The two summary panels count dates through today, not future days. Late attendance is counted as attended; half-days are separate.
4. Managers select an employee within their assigned store; admins may select any employee. Admins can maintain company-wide holiday dates from Holidays.
5. A green date has real attendance classified present. Red means confirmed absent or no check-in after the expected shift ended; the labels distinguish them. An absence is not automatically written to MongoDB. Leave, holidays and week-offs have separate colours; pending/future/unknown dates are neutral. Historical schedule estimates use the employee’s current shift and recurring week-off configuration; these are not historical schedule snapshots.
6. The seed fills the current and previous two months, excluding today/future dates, for HIST001 only. It inserts synthetic closed manual attendance and approved leave, and sample company holiday dates; no fake selfie or GPS evidence. EMP001 remains available for live camera/GPS testing. The seed is demo-only and should be run sequentially on a disposable database.
7. Full calendar quarters contain 90–92 days. The default is the current quarter; no attendance history is automatically deleted. Selfie evidence retains the existing 45-day expiry. Confirm the final record-retention policy with the client before deployment.

For Android testing, use HTTPS (or a trusted secure tunnel/deployment) because mobile camera and GPS APIs normally require a secure origin. Opening the laptop's plain HTTP LAN address may display the responsive UI but deny camera/GPS. Test actual permission flows on the physical phone.

## 3. Weekend demonstration (December 5–6)

1. Sign in as ADMIN001. Open Stores → Demo Store 1 → Edit → Use my GPS → Save store. Allow browser location permission. If GPS is inaccurate, manually enter a verified latitude/longitude. Repeat for Demo Store 2 at the same demo location if showing cross-store checkout; for a real cross-store test use two distinct authorized locations and travel between them. For a reliable nearest-store cross-store demo, check in with Store 1 active, then use a separate coordinate for Store 2 within reach of your test GPS; avoid identical coordinates because the nearest match wins.
2. Show the ten stores, create/edit shifts, employee approval, break limit overrides and recurring week-offs.
3. Sign in as EMP001. Open selfie camera, capture a photo, click Check in with GPS. Show successful check-in, start/end break, and check out. The camera/image fallback can be used for a desktop demonstration; this is not proof of live capture.
4. Show rejection outside the geofence: on a fresh employee/date, move the configured demo store away from the test location, ensure no other authorized store is nearby, and attempt a check-in. Restore the coordinates afterward. Chrome DevTools Sensors can simulate GPS for local developer testing; clearly label this as simulated, not real field validation. GPS accuracy above 100 m is rejected.
5. As EMP001, enable location sharing while checked in and during the assigned shift. As ADMIN001, view Live location in a separate session. Hide the employee tab; fresh tracking stops and last location expires within about two minutes. You can repeat before checkout. Browser location permission is required.
6. As EMP001, submit a leave and a correction request. As MGR001, approve or reject. Check the employee's Requests and Schedule pages. Manager can manually classify an existing attendance record as late/half-day/present/absent or correct timestamps with an audit trail. To create a missing historical record, first approve a correction request for that date, then use Attendance → Add missing attendance. Manual entries have no selfie/GPS evidence. Cross-store work does not transfer the manager's approval responsibility.
7. As admin, open Attendance, filter dates, view the selfie and export CSV. The reports cover attendance records, not payroll or an automatic absence roster.
8. Optional: self-register another employee; admin approves, assigns a store and shift, then the employee signs in.

**Phone testing:** Android Chrome requires a secure context (HTTPS) for GPS and camera. `http://localhost:5173` works on your own laptop; a phone opening `http://<laptop-LAN-IP>:5173` may display the UI but browser permissions for GPS/camera generally will not work. For real phone testing, use a trusted HTTPS deployment or HTTPS reverse proxy/tunnel with authentication and a non-demo secret. Do not expose seeded credentials or private attendance data to the public internet. The laptop demo is the simplest initial option. GPS coordinates and browser camera permissions must be allowed; laptop Wi-Fi GPS can be inaccurate.

## 4. Architecture and code map

```
React + Vite (client) → /api (Vite dev proxy) → Node + Express (server)
                                             ├─ JWT + role authorization
                                             ├─ attendance / Haversine rules
                                             ├─ Sharp selfie compression
                                             └─ Mongoose → MongoDB
```

- `client/src/main.jsx` mounts `App.jsx`; `pages/` contains role screens, `components/` contains reusable UI and tracking, `hooks/` manages async state, `utils/` contains pure helpers.
- `client/src/api.js`: HTTP, browser GPS, image handling, authenticated downloads.
- `server/src/index.js`: startup, database/index initialization, retention scheduling and shutdown.
- `server/src/app.js`: HTTP middleware and API registration.
- `server/src/routes/`: endpoint paths and role middleware; `controllers/`: request handling by feature; `services/`: shared business operations; `models/`: individual Mongoose schemas; `models.js`: compatibility exports.
- `server/src/rules.js`: pure attendance, date, geofence, CSV and shift rules; `security.js`: JWT and employee scoping.
- `server/test/` and `client/test/`: dependency-free regression tests; `server/integration/`: opt-in HTTP/MongoDB smoke test.

Mongo collections: users, stores, shifts, attendances, requests, holidays. A user references an assigned store and shift; an attendance references employee, check-in/out stores and breaks; a request references its employee and reviewer. Unique indexes prevent multiple same-day records and multiple simultaneously open attendances. Overnight attendance remains open until checkout. GPS and check-in times are validated on the server; the server uses IST for date grouping. Selfies are resized to at most 640×640 pixels, compressed to JPEG, stored in MongoDB privately, excluded from normal queries, and deleted by periodic cleanup after 45 days (not the entire attendance document). Expired evidence is immediately denied by API. The system uses a 60-second cleanup cadence while running rather than monthly cleanup, to avoid unnecessarily retaining expired evidence. Backups need a separate retention policy.

## 5. Feature status and design choices

Implemented in source: employee registration with admin activation; ID/password JWT login; role-based admin/manager/employee dashboards; store CRUD (deactivation rather than destructive deletion); 100 m Haversine geofence at check-in and checkout; compressed check-in-only selfie; employee/shift break limit; multiple shifts and overnight support; attendance history; CSV report; manager classifications and audited time correction/manual entry; leave/correction/week-off request and approval; recurring week-offs and employee schedule; foreground location sharing; scheduled evidence cleanup; demo seed.

Design choices: opt-in foreground location sharing, latest position only rather than location history; admin activation of registrations; closest active store matched automatically; one attendance per IST calendar day, including an overnight record linked to its start date; time corrections are a separate manager action after review. No automatic late/half-day or payroll logic. Leave balances and automatic absence calculation are not included. Approved leave/week-off is reflected in employee schedule but does not automatically prohibit an authorized attendance action. GPS coordinates and captured images can be spoofed by a modified client; GPS accuracy validation and geofencing do not establish identity. Face matching, liveness and native anti-spoofing are out of scope for this demo.

## 6. Verification and production checklist

This release extends the uploaded, user-tested v1.1 archive. Fresh checks: 26 server and 6 client unit tests passed; 80 JS/JSX files and relative imports checked; all original route modules have equivalent printed syntax trees. A static Chromium CSS fixture showed no page or calendar horizontal overflow at 320, 360, 390, 768, 1024 and 1440 pixels; the running React app was not tested. npm registry DNS access remains unavailable (`EAI_AGAIN`); dependencies, lockfile, Vite build, live MongoDB integration and physical GPS/camera tests are unverified. The integration smoke test is supplied but not executed here. On a disposable MongoDB instance set `$env:TEST_MONGO_URI = "mongodb://127.0.0.1:27017"` in PowerShell, then `npm run test:integration`. It uses a randomly named database and deletes that test database after the test. Do not point it at a production server. Use `npm run format` after installing dependencies to apply Prettier consistently; Prettier itself was unavailable here. See `RELEASE-NOTES.md` for scope and limitations.

Local checks after installation:

```powershell
npm test
npm run build
npm run start
```

Stop `npm run dev` first. The server serves `client/dist` if present; visit `http://localhost:4000`. `npm run build` compiles the React frontend. Verify all three user roles, unauthorized access (including manager accessing another store's employee), concurrent/double check-in rejection, wrong password, wrong GPS, camera permission denied, break limit, midnight shifts, manual correction audit, and expiry/deletion of selfies using disposable test data. The seed must not be run in production. Before real deployment: pin reviewed dependency versions and commit the generated package-lock.json, run npm audit and integration tests, set a random JWT secret and DEMO_SEED=false, remove demo accounts/placeholder stores, enforce HTTPS, provision managed MongoDB with backups and access controls, implement password recovery/admin provisioning and audit logging, review data privacy and access rules with client, validate GPS on actual Android devices, conduct concurrency/load tests for 500 employees, and use a monitored deployment with separate backup retention. Current tracking uses browser foreground permission and stops sending when hidden; close or network loss can leave a stale position visible for up to 2 minutes. Production readiness remains pending.
