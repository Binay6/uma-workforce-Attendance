/**
 * FILE GUIDE: Admin holiday configuration. Company-wide dates affect the schedule and monthly attendance
 * projection but do not rewrite attendance. The holiday endpoints require an admin token for
 * writes.
 */

import React, { useState } from 'react';
import { json, today } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';
import { Notice, Panel, Table } from '../components/ui.jsx';

/** Admin configuration for company-wide holidays. Changes only affect the calendar projection. */
export function Holidays({ call }) {
  const [day, setDay] = useState(today());
  const [name, setName] = useState('');
  const [month, setMonth] = useState(today().slice(0, 7));
  const resource = useLoad(call, month ? `/holidays?month=${encodeURIComponent(month)}` : null);
  const action = useAction();
  return (
    <Panel
      title="Company holidays"
      subtitle="Add or update a holiday date for all stores. Existing attendance is never modified."
    >
      <Notice
        message={action.message || (resource.error ? { error: true, text: resource.error } : null)}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run(async () => {
            await call('/holidays', json('PUT', { day, name }));
            setName('');
            const nextMonth = day.slice(0, 7);
            if (month === nextMonth) await resource.reload();
            else setMonth(nextMonth);
            return 'Holiday saved.';
          });
        }}
      >
        <div className="formrow">
          <label>
            Holiday date
            <input
              type="date"
              required
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
          </label>
          <label>
            Name
            <input
              required
              maxLength={200}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button className="primary" disabled={action.busy}>
            Save holiday
          </button>
        </div>
      </form>
      <label>
        View month
        <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
      </label>
      <Table
        headers={['Date', 'Holiday', 'Actions']}
        rows={resource.data.map((holiday) => [
          holiday.day,
          holiday.name,
          <div className="actions">
            <button
              className="small"
              onClick={() => {
                setDay(holiday.day);
                setName(holiday.name);
              }}
            >
              Edit
            </button>
            <button
              className="small"
              disabled={action.busy}
              onClick={() => {
                if (!window.confirm(`Remove ${holiday.name} on ${holiday.day}?`)) return;
                action.run(async () => {
                  await call(`/holidays/${holiday.day}`, { method: 'DELETE' });
                  await resource.reload();
                  return 'Holiday removed.';
                });
              }}
            >
              Remove
            </button>
          </div>,
        ])}
      />
    </Panel>
  );
}
