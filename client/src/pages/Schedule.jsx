/** Schedule and attendance use the same server-side calendar projection. */
import React, { useState } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { DAYS } from '../utils/display.js';
import { today } from '../api.js';
import { useLoad } from '../hooks/useLoad.js';

export function Schedule({ call, me }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const r = useLoad(call, month ? '/attendance/calendar?month=' + encodeURIComponent(month) : null);
  const labels = { present:'Present', late:'Late', 'half-day':'Half-day', 'week-off':'Week-off', leave:'Leave',
    holiday:'Holiday', pending:'Today / pending', future:'Scheduled work', unknown:'Not applicable' };
  const rows = Array.isArray(r.data) ? r.data.map(x => [
    x.day, DAYS[new Date(x.day + 'T00:00:00Z').getUTCDay()],
    <Badge>{labels[x.status] || x.status}</Badge>,
    ['future','pending','present','late','half-day'].includes(x.status) && me.shift ? me.shift.start + '–' + me.shift.end : '—'
  ]) : [];
  return <Panel title="My work schedule" subtitle="Week-offs are flexible and use the same daily classification as attendance.">
    <label>Month<input type="month" value={month} onChange={e => setMonth(e.target.value)} /></label>
    <Notice message={r.error ? {error:true,text:r.error} : null} />
    <Table headers={['Date','Day','Schedule / attendance','Common shift (IST)']} rows={rows} />
  </Panel>;
}
