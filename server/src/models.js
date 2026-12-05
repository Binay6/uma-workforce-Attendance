/**
 * FILE GUIDE: Compatibility exports for Mongoose models. Each model lives in its own file; preserve names
 * and field compatibility to avoid creating unintended collections.
 */

// Compatibility barrel: retain the existing public imports and Mongoose model
// names. MongoDB collection names and existing document fields remain intact.
export { Store } from './models/Store.js';
export { Shift } from './models/Shift.js';
export { User } from './models/User.js';
export { Attendance } from './models/Attendance.js';
export { Request } from './models/Request.js';

export { Holiday } from './models/Holiday.js';
