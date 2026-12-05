/**
 * FILE GUIDE: Admin shift configuration form. Start/end clock values are IST; an end before the start is
 * an overnight shift. Existing attendance keeps its shift snapshot.
 */

import React, { useState } from 'react';
import { Notice, Panel, Table } from '../components/ui.jsx';
import { json } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Configure shift time windows and the default number of breaks. */
export function Shifts({ call }) {
  const r = useLoad(call, '/shifts'),
    a = useAction();
  const initial = { name: '', start: '09:00', end: '18:00', maxBreaks: 2 };
  const [f, setF] = useState(initial),
    [editing, setEditing] = useState('');
  return (
    <>
      <Panel
        title={editing ? 'Edit shift' : 'Create shift'}
        subtitle="Overnight shifts are supported. Break limits are copied at check-in."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            a.run(async () => {
              await call(
                '/shifts' + (editing ? '/' + editing : ''),
                json(editing ? 'PATCH' : 'POST', { ...f, maxBreaks: Number(f.maxBreaks) }),
              );
              setF(initial);
              setEditing('');
              await r.reload();
              return 'Shift saved.';
            });
          }}
        >
          <div className="formrow">
            {[
              ['name', 'Shift name', 'text'],
              ['start', 'Start (IST)', 'time'],
              ['end', 'End (IST)', 'time'],
              ['maxBreaks', 'Break limit', 'number'],
            ].map(([k, l, t]) => (
              <label key={k}>
                {l}
                <input
                  type={t}
                  required
                  min={t === 'number' ? 0 : undefined}
                  max={t === 'number' ? 20 : undefined}
                  value={f[k]}
                  onChange={(e) => setF({ ...f, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="actions">
            <button className="primary" disabled={a.busy}>
              Save shift
            </button>
            {editing && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setEditing('');
                  setF(initial);
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
        <Notice message={a.message} />
      </Panel>
      <Panel title="Shift directory">
        <Notice message={r.error ? { error: true, text: r.error } : null} />
        <Table
          headers={['Name', 'Start', 'End', 'Break limit', 'Action']}
          rows={r.data.map((x) => [
            x.name,
            x.start,
            x.end,
            x.maxBreaks,
            <button
              className="small"
              onClick={() => {
                setEditing(x._id);
                setF(x);
              }}
            >
              Edit
            </button>,
          ])}
        />
      </Panel>
    </>
  );
}
