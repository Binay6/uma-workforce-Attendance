/** Staff XLSX export: bounded data queries, no private personal or biometric fields. */
import { Attendance, Holiday, Request, User } from '../models.js';
import { dayKey } from '../rules.js';
import { fail } from '../security.js';
import { objectId } from '../utils/input.js';
import { buildReport, reportDays, reportEmployeeFilter, MAX_REPORT_ROWS } from '../services/reportRules.js';
import { workbook } from '../services/xlsxWriter.js';

export async function exportExcel(req, res) {
  const now = new Date(), today = dayKey(now);
  const days = reportDays(req.query.from ?? today.slice(0,7)+'-01', req.query.to ?? today, now);
  const { type, filter } = reportEmployeeFilter(req.user, req.query, objectId);
  const maxEmployees = Math.floor(MAX_REPORT_ROWS / days.length);
  const employees = await User.find(filter)
    .select('employeeId name payrollType store status joiningDate leavingDate')
    .populate('store', 'name code').sort('employeeId').limit(maxEmployees+1).lean();
  if (employees.length > maxEmployees) fail(400, 'Choose a shorter date range or filter by store.');
  const ids = employees.map(x => x._id), first = days[0], last = days.at(-1);
  const [attendance, requests, holidays] = await Promise.all([
    Attendance.find({ employee:{$in:ids},day:{$gte:first,$lte:last} })
      .select('employee day checkIn checkOut active classification breaks checkoutType needsReview lateArrival inStore outStore inStoreSnapshot.name outStoreSnapshot.name')
      .populate('inStore outStore','name').lean(),
    Request.find({ employee:{$in:ids},status:'approved',kind:{$in:['leave','week-off','half-day']},from:{$lte:last},to:{$gte:first} })
      .select('employee kind from to status').lean(),
    Holiday.find({ day:{$gte:first,$lte:last} }).select('day name').lean()
  ]);
  const { headers, rows } = buildReport({type,days,employees,attendance,requests,holidays,now});
  const filename = 'uma-' + type + '-' + first + '-to-' + last + '.xlsx';
  res.set('Cache-Control','no-store').attachment(filename)
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .send(workbook(headers,rows,type === 'payroll' ? 'Payroll summary' : 'Attendance detail'));
}
