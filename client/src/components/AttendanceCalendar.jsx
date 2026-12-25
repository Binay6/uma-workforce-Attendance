/**
 * FILE GUIDE: Read-only month view. The backend owns attendance status; the React component selects a
 * month/employee, draws the grid and shows day details. Never classify attendance from a
 * browser-side guess.
 */

import React, { useEffect, useState } from 'react';
import { today, time } from '../api.js';
import { useLoad } from '../hooks/useLoad.js';
import {
  monthName,
  monthsForQuarter,
  moveMonth,
  quarterFor,
  summarizeDays,
  holidayLabel,
} from '../utils/calendar.js';
import { Empty, Notice, Panel } from './ui.jsx';

// Keep labels separate from status keys: backend rules do not depend on UI colours.
const LABELS = {
  present: 'Present',
  late: 'Late',
  'half-day': 'Half-day',
  leave: 'Approved leave',
  absent: 'Absent',
  holiday: 'Holiday',
  pending: 'Not yet marked',
  future: 'Upcoming',
  unknown: 'Not determined',
};
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Counts use the same projected days as the grid, so monthly and quarterly totals agree. */
function CalendarTotals({ title, days }) {
  const totals = summarizeDays(days, today());
  const labels = {
    elapsed: 'Dates through today',
    attended: 'Attended (incl. late)',
    halfDay: 'Half-day',
    late: 'Late (overlapping)',
    leave: 'Approved leave (incl. upcoming)',
    absent: 'Absent',
    holiday: 'Holiday',
    pending: 'Pending',
    unknown: 'Not applicable / unknown',
  };
  return (
    <section className="calendar-summary" aria-label={title}>
      <h4>{title}</h4>
      <div className="calendar-totals">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <strong>{totals[key]}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** One monthly calendar for employees, managers and admins. The existing register remains intact. */
export function AttendanceCalendar({ call, me, revision }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [employeeId, setEmployeeId] = useState('');
  const [selectedDay, setSelectedDay] = useState(null);
  const isEmployee = me.role === 'employee';
  // The server scopes this directory and independently authorizes every calendar request.
  const users = useLoad(call, isEmployee ? null : '/users');
  //const employees = users.data.filter((user) => user.role === 'employee');
  const employees = [
  ...(me.role === 'manager' ? [me] : []),

  ...users.data.filter(user =>
    user.role === 'employee' ||
    (me.role === 'admin' && user.role === 'manager')
  )
];
  
  const chosen = isEmployee
    ? me._id
    : employees.some((user) => user._id === employeeId)
      ? employeeId
      : employees[0]?._id;
  const quarter = quarterFor(month);
  const months = monthsForQuarter(quarter);
  // Offer recent years in the dropdown; arrow navigation can still reach older records.
  const currentYear = Number(today().slice(0, 4));
  const years = [
    ...new Set([
      currentYear + 1,
      currentYear,
      currentYear - 1,
      currentYear - 2,
      currentYear - 3,
      Number(month.slice(0, 4)),
    ]),
  ].sort((a, b) => b - a);
  const quarterOptions = years.flatMap((year) =>
    [4, 3, 2, 1].map((number) => `${year}-Q${number}`),
  );
  const resource = useLoad(
    call,
    chosen
      ? `/attendance/calendar?quarter=${encodeURIComponent(quarter)}${isEmployee ? '' : `&employee=${encodeURIComponent(chosen)}`}`
      : null,
  );
  const monthRows = resource.data.filter((day) => day.day.startsWith(month));
  const selected = monthRows.find((day) => day.day === selectedDay);
  const blanks = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  const monthLabel = monthName(month);
  const totals = summarizeDays(monthRows, today());
  const counts = { present: totals.attended, late: totals.late, 'half-day': totals.halfDay, leave: totals.leave, absent: totals.absent, holiday: totals.holiday };
  const clock = value => value ? new Date(value).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '—';
  // Refresh while the screen is visible; never change records from this read-only view.
  useEffect(() => {
    if (!chosen) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') resource.reload();
    };
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [chosen, resource.reload]);

  // Manager edits notify this view immediately, without waiting for the periodic refresh.
  useEffect(() => {
    if (revision > 0) resource.reload();
  }, [revision, resource.reload]);

  function changeMonth(next) {
    if (!/^\d{4}-\d{2}$/.test(next) || next < '1900-01' || next > '9998-12') return;
    setMonth(next);
    setSelectedDay(null);
  }

  return (
    <Panel
      title="Monthly attendance"
      subtitle="Select a date to see its attendance details. All dates follow IST."
    >
      {!isEmployee && (
        <label>
          Employee
          <select
            value={chosen ?? ''}
            onChange={(event) => {
              setEmployeeId(event.target.value);
              setSelectedDay(null);
            }}
          >
            {!employees.length && <option value="">No employees available</option>}
            {employees.map((user) => (
              <option key={user._id} value={user._id}>
                {user.employeeId} — {user.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="calendar-periods formrow">
        <label>
          Calendar quarter
          <select
            value={quarter}
            onChange={(event) => changeMonth(monthsForQuarter(event.target.value)[0])}
          >
            {quarterOptions.map((value) => {
              const period = monthsForQuarter(value);
              const start = monthName(period[0]).split(' ')[0];
              const end = monthName(period[2]).split(' ')[0];
              return (
                <option key={value} value={value}>
                  {value} ({start}–{end})
                </option>
              );
            })}
          </select>
        </label>
        <label>
          Month
          <select value={month} onChange={(event) => changeMonth(event.target.value)}>
            {months.map((value) => (
              <option key={value} value={value}>
                {monthName(value)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="calendar-toolbar">
        <button
          type="button"
          className="secondary"
          aria-label="Previous month"
          onClick={() => changeMonth(moveMonth(month, -1))}
        >
          ‹
        </button>
        <h3 aria-live="polite">{monthLabel}</h3>
        <button
          type="button"
          className="secondary"
          aria-label="Next month"
          onClick={() => changeMonth(moveMonth(month, 1))}
        >
          ›
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => changeMonth(today().slice(0, 7))}
        >
          This month
        </button>
        <button type="button" className="secondary" disabled={!chosen} onClick={resource.reload}>
          Refresh
        </button>
      </div>
      <Notice
        message={
          resource.error || users.error
            ? { error: true, text: resource.error || users.error }
            : null
        }
      />
      {!resource.loaded || resource.error ? (
        <Empty>
          {resource.error
            ? 'Calendar unavailable. Refresh to retry.'
            : chosen
              ? 'Loading attendance calendar…'
              : 'Choose an employee.'}
        </Empty>
      ) : (
        <>
         
          <div className="calendar-grid" aria-label={`Attendance for ${monthLabel}`}>
            {WEEKDAYS.map((day) => (
              <div className="calendar-weekday" key={day}>
                {day}
              </div>
            ))}
            {Array.from({ length: blanks }, (_, index) => (
              <div key={`blank-${index}`} aria-hidden="true" />
            ))}
            {monthRows.map((day) => (
              <button
                type="button"
                key={day.day}
                className={`calendar-day calendar-${day.status}`}
                aria-pressed={selectedDay === day.day}
                aria-label={`${day.day}: ${LABELS[day.status]}${day.holiday ? ` · ${holidayLabel(day)}` : ''}`}
                onClick={() => setSelectedDay(day.day)}
              >
                <strong>{Number(day.day.slice(-2))}</strong>
                <span>{LABELS[day.status] ?? 'Not determined'}{day.late && day.status !== 'late' ? ' · Late' : ''}</span>
                {day.holiday && <span className="calendar-holiday-marker">{holidayLabel(day)}</span>}
                {day.attendance && <div className="calendar-times"><span>In {clock(day.attendance.checkIn)}</span><span>Out {clock(day.attendance.checkOut)}{day.attendance.checkoutType === 'automatic' ? ' Auto' : ''}</span></div>}
              </button>
            ))}
          </div>
          <div className="calendar-legend" aria-label="Calendar status legend">
            {Object.entries(LABELS).map(([status, label]) => (
              <span className={`calendar-${status}`} key={status}>
                {label}{counts[status] !== undefined ? `: ${counts[status]}` : ''}
              </span>
            ))}
          </div>
             <CalendarTotals title={`${quarter} summary`} days={resource.data} />
          <CalendarTotals title={`${monthLabel} summary`} days={monthRows} />

          <p className="muted">
            Completed eligible days without attendance or approved leave become Absent, except holidays. Published holidays are visible ahead of time but only elapsed eligible holidays are counted. Approved future leave is included. Late is an overlapping count. Automatic checkout hours require review.
          </p>
          {selected && (
            <div className="editor" aria-live="polite">
              <h3>
                {selected.day} — {LABELS[selected.status]}
              </h3>
              {selected.holiday && <p>{selected.holiday}</p>}
              {selected.attendance ? (
                <dl className="detail">
                  <dt>Check-in</dt>
                  <dd>{time(selected.attendance.checkIn)}</dd>
                  <dt>Check-out</dt>
                  <dd>{time(selected.attendance.checkOut)} {selected.attendance.checkoutType === 'automatic' ? '(Automatic · review required)' : ''}</dd>
                  <dt>Total break</dt><dd>{selected.attendance.breakMinutes} min</dd>
                  <dt>Breaks</dt>
                  <dd>
                    {selected.attendance.breaks.length
                      ? selected.attendance.breaks.map((item, index) => (
                          <div key={index}>
                            {time(item.start)} – {item.end ? time(item.end) : 'Ongoing'} {item.end ? `(${Math.round((new Date(item.end)-new Date(item.start))/60000)} min)` : ''} {item.autoClosed ? 'System closed' : ''}
                          </div>
                        ))
                      : 'None'}
                  </dd>
                  <dt>Working time</dt>
                  <dd>
                    {selected.attendance.workedMinutes === null
                      ? 'Not finalized'
                      : `${Math.floor(selected.attendance.workedMinutes / 60)}h ${selected.attendance.workedMinutes % 60}m`}
                  </dd>
                </dl>
              ) : (
                <p>No attendance record for this date.</p>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
