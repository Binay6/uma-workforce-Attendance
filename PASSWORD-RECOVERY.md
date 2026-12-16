# Uma Workforce v1.3 — password recovery
This change is additive and does not change attendance/calendar, GPS rules, approval logic or employee master data.

## Workflows
- Any signed-in role: open **Change password**, enter current password, new password and confirmation, then sign in again.
- Forgotten password: the login screen directs the employee to their assigned manager or administrator. After verifying the employee's identity, staff selects **Employees → Reset password**, enters their own password and a unique temporary password twice, and shares the temporary password privately.
- A manager may reset active employees in the manager's assigned store only; an administrator may reset active employee/manager accounts across stores. Staff cannot reset admin accounts. Pending/disabled accounts stay pending/disabled. No public self-service OTP is added.
- The employee signs in with the temporary password within 24 hours, then must choose a personal password before using protected features. A forgotten or expired temporary password needs another staff reset.

## Code path
1. `client/src/pages/ChangePassword.jsx`: own-password form.
2. `client/src/pages/Employees.jsx`: staff reset form; `Login.jsx`: recovery instructions.
3. `client/src/App.jsx`: all-role navigation, forced change screen and return to login.
4. `server/src/routes/authRoutes.js`: POST /api/auth/change-password.
5. `server/src/routes/usersRoutes.js`: POST /api/users/:id/reset-password.
6. `server/src/controllers/passwordController.js`: reauthenticate the caller, authorize the target, validate length, bcrypt-hash at cost 12, increment session version and audit the action.
7. `server/src/models/User.js`: password version, temporary status and expiry. Existing accounts work with default version 0, no destructive data migration or reseeding needed.
8. `server/src/security.js`: enforce session version and restrict temporary-password sessions to profile and password change. `authController.js`: stop expired temporary logins. `authRateLimit.js`: throttle credential operations.

Passwords must be at least 12 characters and at most 72 UTF-8 bytes. Passwords are never returned or audited. Changing a password revokes prior sessions and clears the old live-location sample; already-open attendance remains open. Do not use shared temporary passwords; verify identity in person or via existing trusted contact, communicate privately, and avoid logs/chat history where possible. Use HTTPS in production.

## Test locally (use a disposable test database)
From the repository root after integrating the patch:
```powershell
npm ci
npm test
npm run build
$env:TEST_MONGO_URI = "mongodb://127.0.0.1:27017"
npm run test:integration
npm run dev
```
Do not run the seed script against your existing employee database. The integration tests create and drop uniquely named temporary databases. Run the UI smoke test on desktop and a phone: own change, wrong password, mismatch, manager assigned-store reset, cross-store rejection, admin reset, temporary expiry, forced personal change, original password rejection, old session rejection, and check attendance remains intact.
