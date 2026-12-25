/** Deterministic report projection and permission tests, independent of MongoDB. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { reportDays, reportEmployeeFilter, buildReport, SUMMARY_HEADERS } from '../src/services/reportRules.js';
import { workbook } from '../src/services/xlsxWriter.js';

const now = new Date('2026-12-08T12:00:00+05:30');
const employee = { _id:'e1', employeeId:'EMP001', name:'Example', status:'disabled',
  joiningDate:'2026-12-02', leavingDate:'2026-12-06', payrollType:'payroll', store:{name:'Assigned'} };
const instant = (day,time) => new Date(day+'T'+time+':00+05:30');
const data = {
  now, days:reportDays('2026-12-01','2026-12-07',now), employees:[employee],
  attendance:[
    {employee:'e1',day:'2026-12-02',classification:'late',lateArrival:true,
      checkIn:instant('2026-12-02','10:15'),checkOut:instant('2026-12-02','19:00'),
      breaks:[{start:instant('2026-12-02','13:00'),end:instant('2026-12-02','13:30')}],
      inStoreSnapshot:{name:'Actual'},outStore:{name:'Other'}},
    {employee:'e1',day:'2026-12-03',classification:'half-day',
      checkIn:instant('2026-12-03','10:00'),checkOut:instant('2026-12-03','13:00'),breaks:[]}
  ],
  requests:[{employee:'e1',kind:'leave',status:'approved',from:'2026-12-04',to:'2026-12-04'}],
  holidays:[{day:'2026-12-05',name:'Holiday'}],
};
test('all three reports share employment boundaries, day counts and recorded time', () => {
  const detail = buildReport({...data,type:'consolidated'});
  assert.equal(detail.rows.length,5);
  assert.equal(detail.rows[0][0],'2026-12-02');
  assert.equal(detail.rows.at(-1)[0],'2026-12-06');
  assert.equal(detail.rows[0][5],'Actual');
  assert.equal(detail.rows[0][6],'Other');
  assert.equal(detail.rows[0][15],30);
  assert.equal(detail.rows[0][20],8.25);
  assert.deepEqual(buildReport({...data,type:'store'}).rows,detail.rows);
  assert.deepEqual(buildReport({...data,type:'payroll'}).rows[0].slice(4),[1,1,1,1,1,1,0]);
});
test('unknown employment start preserves recorded attendance and approved leave', () => {
  const report = buildReport({
    ...data,
    type: 'consolidated',
    employees: [
      { ...employee, joiningDate: undefined }
    ]
  });

  assert.equal(report.rows.length, 3);

  assert.deepEqual(
    report.rows.map(row => row[0]),
    ['2026-12-02', '2026-12-03', '2026-12-04']
  );
});

test('scope and date limits enforced', () => {
  const id = x=>x;
  assert.equal(reportEmployeeFilter({role:'manager',store:'A'},{type:'store'},id).filter.store,'A');
  assert.throws(()=>reportEmployeeFilter({role:'manager',store:'A'},{store:'B'},id));
  assert.throws(()=>reportEmployeeFilter({role:'employee'},{},id));
  assert.throws(()=>reportEmployeeFilter({role:'admin'},{type:'store'},id));
  assert.throws(()=>reportDays('2026-12-01','2026-12-09',now));
  assert.throws(()=>reportDays('2020-01-01','2026-12-01',now));
});
test('Excel export is a bounded native ZIP/OOXML workbook', () => {
  const bytes = workbook(['Name','Hours'],[['=1+1',8.25]]);
  assert.equal(bytes.subarray(0,4).toString('hex'),'504b0304');
  assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50);
  assert.throws(()=>workbook([],[]));
});

test('payroll labels and mutually exclusive totals agree with details; late overlaps', () => {
  const payroll = buildReport({...data,type:'payroll'});
  assert.deepEqual(SUMMARY_HEADERS.slice(4), ['Full days','Half days','Late (overlapping)','Approved leave','Absent days','Holidays','Pending days']);
  assert.equal(payroll.rows[0].length, payroll.headers.length);
  const detail = buildReport({...data,type:'consolidated'});
  assert.equal(detail.rows.at(-1)[7], 'Absent');
  assert.equal(detail.rows[2][7], 'Approved leave');
  const [full, half, late, leave, absent, holiday, pending] = payroll.rows[0].slice(4);
  assert.equal(full + half + leave + absent + holiday + pending, detail.rows.length);
  assert.equal(late, 1);
  assert.equal(pending, 0);
  const updated = buildReport({...data,type:'payroll',holidays:[...data.holidays,{day:'2026-12-04',name:'New holiday'}]});
  assert.deepEqual(updated.rows[0].slice(4),[1,1,1,0,1,2,0]);
  assert.deepEqual(buildReport({...data,type:'payroll',holidays:[...data.holidays,{day:'2026-12-02',name:'Worked holiday'}]}).rows[0].slice(4),payroll.rows[0].slice(4));
});
