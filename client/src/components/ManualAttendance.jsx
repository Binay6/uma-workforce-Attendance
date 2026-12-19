/**
 * FILE GUIDE: Manager form for a missing record, linked to an approved correction request. The existing
 * backend enforces one record per employee and day.
 */

import React, { useState } from 'react';
import { Notice } from './ui.jsx';
import { json } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Manager creates a missing historical record. The server requires an approved correction and does not fabricate GPS evidence. */
export function ManualAttendance({ call, reload }) {
  const users = useLoad(call, '/users'),
    stores = useLoad(call, '/stores'),
    a = useAction();
  const [open, setOpen] = useState(false),
    [f, setF] = useState({
      employee: '',
      store: '',
      checkIn: '',
      checkOut: '',
      note: '',
      classification: 'present',
    });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <>
      <button className="secondary" onClick={() => setOpen(!open)}>
        {open ? 'Close manual entry' : 'Add missing attendance (manager)'}
      </button>
      {open && (
        <form
          className="editor"
          onSubmit={(e) => {
            e.preventDefault();
            a.run(async () => {
              await call(
                '/attendance/manual',
                json('POST', {
                  ...f,
                  checkIn: new Date(f.checkIn + '+05:30').toISOString(),
                  checkOut: new Date(f.checkOut + '+05:30').toISOString(),
                }),
              );
              await reload();
              return 'Manual attendance recorded.';
            });
          }}
        >
          <h3>Missing attendance</h3>
          <p className="muted">
            Use only after verifying the employee's correction request. Manual entries do not claim
            GPS or selfie evidence.
          </p>
          <div className="formrow">
            <label>
              Employee
              <select required value={f.employee} onChange={(e) => set('employee', e.target.value)}>
                <option value="">Select</option>
                {users.data
                  .filter((u) => ['employee', 'manager'].includes(u.role))
                  .map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.employeeId})
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Store
              <select required value={f.store} onChange={(e) => set('store', e.target.value)}>
                <option value="">Select</option>
                {stores.data.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Check-in (IST)
              <input
                type="datetime-local"
                required
                value={f.checkIn}
                onChange={(e) => set('checkIn', e.target.value)}
              />
            </label>
            <label>
              Check-out (IST)
              <input
                type="datetime-local"
                required
                value={f.checkOut}
                onChange={(e) => set('checkOut', e.target.value)}
              />
            </label>
            <label>
              Status
              <select
                value={f.classification}
                onChange={(e) => set('classification', e.target.value)}
              >
                {['present', 'late', 'half-day', 'leave'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Reason
            <textarea required value={f.note} onChange={(e) => set('note', e.target.value)} />
          </label>
          <Notice message={a.message} />
          <button className="primary" disabled={a.busy}>
            Create manual record
          </button>
        </form>
      )}
    </>
  );
}
