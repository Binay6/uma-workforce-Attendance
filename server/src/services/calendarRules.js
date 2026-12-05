/**
 * FILE GUIDE: Pure monthly calendar logic. Combine real attendance, approved leave/week-offs, configured
 * holidays and expected shift times without writing records. Test precedence and overnight
 * boundaries here.
 */

import { dayKey, validClock, validDate, workedMinutes } from '../rules.js';

/** Return all business-date strings in the requested month, without device timezone conversion. */
export function monthDays(month) {
  if (
    typeof month !== 'string' ||
    !/^\d{4}-\d{2}$/.test(month) ||
    month < '1900-01' ||
    month > '9998-12' ||
    !validDate(`${month}-01`)
  )
    return null;
  const dates = [];
  for (
    const date = new Date(`${month}-01T00:00:00Z`);
    date.toISOString().slice(0, 7) === month;
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}

/** Calendar quarters are three complete months, not a rolling 90-day window. */
export function quarterDays(quarter) {
  if (typeof quarter !== 'string' || !/^\d{4}-Q[1-4]$/.test(quarter)) return null;
  const [year, number] = quarter.split('-Q');
  const months = Array.from({ length: 3 }, (_, i) =>
    monthDays(`${year}-${String((Number(number) - 1) * 3 + i + 1).padStart(2, '0')}`),
  );
  return months.every(Boolean) ? months.flat() : null;
}

/** An overnight shift ends on the next IST business date, not at midnight. */
export function shiftEnd(day, shift) {
  if (!validClock(shift?.start) || !validClock(shift?.end) || shift.start === shift.end)
    return null;
  const end = new Date(`${day}T${shift.end}:00+05:30`);
  if (shift.end < shift.start) end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

/** The calendar is a projection, not a writer: no attendance documents are created or changed here.
 * Real attendance wins over schedule exceptions. Only an explicitly classified absence is final;
 * missing attendance after an expected shift is flagged separately for manager review.
 */
export function buildCalendar({
  days,
  attendance,
  requests,
  holidays,
  employee,
  now = new Date(),
}) {
  const records = new Map(attendance.map((record) => [record.day, record]));
  const holidayByDay = new Map(holidays.map((holiday) => [holiday.day, holiday]));
  const today = dayKey(now);
  return days.map((day) => {
    const record = records.get(day);
    const holiday = holidayByDay.get(day);
    const approved = requests.filter(
      (request) => request.status === 'approved' && request.from <= day && request.to >= day,
    );
    const leave = approved.some((request) => request.kind === 'leave');
    const off =
      approved.some((request) => request.kind === 'week-off') ||
      (employee.weekOffs ?? []).includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    const end = shiftEnd(day, employee.shift);
    const beforeAccount = employee.createdAt && day < dayKey(new Date(employee.createdAt));
    // Precedence matters: real attendance must not disappear just because a holiday or leave overlaps it.
    let status;
    if (record) status = record.classification;
    else if (beforeAccount) status = 'unknown';
    else if (leave) status = 'leave';
    else if (holiday) status = 'holiday';
    else if (off) status = 'week-off';
    else if (day > today) status = 'future';
    else if (!end || employee.status !== 'active') status = 'unknown';
    // Compare absolute instants so an overnight shift is never marked missing at midnight.
    else if (now < end) status = 'pending';
    else status = 'missing';
    // Do not expose selfie bytes, GPS coordinates or manager notes in the summary response.
    return {
      day,
      status,
      holiday: holiday?.name ?? null,
      attendance: record
        ? {
            checkIn: record.checkIn,
            checkOut: record.checkOut ?? null,
            active: record.active,
            breaks: (record.breaks ?? []).map(({ start, end }) => ({ start, end: end ?? null })),
            workedMinutes: record.checkOut ? workedMinutes(record) : null,
          }
        : null,
    };
  });
}
