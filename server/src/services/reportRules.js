/** Pure report projection. The calendar is the single source of daily status and timing. */
import { buildCalendar } from './calendarRules.js';
import { DAY_MS, dayKey, validDate } from '../rules.js';
import { fail } from '../utils/errors.js';

export const REPORT_TYPES = ['consolidated', 'payroll', 'store'];
export const MAX_REPORT_ROWS = 50000;

export function reportDays(from, to, now = new Date()) {
  if (!validDate(from) || !validDate(to) || from > to || to > dayKey(now))
    fail(400, 'Choose a valid report date range ending today or earlier.');
  const length = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  if (length > 366) fail(400, 'Choose at most 366 dates.');
  return Array.from({ length }, (_, index) =>
    new Date(Date.parse(from) + index * DAY_MS).toISOString().slice(0, 10));
}

export function reportEmployeeFilter(user, query, parseId) {
  if (!['admin', 'manager'].includes(user.role)) fail(403, 'Staff access required.');
  const type = query.type ?? 'consolidated';
  if (!REPORT_TYPES.includes(type)) fail(400, 'Invalid report type.');
  //const filter = { role: 'employee', status: { $in: ['active', 'disabled'] } };
  const filter = {
    role: { $in: ['employee', 'manager'] },
    status: { $in: ['active', 'disabled'] },
  };
  
  if (query.payrollType !== undefined && query.payrollType !== '') {
    if (!['payroll', 'non-payroll'].includes(query.payrollType)) fail(400, 'Invalid payroll type.');
    filter.payrollType = query.payrollType;
  }
  if (query.store !== undefined && query.store !== '') filter.store = parseId(query.store, 'store');
  if (user.role === 'manager') {
    if (!user.store || (filter.store && String(filter.store) !== String(user.store)))
      fail(403, 'Store is outside your assigned scope.');
    filter.store = user.store;
    filter.$or = [{ role: 'employee' }, { _id: user._id }];
  }
  if (type === 'store' && !filter.store) fail(400, 'Choose an assigned store.');
  return { type, filter };
}

function group(rows) {
  const map = new Map();
  for (const row of rows) {
    const key = String(row.employee);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}
const label = { present: 'Full day', late: 'Full day / late', 'half-day': 'Half day',
  leave: 'Approved leave', absent: 'Absent', holiday: 'Holiday', pending: 'Pending' };
const localTime = new Intl.DateTimeFormat('en-GB', { timeZone:'Asia/Kolkata',
  year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' });
const time = value => {
  if (!value) return '';
  const parts = Object.fromEntries(localTime.formatToParts(new Date(value)).map(x => [x.type,x.value]));
  return parts.year+'-'+parts.month+'-'+parts.day+' '+parts.hour+':'+parts.minute+':'+parts.second;
};
const duration = b => b?.end ? Math.max(0,Math.round((new Date(b.end)-new Date(b.start))/60000)) : null;

export const DETAIL_HEADERS = ['Date','Employee ID','Name','Payroll type','Assigned store',
  'Check-in store','Check-out store','Attendance status','Late','Check-in (IST)','Check-out (IST)',
  'Checkout type','Review needed','Break 1 start (IST)','Break 1 end (IST)','Break 1 minutes',
  'Break 2 start (IST)','Break 2 end (IST)','Break 2 minutes','Total break minutes','Net hours'];
export const SUMMARY_HEADERS = ['Employee ID','Name','Payroll type','Assigned store',
  'Full days','Half days','Late (overlapping)','Approved leave','Absent days','Holidays','Pending days'];

export function buildReport({type, days, employees, attendance, requests, holidays, now = new Date()}) {
  if (employees.length * days.length > MAX_REPORT_ROWS) fail(400, 'Choose a shorter range or filter by store.');
  const attendanceGroups = group(attendance), requestGroups = group(requests), rows = [];
  for (const employee of employees) {
    const key = String(employee._id), records = attendanceGroups.get(key) ?? [];
    const rawByDay = new Map(records.map(record => [record.day,record]));
    const calendar = buildCalendar({ days, attendance: records, requests: requestGroups.get(key) ?? [],
      holidays, employee, now });
    const eligible = calendar.filter(x => !['unknown','future'].includes(x.status));
    if (!eligible.length) continue;
    const identity = [employee.employeeId,employee.name,employee.payrollType ?? 'Unknown',employee.store?.name ?? 'Unassigned'];
    if (type === 'payroll') {
      const count = status => eligible.filter(x => x.status === status).length;
      rows.push([...identity, count('present') + count('late'), count('half-day'),
        eligible.filter(x => x.late).length, count('leave'), count('absent'), count('holiday'), count('pending')]);
      continue;
    }
    for (const entry of eligible) {
      const record = rawByDay.get(entry.day), a = entry.attendance, b1 = a?.breaks[0], b2 = a?.breaks[1];
      // A historical store snapshot is preferred over the current name of the actual in/out store.
      rows.push([entry.day,...identity,
        record?.inStoreSnapshot?.name ?? record?.inStore?.name ?? '',
        record?.outStoreSnapshot?.name ?? record?.outStore?.name ?? '',
        label[entry.status] ?? entry.status, entry.late ? 'Yes' : 'No',
        time(a?.checkIn),time(a?.checkOut),a?.checkoutType ?? '',
        a?.needsReview || a?.breaks.some(b => b.autoClosed) ? 'Yes' : '',
        time(b1?.start),time(b1?.end),duration(b1),
        time(b2?.start),time(b2?.end),duration(b2),
        a ? a.breakMinutes : null,
        a?.workedMinutes !== null && a?.workedMinutes !== undefined ? Number((a.workedMinutes/60).toFixed(2)) : null]);
    }
  }
  return { headers: type === 'payroll' ? SUMMARY_HEADERS : DETAIL_HEADERS, rows };
}
