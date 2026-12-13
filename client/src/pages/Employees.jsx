/**
 * FILE GUIDE: Staff employee directory. Admins edit assignments and approval status; managers have a
 * restricted read-only view. Change account policies in usersController.js, not only in this
 * form.
 */

import React, { useState } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { DAYS, id } from '../utils/display.js';
import { json } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Admin assigns a role, store, shift, status and optional employee break override. Managers see only their store. */
export function Employees({ call, me }) {
  const r = useLoad(call, '/users'),
    stores = useLoad(call, '/stores'),
    shifts = useLoad(call, '/shifts'),
    a = useAction();
  const [f, setF] = useState(null);
  function decide(x, decision) {
    if (!window.confirm((decision === 'approve' ? 'Approve ' : 'Reject ') + x.name + '?')) return;
    a.run(async () => {
      await call('/users/' + x._id + '/registration-decision', json('POST', { decision }));
      await r.reload();
      return 'Registration ' + (decision === 'approve' ? 'approved.' : 'rejected.');
    });
  }
  function edit(x) {
    setF({ ...x, store: id(x.store), shift: id(x.shift), maxBreaks: x.maxBreaks ?? '' });
  }
  return (
    <Panel
      title="Employee directory"
      subtitle="Approve registrations, assign stores and shifts, and configure individual break limits."
      action={
        <button className="secondary" onClick={r.reload}>
          Refresh
        </button>
      }
    >
      <Notice
        message={
          a.message ||
          ([r, stores, shifts].find((x) => x.error)
            ? { error: true, text: [r, stores, shifts].find((x) => x.error).error }
            : null)
        }
      />
      <Table
        headers={[
          'ID',
          'Name',
          'Role',
          'Store',
          'Shift',
          'Week-offs',
          'Status',
          'Action',
        ]}
        rows={r.data.map((x) => [
          x.employeeId,
          x.name,
          x.role,
          x.store?.name,
          x.shift?.name,
          x.weekOffs?.map((d) => DAYS[d]).join(', '),
          <Badge>{x.status}</Badge>,
          <div className="actions">
            {x.role === 'employee' && x.status === 'pending' && (
              <>
                <button className="small" disabled={a.busy} onClick={() => decide(x, 'approve')}>Approve</button>
                <button className="secondary small" disabled={a.busy} onClick={() => decide(x, 'reject')}>Reject</button>
              </>
            )}
            {me.role === 'admin' && x.role !== 'admin' && (
              <button className="small" onClick={() => edit(x)}>Manage</button>
            )}
          </div>,
        ])}
      />
      {f && (
        <form
          className="editor"
          onSubmit={(e) => {
            e.preventDefault();
            a.run(async () => {
              await call(
                '/users/' + f._id,
                json('PATCH', {
                  role: f.role,
                  status: f.status,
                  store: f.store || null,
                  shift: f.shift || null,
                  maxBreaks: f.maxBreaks === '' ? null : Number(f.maxBreaks),
                  weekOffs: f.weekOffs,
                }),
              );
              setF(null);
              await r.reload();
              return 'Employee updated.';
            });
          }}
        >
          <h3>Manage {f.name}</h3>
          <div className="formrow">
            <label>
              Role
              <select disabled={f.status === 'pending'} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                <option>employee</option>
                <option>manager</option>
              </select>
            </label>
            <label>
              Status
              <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
                {(f.status === 'pending' ? ['pending'] : ['active', 'disabled']).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Assigned store
              <select value={f.store} onChange={(e) => setF({ ...f, store: e.target.value })}>
                <option value="">Select store</option>
                {stores.data
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Shift
              <select value={f.shift} onChange={(e) => setF({ ...f, shift: e.target.value })}>
                <option value="">Select shift</option>
                {shifts.data.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Break override (blank = shift)
              <input
                type="number"
                min="0"
                max="20"
                value={f.maxBreaks}
                onChange={(e) => setF({ ...f, maxBreaks: e.target.value })}
              />
            </label>
          </div>
          <div className="weekdays">
            {DAYS.map((d, i) => (
              <label key={d} className="check">
                <input
                  type="checkbox"
                  checked={f.weekOffs.includes(i)}
                  onChange={(e) =>
                    setF({
                      ...f,
                      weekOffs: e.target.checked
                        ? [...f.weekOffs, i]
                        : f.weekOffs.filter((x) => x !== i),
                    })
                  }
                />
                {d}
              </label>
            ))}
          </div>
          <div className="actions">
            <button className="primary" disabled={a.busy}>
              Save employee
            </button>
            <button type="button" className="secondary" onClick={() => setF(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Panel>
  );
}
