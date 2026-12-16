/**
 * FILE GUIDE: Small display helpers shared by forms and tables. Keeping these independent avoids
 * duplicating weekday labels or identifier handling.
 */

/** JavaScript weekday indexes run from Sunday (0) to Saturday (6), matching the database. */
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Normalize a populated MongoDB reference or a plain ObjectId string for form values. */
export const id = (v) => v?._id || v || '';
