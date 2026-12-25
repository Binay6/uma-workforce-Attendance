# Uma Workforce v1.3.2 — attendance and payroll correction

Based on GitHub main commit `02114bda42fda8a6b7c9ca8ce7611ee693f6a839`. See [UPDATE_v1.3.2.md](UPDATE_v1.3.2.md) for the agreed changes, test evidence, compatibility decisions, and staging checklist. The following prior release notes are retained for history.

---

# Uma Workforce v1.3.1 — Final PWA release candidate

This release is based on the exact v1.3.0 project ZIP supplied on 17 December 2026, not on a separate GitHub branch. The original archive was not modified.

## Final agreed policies
- Same-store managers share employee visibility and approval authority with admin. Multiple managers may belong to one store. First valid decision wins. Managers' personal requests are admin-only; managers cannot review/correct their own records.
- Managers retain personal attendance (GPS + check-in selfie, two breaks, checkout, calendar and personal requests). Checkout and break-end require an authorized active store.
- 10:00 IST common shift start, strictly after 10:10:00 is late. Normal shift end must be configured by the admin. All daily attendance ends by 23:59 IST; restart catch-up closes overdue records.
- 150 m geofence; reject reported device accuracy above 160 m. Location alone cannot prove a person's identity or prevent device spoofing.
- No visible Week-off or Absent category: eligible missed completed days are Leave. Legacy week-off/absence records are kept and displayed as Leave; no automatic records are created for dates before joining, after leaving or unknown employment periods. Company holidays are not leave. Actual attendance evidence is retained.
- Half-day is approval/manual classification, not an automatic duration rule. Approved half-day without attendance appears as Half-day with no invented check-in/out.
- Month and quarter controls retained for all roles, calendar above summary on mobile; future approved leave counts in the same Leave counter, but future holidays do not count.
- Joining date is required for new/active employment and leaving date for deactivation; last day inclusive. The account is disabled, not deleted. Existing attendance, requests and audit trail remain. Open attendance must be resolved before disabling/change of store or role.
- Three native Excel reports retain original filtering and share calendar rules. Leave replaces week-off in totals. Reports end today or before, so future approved leave may not be in a report's selected range.
- Authenticated users can change password with the current password. Same-store managers and admins may reset employees; admin alone resets managers. Temporary password works for 24 hours and is entered in Old password after the forced recovery login. Old credentials immediately stop working; changing the password or resetting it revokes other sessions. Recovery is not available for disabled accounts; active admin recovery uses the private operator CLI.
- Installable PWA, secure-origin browser support. No offline attendance or sensitive data caching: the service worker stores only a generic offline page.

## Upgrade details
This is an additive schema update; existing user and attendance documents are retained. All pre-upgrade JWTs require a new sign-in because session credential versions are now checked. No mandatory individual manager-assignment migration. No automatic creation or removal of stores/users. Back up data and test with a database copy before any live deployment. See README and FINAL_VALIDATION.md.
