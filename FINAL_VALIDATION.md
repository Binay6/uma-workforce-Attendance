# Final validation — Uma Workforce v1.3.1
Validated 17 December 2026 against the user-supplied v1.3.0 archive and the final conversation requirements.

## Results

| Check | Result |
|---|---|
| Backend unit tests | 43/43 passing |
| Frontend unit tests | 8/8 passing |
| HTTP/MongoDB integration | 8/8 passing (two top-level suites, six nested scenarios) |
| Production frontend build | Passed |
| Browser smoke checks | 4 groups passed, mobile-sized and desktop browser contexts |
| npm dependency audit | 0 reported vulnerabilities for full and production-only dependency trees |
| Source JavaScript syntax | Passed |
| Original database / GitHub | Not accessed or modified |

The old original baseline passed 33 backend tests and 5 of 6 frontend tests. The original failing calendar test expected to exclude future approved leave from the Leave total. The user confirmed the opposite; the assertion was corrected to match the requirement, and tests were expanded to cover the changed leave policy rather than merely suppressing a failure.

## Requirements verification

- IST auto-checkout at 23:59, overdue restart catch-up, automatically closed breaks flagged for review; cutoff and shift boundary tests.
- Monthly/quarterly calendar navigation and date cells; approved leave, holidays and half-day projection; future approved leave counted and no invented attendance for unknown employment dates.
- Legacy missed/absent/week-off records project as Leave; no new Week-off request or visible counter; underlying historical documents are not deleted.
- Common 10 AM shift; late after 10:10, including recomputation on attendance correction; no new overnight manual/corrected attendance.
- Geofence 150 m and accuracy limit 160 m; boundary tests, manager GPS check-in with generated JPEG, two breaks, out-of-geofence rejection and authorized cross-store checkout.
- Same-store multimanagers and admin see employee requests; competing decisions produce exactly one success. Cross-store manager access blocked; manager own personal approvals admin-only.
- Date of joining and leaving validation; inactive account blocked; historical queries retained; previously revoked sessions cannot revive upon reactivation.
- Reports share calendar projection and employment boundaries. All three Excel endpoints and native OOXML generation tested; managers included per permitted scope.
- Password reset authorization, wrong old password, confirmation mismatch, 24-hour expiry, temporary-only recovery flow, old sessions/password revoked, successful new-password sign-in, ordinary password change. Browser exercised admin reset, employee login with temporary password, entry in Old password, new password confirmation and subsequent login.
- PWA standalone manifest / PNG icons, registered service worker, offline message, no API interception and only generic offline page cached. Mobile-sized browser checked leave calendar and manager check-in, break, checkout using simulated camera and location.

## Environment / security maintenance

Node v24.24.0; MongoDB Community 7.0.24 ran locally on loopback in temporary scratch databases. The test harness created and dropped only random test databases; no URI or secrets from the supplied .env were used. Chromium headless browser was run against the actual built SPA and local API, with synthetic accounts and simulated geolocation and camera. The password-recovery feature introduced additive credential-version fields: pre-upgrade JWTs are deliberately invalidated, so users sign in again.

The initial npm audit flagged critical MongoDB-driver/Mongoose issues and high-severity Sharp image-library issues. Updated Mongoose to 9.13.6 (MongoDB driver 7.9 series) and Sharp to 0.35.6; Node >=20.19 is retained. Updated deprecated Mongoose return-document options, refreshed the lockfile, and reran the regression suite and browser checks. All audits reported zero advisories at the time of inspection. This is not a guarantee against undiscovered vulnerabilities.

## Deployment limits (not verified)

Physical Android and iOS camera/GPS accuracy, OS-level PWA installation, production hosting/DNS/TLS, uptime of the auto-checkout process, actual customer data, full load testing for 500 users, payroll/legal policy compliance, and full independent security penetration testing are not certified. The user is responsible for final device validation and a backup/test copy of the production database. Set the actual normal shift end, verified store coordinates, production secrets and DEMO_SEED=false. Do not seed a live database.

No GitHub push, no production deployment, no changes to the original ZIP. The final package intentionally excludes .env, .git, node_modules, build outputs and database files. Restore your own environment securely and install dependencies with npm ci. See README.md for instructions. Full test evidence is included in test-results.txt and file differences in CHANGE-INVENTORY.md.

Clean ZIP extraction: fresh npm ci, all 51 unit tests and production build passed.
