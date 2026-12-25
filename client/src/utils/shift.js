/**
 * FILE GUIDE: Frontend shift eligibility helper for foreground tracking. Interpret times in IST and
 * handle overnight shifts. The backend independently checks eligibility before accepting
 * location.
 */

/** UI-side eligibility only. The API repeats this check using server time.
 * Using IST avoids the device timezone changing office-hours monitoring. */
export function isShiftActive(shift, now = new Date()) {
  const valid = (value) => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!valid(shift?.start) || !valid(shift?.end) || shift.start === shift.end) return false;
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  return shift.start < shift.end
    ? clock >= shift.start && clock < shift.end
    : clock >= shift.start || clock < shift.end;
}
