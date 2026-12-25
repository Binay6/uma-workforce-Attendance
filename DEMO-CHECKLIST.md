# Demo verification checklist

Mark after testing on your own device. Test data only; do not share real employee selfies or credentials.

| Step | Expected result | Result |
|---|---|---|
| API health | JSON ok:true | Pending |
| Admin login | Dashboard, 10 demo stores | Pending |
| Manager login | Only assigned-store employees | Pending |
| Employee login | Own profile and attendance | Pending |
| Self-registration | Pending until admin assigns and activates | Pending |
| Configure demo store | Coordinates saved | Pending |
| Inside geofence + selfie | Check-in recorded | Pending |
| Outside geofence | Rejected | Pending |
| Repeat check-in | Rejected | Pending |
| Break start/end | Correct timestamps | Pending |
| Third break at limit 2 | Rejected | Pending |
| Authorized-store checkout | Check-out recorded | Pending |
| Location share while on shift | Staff sees fresh location | Pending |
| Hide employee tab | No further foreground updates | Pending |
| Leave approval | Assigned manager approves; employee calendar updates | Pending |
| Cross-store employee leave | Assigned manager remains approver | Pending |
| Attendance correction | Manager review and audit | Pending |
| Report | CSV downloads; selfie separately protected | Pending |
| Mobile test over HTTPS | Actual camera and GPS permission | Pending |
| Historical demo login HIST001 | Current month and quarter visible, November has sample history when seeded in December | Pending |
| Quarter/month selectors | Correct month grid, totals and 90–92 day calendar quarter | Pending |
| Future dates and overnight shift | No premature red absence before existing 23:59 IST cutoff | Pending |
| Approved leave and configured holidays | Correct calendar labels, no attendance overwritten | Pending |
| Manager selects employee outside assigned store | API denies access | Pending |
| Android portrait/landscape | All screens usable; no page overflow; camera GPS over HTTPS | Pending |
| Repeat seed on disposable DB | Existing demo records not overwritten; no duplicate attendance | Pending |

## v1.3.2 staging acceptance

- Verify absent versus approved leave in the calendar, payroll summary, detailed Excel and CSV.
- Verify the Schedule tab is absent for every role; admin common shift controls remain.
- Verify a future published holiday appears for employees in two stores, including one with an unknown joining date if present in the test data.
- Verify a holiday-only leave request is blocked, a mixed leave range excludes holidays, and approval rechecks new holidays.
- Verify retained half-day, camera/GPS, breaks and checkout on real test devices.
