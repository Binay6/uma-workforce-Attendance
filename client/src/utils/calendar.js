/** FILE GUIDE: Calendar navigation and totals. Dates are IST business-date strings;
 * the UI only groups server-classified days and never decides whether someone is absent. */

export function quarterFor(month) {
  return `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5, 7)) / 3)}`;
}

export function monthsForQuarter(quarter) {
  const [year, number] = quarter.split('-Q');
  return Array.from(
    { length: 3 },
    (_, index) => `${year}-${String((Number(number) - 1) * 3 + index + 1).padStart(2, '0')}`,
  );
}

export function moveMonth(month, delta) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function monthName(month) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

/** Include future approved leave, but not future holidays in elapsed totals.
 * Late is included in attended days; half-days are shown separately, not double-counted. */
export function summarizeDays(days, today) {
  const result = {
    elapsed: 0,
    attended: 0,
    late: 0,
    leave: 0,
    holiday: 0,
    halfDay: 0,
    pending: 0,
  };
  for (const { day, status, late } of days) {
    //if (day > today) continue;
    if (day > today) {
      if (status === 'leave') result.leave++;
      continue;
    }
    result.elapsed++;
    if (late ?? status === 'late') result.late++;
    if (status === 'present' || status === 'late') result.attended++;
    else if (['week-off', 'absent', 'missing'].includes(status)) result.leave++; // Legacy payload compatibility
    else if (status === 'half-day') result.halfDay++;
    else if (['leave', 'holiday'].includes(status)) result[status]++;
    else result.pending++;
  }
  return result;
}
