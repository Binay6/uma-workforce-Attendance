/**
 * FILE GUIDE: Pure business-rule functions: IST dates, shifts, geofencing, attendance-time invariants and
 * working minutes. Keep these independent of Express and MongoDB so tests can exercise edge
 * cases directly.
 */

// Pure, dependency-free business rules. Both controllers and automated tests
// use these functions; no database or browser state is required here.
export const RADIUS = 150;
export const GPS_ACCURACY_LIMIT = 160;
export const SHIFT_START = '10:00';
export const DAILY_BREAK_LIMIT = 2;
export const RETENTION_DAYS = 45;
export const DAY_MS = 86400000;
export const LOCATION_FRESH_MS = 120000;
export const IST = 'Asia/Kolkata';
export const CLASSIFICATIONS = Object.freeze(['present', 'late', 'half-day', 'leave']);

/** Group an absolute UTC instant under its Indian business date (YYYY-MM-DD). */
export function dayKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** Parse explicit ISO timestamps only. Reject null, date-only values, malformed
 * dates and machine-local times: JavaScript otherwise silently normalizes some. */
export function parseInstant(value) {
  if (typeof value !== 'string') return null;
  const match =
    /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(
      value,
    );
  if (!match || !validDate(match[1])) return null;
  const date = new Date(value);
  return Number.isFinite(+date) ? date : null;
}

export function coordinates(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

/** Haversine distance, in metres. A clamp avoids floating-point domain errors. */
export function distanceMeters(lat1, lng1, lat2, lng2) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLng = radians(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}

export function findStore(stores, lat, lng) {
  if (!coordinates(lat, lng)) return null;
  return (
    stores
      .filter((store) => store.active !== false && coordinates(store.lat, store.lng))
      .map((store) => ({ store, distance: distanceMeters(lat, lng, store.lat, store.lng) }))
      .filter((match) => match.distance <= RADIUS)
      // Compare the unrounded distance. A stable code/ID tie-break prevents an
      // arbitrary store choice if two configured locations are exactly equal.
      .sort(
        (a, b) =>
          a.distance - b.distance ||
          String(a.store.code ?? a.store._id ?? '').localeCompare(
            String(b.store.code ?? b.store._id ?? ''),
          ),
      )[0] ?? null
  );
}

export function validClock(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function shiftActive(shift, now = new Date()) {
  if (!validClock(shift?.start) || !validClock(shift?.end) || shift.start === shift.end)
    return false;
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  // End is exclusive; a shift such as 22:00–06:00 crosses midnight.
  return shift.start < shift.end
    ? clock >= shift.start && clock < shift.end
    : clock >= shift.start || clock < shift.end;
}

export function canStartBreak(breaks, maxBreaks) {
  return Number.isInteger(maxBreaks) && breaks.length < maxBreaks && !breaks.some((b) => !b.end);
}

/** Validate timestamps and all recorded break intervals as one invariant. This
 * prevents correcting one field in a way that makes another field impossible. */
export function validAttendanceTimes(checkIn, checkOut, breaks = [], now = new Date()) {
  if (!(checkIn instanceof Date) || !Number.isFinite(+checkIn) || checkIn > now) return false;
  if (
    checkOut != null &&
    (!(checkOut instanceof Date) ||
      !Number.isFinite(+checkOut) ||
      checkOut <= checkIn ||
      checkOut > now)
  )
    return false;
  const lastAllowed = checkOut ?? now;
  let previousEnd = checkIn;
  for (let index = 0; index < breaks.length; index++) {
    const { start, end } = breaks[index];
    if (
      !(start instanceof Date) ||
      !Number.isFinite(+start) ||
      start < previousEnd ||
      start > lastAllowed
    )
      return false;
    if (end == null) {
      if (checkOut || index !== breaks.length - 1) return false;
    } else {
      if (!(end instanceof Date) || !Number.isFinite(+end) || end < start || end > lastAllowed)
        return false;
      previousEnd = end;
    }
  }
  return true;
}

export function csvCell(value) {
  let text = String(value ?? '');
  // Spreadsheet formula injection is possible even inside CSV quotes. Prefix
  // potentially executable cells with an apostrophe before escaping quotes.
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function workedMinutes(attendance) {
  if (!attendance.checkOut) return '';
  const elapsed = (new Date(attendance.checkOut) - new Date(attendance.checkIn)) / 60000;
  const breaks = attendance.breaks.reduce(
    (sum, b) => sum + (b.end ? (new Date(b.end) - new Date(b.start)) / 60000 : 0),
    0,
  );
  return Math.max(0, Math.round(elapsed - breaks));
}

/** Business-day cutoff is 23:59 IST, independent of server timezone. */
export const dailyCutoff = day => new Date(`${day}T23:59:00+05:30`);
/** Record late arrival independently of half-day decisions. */
export function isLate(checkIn) {
  if (!checkIn) return false;
  const instant = new Date(checkIn);
  return Number.isFinite(+instant) && instant > new Date(`${dayKey(instant)}T10:10:00+05:30`);
}
export function breakMinutes(breaks = []) {
  return Math.max(0, Math.round(breaks.reduce((sum,b) =>
    sum + (b.end ? (new Date(b.end)-new Date(b.start))/60000 : 0),0)));
}

/** Accuracy and measured distance are separate checks. */
export const validGpsAccuracy = accuracy =>
  typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= GPS_ACCURACY_LIMIT;
/** New corrections cannot create overnight or post-cutoff attendance. */
export function withinBusinessDay(checkIn, checkOut, breaks = []) {
  const cutoff = dailyCutoff(dayKey(checkIn));
  return checkIn < cutoff && (!checkOut || checkOut <= cutoff) &&
    breaks.every(b => b.start <= cutoff && (!b.end || b.end <= cutoff));
}
/** Use actual timestamps for lateness; half-day remains an independent classification. */
export const attendanceClassification = (classification, checkIn) =>
  ['present', 'late'].includes(classification) ? (isLate(checkIn) ? 'late' : 'present') : classification;
