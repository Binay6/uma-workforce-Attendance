/**
 * FILE GUIDE: Monthly work schedule based on recurring week-offs, approved requests and configured
 * holidays. This describes planned work, distinct from actual attendance in the calendar.
 */

import React, { useState } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { DAYS } from '../utils/display.js';
import { today } from '../api.js';
import { useLoad } from '../hooks/useLoad.js';

/** Build an IST calendar view from recurring week-offs and approved dated requests. */
export function Schedule({ call, me }) {
  const r = useLoad(call, '/requests'),
    [month, setMonth] = useState(today().slice(0, 7));
  // Load holiday configuration for the same month; do not guess on failed requests.
  const holidays = useLoad(call, month ? `/holidays?month=${encodeURIComponent(month)}` : null);
  const start = new Date(month + '-01T00:00:00Z');
  const rows = [];
  if (
    r.loaded &&
    holidays.loaded &&
    !r.error &&
    !holidays.error &&
    month &&
    Number.isFinite(+start)
  ) {
    for (
      let d = new Date(start);
      d.toISOString().slice(0, 7) === month;
      d.setUTCDate(d.getUTCDate() + 1)
    ) {
      const day = d.toISOString().slice(0, 10),
        approved = r.data.filter((x) => x.status === 'approved' && x.from <= day && x.to >= day);
      const state = approved.some((x) => x.kind === 'leave')
        ? 'Approved leave'
        : holidays.data.some((x) => x.day === day)
          ? 'Holiday'
          : approved.some((x) => x.kind === 'week-off')
            ? 'Approved week-off'
            : me.weekOffs?.includes(d.getUTCDay())
              ? 'Weekly off'
              : 'Scheduled work';
      rows.push([
        day,
        DAYS[d.getUTCDay()],
        <Badge>{state}</Badge>,
        state === 'Scheduled work' ? (me.shift ? `${me.shift.start}–${me.shift.end}` : '—') : '—',
      ]);
    }
  }
  return (
    <Panel
      title="My work schedule"
      subtitle="Recurring week-offs, approved requests and configured holidays."
    >
      <label>
        Month
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
      </label>
      <Notice
        message={
          r.error || holidays.error ? { error: true, text: r.error || holidays.error } : null
        }
      />
      <Table headers={['Date', 'Day', 'Schedule', 'Shift (IST)']} rows={rows} />
    </Panel>
  );
}
