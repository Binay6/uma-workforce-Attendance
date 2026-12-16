/**
 * FILE GUIDE: Server runtime configuration and capability rules. Environment variables control security-
 * sensitive behavior. Never place real secrets or demo production credentials in committed
 * source files.
 */

/** Fail early for incomplete or obviously unsafe production configuration. */
export function validateConfig() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw Error('Set MONGO_URI and a JWT_SECRET of at least 32 characters in server/.env');
  }
  if (
    process.env.NODE_ENV === 'production' &&
    (process.env.DEMO_SEED !== 'false' || process.env.JWT_SECRET.includes('local-demo'))
  ) {
    throw Error('Use a new secret and explicitly set DEMO_SEED=false before production.');
  }
}

/** The confirmed requirement is admin monitoring. Manager visibility requires
 * an explicit client-approved opt-in; demo accounts are not permission policy. */
export function canMonitorLocations(role) {
  return role === 'admin' || (role === 'manager' && process.env.ALLOW_MANAGER_LOCATION === 'true');
}
