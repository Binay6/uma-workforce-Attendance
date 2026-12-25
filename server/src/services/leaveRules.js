/** The request range remains intact for audit. Only non-holiday dates count as leave. */
import { DAY_MS } from '../rules.js';

export const isLeave = kind => ['leave', 'week-off'].includes(kind);

export function countLeaveDays(from, to, holidays) {
  const total = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  const excluded = new Set(holidays.filter(({ day }) => day >= from && day <= to).map(({ day }) => day));
  return Math.max(0, total - excluded.size);
}
