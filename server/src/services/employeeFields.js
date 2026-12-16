/** Central validation for employee data. Never mass-assign untrusted request fields. */
import { fail } from '../utils/errors.js';
import { trim } from '../utils/input.js';
import { dayKey, validDate } from '../rules.js';

export function employeeFields(body, required = false, previous = {}) {
  const out = {};
  for (const key of ['name','gender','mobile','birthDate','joiningDate','designation','payrollType','leavingDate']) {
    if (body[key] === undefined) {
      if (required && key !== 'leavingDate') fail(400, key + ' is required.');
      continue;
    }
    if (key === 'leavingDate' && (body[key] === '' || body[key] === null)) {
      out[key] = null;
      continue;
    }
    const value = trim(body[key], 120);
    if (!value) fail(400, key + ' is required.');
    if (['birthDate','joiningDate','leavingDate'].includes(key) && !validDate(value)) fail(400, 'Invalid ' + key);
    if (key === 'birthDate' && value >= dayKey()) fail(400, 'Birth date must be in the past.');
    if (key === 'mobile' && !/^\+?[0-9]{10,15}$/.test(value)) fail(400, 'Enter a valid mobile number.');
    if (key === 'payrollType' && !['payroll','non-payroll'].includes(value)) fail(400, 'Invalid payroll type.');
    out[key] = value;
  }
  const combined = {...previous,...out};
  if (combined.joiningDate && combined.birthDate && combined.joiningDate <= combined.birthDate) fail(400,'Joining date must follow birth date.');
  if (combined.leavingDate && combined.joiningDate && combined.leavingDate < combined.joiningDate) fail(400,'Leaving date cannot precede joining date.');
  return out;
}
