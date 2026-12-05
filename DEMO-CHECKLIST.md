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
| Leave approval | Assigned manager approves; employee schedule updates | Pending |
| Cross-store employee leave | Assigned manager remains approver | Pending |
| Attendance correction | Manager review and audit | Pending |
| Report | CSV downloads; selfie separately protected | Pending |
| Mobile test over HTTPS | Actual camera and GPS permission | Pending |
| Historical demo login HIST001 | Current month and quarter visible, November has sample history when seeded in December | Pending |
| Quarter/month selectors | Correct month grid, totals and 90–92 day calendar quarter | Pending |
| Future dates and overnight shift | No premature red missing status or final absence | Pending |
| Approved leave and configured holidays | Correct calendar and schedule labels, no attendance overwritten | Pending |
| Manager selects employee outside assigned store | API denies access | Pending |
| Android portrait/landscape | All screens usable; no page overflow; camera GPS over HTTPS | Pending |
| Repeat seed on disposable DB | Existing demo records not overwritten; no duplicate attendance | Pending |
