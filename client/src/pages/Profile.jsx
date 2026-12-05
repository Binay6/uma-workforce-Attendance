/**
 * FILE GUIDE: Employee profile summary. Displays approved account and assignment information supplied by
 * the session resource, rather than accepting changes from the employee.
 */

import React from 'react';
import { DAYS } from '../utils/display.js';
import { Panel } from '../components/ui.jsx';

/** Show the assigned store, shift, week-offs, and effective break allowance. */
export function Profile({ me }) {
  return (
    <Panel title="My profile">
      <dl className="detail">
        <dt>Employee ID</dt>
        <dd>{me.employeeId}</dd>
        <dt>Assigned store</dt>
        <dd>{me.store?.name || 'Not assigned'}</dd>
        <dt>Shift</dt>
        <dd>
          {me.shift ? `${me.shift.name} · ${me.shift.start}–${me.shift.end}` : 'Not assigned'}
        </dd>
        <dt>Break limit</dt>
        <dd>{me.maxBreaks ?? me.shift?.maxBreaks ?? '—'}</dd>
        <dt>Week-offs</dt>
        <dd>{me.weekOffs?.map((x) => DAYS[x]).join(', ') || 'None'}</dd>
      </dl>
    </Panel>
  );
}
