/** Pure rules for a larger disposable demo dataset. Never use these fixtures as real attendance. */
import { DAY_MS, dayKey, dailyCutoff, validDate } from '../rules.js';
import { monthDays } from './calendarRules.js';

export const DEMO_DB = /^uma_workforce_v132_demo(?:_[a-z0-9_]+)?$/;
export const DEFAULT_DEMO_FROM = '2026-11-01';
export const DEMO_PASSWORD = 'UmaDemo@123';
export const demoDatabaseName = uri => {
  const match = typeof uri === 'string' && uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/?#]+)(?:\?[^#]*)?$/);
  return match && DEMO_DB.test(match[1]) ? match[1] : null;
};

export function validateDemoSeedConfig(env, now = new Date()) {
  if (env.DEMO_SEED !== 'true' || env.NODE_ENV === 'production')
    throw Error('Workforce demo seed requires DEMO_SEED=true and a non-production environment.');
  const dbName = demoDatabaseName(env.MONGO_URI);
  if (!dbName) throw Error('Use a separate database named uma_workforce_v132_demo (or that name with a demo suffix).');
  const from = env.DEMO_HISTORY_FROM || DEFAULT_DEMO_FROM;
  const today = dayKey(now);
  if (!validDate(from) || from > today || (Date.parse(today) - Date.parse(from)) / DAY_MS > 365)
    throw Error('Choose a demo history start date no more than 366 inclusive days through today.');
  return { dbName, from, today };
}

export const demoStores = [
  {code:'D132S001', name:'Demo Workforce Store 1',lat:22.5726,lng:88.3639},
  {code:'D132S002', name:'Demo Workforce Store 2',lat:22.585,lng:88.42},
  {code:'D132S003', name:'Demo Workforce Store 3',lat:22.62,lng:88.39},
];

export function workforceAccounts() {
  const managers = Array.from({length:3}, (_, i) => ({
    employeeId:'DEMOMGR'+String(i+1).padStart(3,'0'), name:'Demo Manager '+(i+1),
    role:'manager', storeIndex:i, payrollType:'payroll', designation:'Demo manager', index:50+i,
  }));
  const employees = Array.from({length:50}, (_, i) => ({
    employeeId:'DEMOEMP'+String(i+1).padStart(3,'0'), name:'Demo Employee '+(i+1),
    role:'employee', storeIndex:i%3, payrollType:(i+1)%5===0?'non-payroll':'payroll',
    designation:'Demo associate', index:i,
  }));
  return [{employeeId:'DEMOADMIN',name:'Demo Administrator',role:'admin'}, ...managers, ...employees];
}

const instant = (day, clock) => new Date(day+'T'+clock+':00+05:30');

/** Stable varied history. Absence deliberately has no attendance document. A future
 * holiday is published in the last month, but no attendance/leave is generated in the future. */
export function workforceDemoPlan(from, now = new Date()) {
  const today=dayKey(now);
  if (!validDate(from) || from>today || (Date.parse(today)-Date.parse(from))/DAY_MS>365)
    throw Error('Invalid demo date range.');
  const length=Math.round((Date.parse(today)-Date.parse(from))/DAY_MS)+1;
  const days=Array.from({length},(_,i)=>new Date(Date.parse(from)+i*DAY_MS).toISOString().slice(0,10));
  const months=[...new Set(days.map(day=>day.slice(0,7)))];
  const holidays=months.flatMap(month=>monthDays(month)
    .filter(day=>day>=from && ['05','25'].includes(day.slice(-2)))
    .map(day=>({day,name:'Demo company holiday '+day})));
  const holidayDays=new Set(holidays.map(x=>x.day));
  const histories=workforceAccounts().filter(x=>x.role!=='admin').map(account=>({
    ...account,
    days:days.map((day,i)=>{
      if(holidayDays.has(day)) return {day,status:'holiday'};
      // Keep dedicated live-test accounts free today. They still have past history.
      if(day===today && ['DEMOEMP050','DEMOMGR003'].includes(account.employeeId))
        return {day,status: now>=dailyCutoff(day)?'absent':'pending'};
      const slot=(account.index*7+i*13+Math.floor(i/7)*3)%20;
      const status=slot<11?'present':slot<14?'late':slot<16?'absent':slot<18?'leave':'half-day';
      if(status==='absent') return {day,status:now>=dailyCutoff(day)?'absent':'pending'};
      if(status==='leave'){
        const reviewedAt=instant(day,'08:00');
        return reviewedAt<=now?{day,status,reviewedAt}:{day,status:'pending'};
      }
      const late=status==='late'||(status==='half-day'&&slot===19);
      const checkIn=instant(day,late?'10:25':'10:00');
      const checkOut=instant(day,status==='half-day'?'14:30':'19:00');
      // Do not invent future timestamps or open sessions. An unfinished demo day is pending.
      if(checkOut>now) return {day,status:'pending'};
      const breaks=status==='half-day'?[]:[{start:instant(day,'13:00'),end:instant(day,'13:30')}];
      return {day,status,checkIn,checkOut,breaks,late,reviewedAt:checkOut};
    })
  }));
  return {from,today,holidays,histories};
}
