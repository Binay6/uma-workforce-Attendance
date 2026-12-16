/**
 * FILE GUIDE: Employee profile summary. Displays approved account and assignment information supplied by
 * the session resource, rather than accepting changes from the employee.
 */

import React from 'react';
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
        <dd>Flexible — eligible non-working days are determined from attendance.</dd>
        <dt>Designation</dt><dd>{me.designation || '—'}</dd>
        <dt>Payroll type</dt><dd>{me.payrollType || '—'}</dd>
        <dt>Joining date</dt><dd>{me.joiningDate || '—'}</dd>
        <dt>Leaving date</dt><dd>{me.leavingDate || '—'}</dd>
        <dt>Mobile</dt><dd>{me.mobile || '—'}</dd>
        <dt>Date of birth</dt><dd>{me.birthDate || '—'}</dd>
        <dt>Gender</dt><dd>{me.gender || '—'}</dd>
      </dl>
    </Panel>
  );
}
