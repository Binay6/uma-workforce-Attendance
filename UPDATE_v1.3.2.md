# Uma Workforce v1.3.2 — delivery and staging guide

Baseline: GitHub main commit `02114bda42fda8a6b7c9ca8ce7611ee693f6a839` (v1.3.1). All 121 tracked baseline files were retrieved and hash checked. Work was performed in a separate local copy; no changes were pushed or deployed, and no production MongoDB credentials or records were used.

## Agreed changes

- Remove the unused employee/manager Schedule page; there was no separate Schedule-only API. Keep common shift settings and the shared calendar API.
- Absent (red) and Approved leave (blue) are different calendar statuses and separate monthly, quarterly and payroll counts.
- No scheduled weekly off: an eligible completed date without attendance or approved leave becomes Absent unless it is a company holiday. Before the existing 23:59 IST cutoff, today's unmarked day stays Pending.
- Published company holidays are visible in every employee calendar (including future dates) on reload; the existing 30-second calendar refresh remains. A holiday marker is independent of recorded attendance and employment eligibility. Do not count future holidays or invent attendance on holidays.
- Single-date/all-holiday leave applications and approvals are rejected. Mixed date ranges exclude holidays; adding later holidays recalculates effective leave dynamically without deleting history.
- Payroll Excel columns: Employee ID, Name, Payroll type, Assigned store, Full days, Half days, Late (overlapping), Approved leave, Absent days, Holidays, Pending days.
- Late is informational and overlaps full/half days; no extra payable day. Pending remains visible for interim reports and should be zero after the final cutoff for eligible dates, not including future/unknown employment periods.
- Half-day requests and manual classification continue to work as before. No new worked-on-holiday category, salary calculation, schema migration or data rewrite.
- Intentional compatibility: historical approved week-off requests and explicitly recorded manager-classified leave retain their existing leave meaning; legacy actual absence remains Absent. Missing employment dates remain unknown for payroll, but holiday labels appear. If actual attendance exists on a holiday, it keeps its existing attendance count; no double counting.

## Start the large demo in VS Code

Extract this archive to a **new folder**. Keep your old project untouched. Install Node.js 22+ and start a local MongoDB Community Server, or configure an isolated non-production MongoDB instance. In the extracted project root (the folder containing package.json), execute in PowerShell:

```powershell
Copy-Item server/.env.workforce-demo.example server/.env
npm ci
npm run seed:workforce
npm run dev
```

Open http://localhost:5173. The separate demo environment uses database `uma_workforce_v132_demo` on localhost. If using Atlas, edit only the **test** environment MONGO_URI to point to a separate database with that exact database name (optionally a suffix such as `uma_workforce_v132_demo_test`). Never copy the production URI into the demo configuration.

The existing smaller `npm run seed` command remains unchanged and is not needed for the larger demo. Run only the new command in a fresh dedicated demo database. It refuses a production environment, a database with the wrong name, or unrelated accounts/stores. It does not overwrite existing demo users, attendance, or requests; it is designed for sequential repeat runs. Stop the app before seeding. If an interrupted seed needs a fully clean restart, create a new demo database with an allowed suffix, not a production data reset.

### Demo sign-in

| Role | ID |
|---|---|
| Admin | DEMOADMIN |
| Managers | DEMOMGR001 – DEMOMGR003 |
| Employees | DEMOEMP001 – DEMOEMP050 |

Initial password for all newly created demo accounts: `UmaDemo@123`. These credentials are **only for the isolated local demo**. If a demo user has already changed the password, reseeding will not reset it.

The seed creates 3 demo stores, 50 employees (40 payroll + 10 non-payroll), 3 managers, 1 admin, and mixed historical data for 53 workforce users. The default start is 2026-11-01; history runs through the current IST date at seed time. Configure DEMO_HISTORY_FROM in the demo environment if another date range is desired (maximum 366 dates). Demo holidays are clearly labelled; the last month also includes upcoming holiday dates. On 21 December 2026 at 21:30 IST, the deterministic plan covers 51 dates per workforce user, 2,703 total day statuses, 2,026 closed manual attendance records and 516 approved leave/half-day requests, with no fabricated GPS/selfie evidence or future check-in/out timestamps. Before cutoff, missed current dates remain pending; DEMOEMP050 and DEMOMGR003 are intentionally free for today's real check-in tests. Demo store GPS locations are placeholders, not actual Uma stores.

## Verification and next steps

1. Run `npm test` and `npm run build` (already run in the release environment; see test-results.txt).
2. For real Mongo integration on a disposable local MongoDB server, use `$env:TEST_MONGO_URI = "mongodb://127.0.0.1:27017"` then `npm run test:integration`. Tests use randomly named disposable databases and drop only their own test DBs. Do not use a production server.
3. Log in as demo admin. Review the November and December calendars; compare one payroll employee's full days, half days, approved leave, absences, late and holidays with their Excel export.
4. In the test database, add a future holiday and check calendars across two stores. Try holiday-only leave, mixed-date leave and approval after adding a holiday. Verify half-day approval.
5. Verify live camera/GPS, self-registration, permissions, checkout, two breaks and automatic checkout using a test phone and HTTPS/localhost. Configure demo store locations to match your test site.
6. Validate the update privately/staging first. Do not deploy this ZIP directly onto the live main branch until you accept the test results. Use a separate, clean production MongoDB database if starting from scratch, provision an admin using the existing bootstrap command, and leave DEMO_SEED=false. Never run either seed operation in production.

## Known verification limits

The local MongoDB process could not start due to execution-environment restrictions. Automated unit, model-validation, mock controller/HTTP and generated Excel checks do not prove real persistence or device behavior. Additional Mongo integration tests for holiday validation and full seed persistence/repeat runs are included for your machine. The production frontend was exercised in a simulated DOM with mocked API responses for employee, manager and admin; actual browser/Android layout, GPS, camera permissions and live deployment remain to be verified.

The full source archive intentionally excludes node_modules, generated client/dist, .git and real .env files. The lockfile and both demo environment templates are included.
