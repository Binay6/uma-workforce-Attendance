# Uma Workforce MERN v1.2 — release candidate

## Baseline and changes

- Extends the actual uploaded v1.1 refactored archive, not v1.0. Existing route definitions, attendance model, geofence, selfie compression, camera capture and tracking logic were preserved; comments were added around these areas.
- Responsive shell, navigation, forms, calendar, image previews and shared tables. On small screens, tables become labelled cards; larger screens retain the desktop table.
- Monthly attendance calendar with the current month by default, quarter/month selectors, previous/next month navigation, per-day details and separate month/quarter totals through today (IST). One authorized request fetches at most 92 days. Existing register, CSV and editing flows remain available.
- Calendar status is a read-only projection: real attendance wins, then approved leave, holidays, week-offs and expected shift times. Missing check-in is red but labelled distinctly from manager-confirmed absence. Overnight shifts are not prematurely marked missing.
- Add a company-wide Holiday collection and admin holiday configuration. This does not rewrite existing records. Use existing assigned-store authorization for calendar reads.
- Development seed adds HIST001, a separate historical demo account with past closed manual attendance, approved leave and sample holidays. Seed only on a disposable database. No fake selfie/GPS evidence. Default example database is now `uma_workforce_v12_demo` to avoid overwriting the working v1.1 database. New production guard includes HIST001's demo password.
- FILE GUIDE explanations in all 80 JS/JSX files; extra business-logic comments, code map and tests. Prettier configuration retained; full formatting run still requires dependency installation.

## Verification

- 32/32 unit tests passed (26 backend, 6 frontend). All 80 JS/JSX files parsed, static relative imports checked, all JS files passed `node --check`. 58 of 69 existing JS/JSX files have identical printed syntax trees with comments excluded; 11 contain intentional modifications. All original route modules have identical printed syntax trees.
- Static Chromium layout fixture using the actual CSS passed page/calendar overflow checks at 320, 360, 390, 768, 1024 and 1440 px. This is not a complete React UI or physical device test.
- Added an opt-in live API test covering monthly/quarterly calendars, access controls, actual check-in with generated test JPEG, duplicate rejection, break and cross-store checkout. Not executed here: dependency installation blocked by npm registry DNS `EAI_AGAIN`, no local MongoDB. Vite build and Prettier were unavailable. No generated lockfile, full runtime verification, physical Android camera/GPS, production data migration or 500-employee load test performed.
- See `test-results.txt`, `DEMO-CHECKLIST.md` and `docs/CODE-GUIDE.md`. This is a production-oriented release candidate, not a guarantee of error-free software or production certification.

## Decisions requiring client review

Calendar quarter (90–92 days) rather than fixed 90-day deletion. Keep text attendance history until an approved retention policy is defined; retain existing 45-day selfie cleanup. Holidays are company-wide; historical no-check-in estimates use the current assigned shift/week-offs, not historical schedule snapshots. Final classification remains manager-controlled. Seed holidays are samples only. Verify these decisions with the client.
