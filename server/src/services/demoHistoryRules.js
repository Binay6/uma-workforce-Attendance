/** FILE GUIDE: Pure, deterministic sample history plan for local demonstrations only.
 * No current/future attendance, no selfie or invented GPS evidence. Keep database I/O in demoHistory.js. */
import { dayKey } from '../rules.js';
import { monthDays } from './calendarRules.js';

export function demoHistoryPlan(now = new Date()) {
  const today = dayKey(now);
  // Include the two preceding months and current month, including across year boundaries.
  const start = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  start.setUTCMonth(start.getUTCMonth() - 2);
  const first = start.toISOString().slice(0, 10);
  const days = [];
  for (let month = 0; month < 3; month++) {
    for (const day of monthDays(start.toISOString().slice(0, 7))) {
      if (day >= today) continue;
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const date = Number(day.slice(-2));
      // Dates are stable across reseeds. Holidays are samples, not a client's official list.
      const holiday = {
        '01-26': 'Republic Day',
        '08-15': 'Independence Day',
        '10-02': 'Gandhi Jayanti',
        '12-25': 'Christmas',
      }[day.slice(5)];
      const status = holiday
        ? 'holiday'
        : weekday === 0
          ? 'automatic-leave'
          : date === 10 || date === 11
            ? 'leave'
            : date === 18 || date === 24
              ? 'automatic-leave'
              : date === 20
                ? 'half-day'
                : date === 8
                  ? 'late'
                  : 'present';
      days.push({ day, status, holiday });
    }
    start.setUTCMonth(start.getUTCMonth() + 1);
  }
  return { first, days };
}
