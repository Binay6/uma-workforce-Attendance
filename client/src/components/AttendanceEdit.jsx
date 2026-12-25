/**
 * FILE GUIDE: Manager editor for a single attendance record. The server checks assigned-store scope,
 * approved correction requests and time invariants. Keep the displayed record and save
 * payload in sync.
 */

import React, { useState } from 'react';
import { Notice } from './ui.jsx';
import { json } from '../api.js';
import { useAction } from '../hooks/useAction.js';

/** Separate manual classification from timestamp correction. The server validates times and records correction history. */
export function AttendanceEdit({ item, call, done, cancel }) {
  const [classification, setClassification] = useState(item.classification),
    [note, setNote] = useState(item.managerNote || ''),
    [correct, setCorrect] = useState(false),
    [checkIn, setIn] = useState(''),
    [checkOut, setOut] = useState('');
  const a = useAction();
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        a.run(async () => {
          if (correct && !checkIn && !checkOut) throw Error('Enter at least one corrected time.');
          if (correct)
            await call(
              `/attendance/${item._id}/correct`,
              json('PATCH', {
                checkIn: checkIn ? new Date(checkIn + '+05:30').toISOString() : undefined,
                checkOut: checkOut ? new Date(checkOut + '+05:30').toISOString() : undefined,
                note,
                classification,
              }),
            );
          else
            await call(`/attendance/${item._id}/classify`, json('PATCH', { classification, note }));
          done();
        });
      }}
    >
      <h3>Review {item.employee?.name}</h3>
      <label>
        Classification
        <select value={classification} onChange={(e) => setClassification(e.target.value)}>
          {['present', 'late', 'half-day', 'leave', ...(item.classification === 'absent' ? ['absent'] : [])].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Manager note
        <textarea required value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={correct} onChange={(e) => setCorrect(e.target.checked)} />{' '}
        Correct check-in/out times (IST; approved request required)
      </label>
      {correct && (
        <div className="formrow">
          <label>
            New check-in (optional)
            <input type="datetime-local" value={checkIn} onChange={(e) => setIn(e.target.value)} />
          </label>
          <label>
            New check-out (optional)
            <input
              type="datetime-local"
              value={checkOut}
              onChange={(e) => setOut(e.target.value)}
            />
          </label>
        </div>
      )}
      <Notice message={a.message} />
      <div className="actions">
        <button className="primary" disabled={a.busy}>
          Save
        </button>
        <button type="button" className="secondary" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
