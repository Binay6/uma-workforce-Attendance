/**
 * FILE GUIDE: Leave, week-off and attendance correction workflows. Employees submit requests, managers
 * review assigned employees, and the backend stores decisions. Approval of a correction alone
 * does not rewrite attendance.
 */

import React, { useState } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { json, today } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Submit and review leave, week-off, and correction requests; the server enforces assigned-store approval. */
export function Requests({ call, me }) {
  const r = useLoad(call, '/requests'),
    a = useAction();
  const [kind, setKind] = useState('leave'),
    [from, setFrom] = useState(today()),
    [to, setTo] = useState(today()),
    [reason, setReason] = useState(''),
    [notes, setNotes] = useState({});
  return (
    <>
      {me.role === 'employee' && (
        <Panel title="Submit request">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              a.run(async () => {
                const result = await call(
                  '/requests',
                  json('POST', { kind, from, to: kind === 'correction' ? from : to, reason }),
                );
                setReason('');
                await r.reload();
                return result;
              });
            }}
          >
            <div className="formrow">
              <label>
                Type
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="leave">Leave</option>
                  <option value="correction">Attendance correction</option>
                  <option value="week-off">Week-off request</option>
                </select>
              </label>
              <label>
                From
                <input
                  type="date"
                  required
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    if (e.target.value > to) setTo(e.target.value);
                  }}
                />
              </label>
              {kind !== 'correction' && (
                <label>
                  To
                  <input
                    type="date"
                    required
                    min={from}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              )}
            </div>
            <label>
              Reason / requested correction
              <textarea
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button className="primary" disabled={a.busy}>
              Submit request
            </button>
          </form>
        </Panel>
      )}
      <Panel
        title="Requests"
        subtitle="Approval is handled by the employee's assigned store manager."
        action={
          <button className="secondary" onClick={r.reload}>
            Refresh
          </button>
        }
      >
        <Notice message={a.message || (r.error ? { error: true, text: r.error } : null)} />
        <Table
          headers={[
            'Employee',
            'Type',
            'Dates',
            'Reason',
            'Status',
            'Review note',
            ...(me.role === 'manager' ? ['Decision'] : []),
          ]}
          rows={r.data.map((x) => [
            x.employee?.name,
            x.kind,
            `${x.from} – ${x.to}`,
            x.reason,
            <Badge>{x.status}</Badge>,
            x.status === 'pending' && me.role === 'manager' ? (
              <input
                value={notes[x._id] || ''}
                placeholder="Decision note"
                onChange={(e) => setNotes({ ...notes, [x._id]: e.target.value })}
              />
            ) : (
              x.reviewNote
            ),
            ...(me.role === 'manager'
              ? [
                  x.status === 'pending' ? (
                    <div className="actions">
                      {['approved', 'rejected'].map((status) => (
                        <button
                          className="small"
                          key={status}
                          disabled={a.busy}
                          onClick={() =>
                            a.run(async () => {
                              await call(
                                `/requests/${x._id}/review`,
                                json('PATCH', { status, note: notes[x._id] || '' }),
                              );
                              await r.reload();
                              return `Request ${status}.`;
                            })
                          }
                        >
                          {status === 'approved' ? 'Approve' : 'Reject'}
                        </button>
                      ))}
                    </div>
                  ) : (
                    '—'
                  ),
                ]
              : []),
          ])}
        />
        <p className="muted">
          Approved requests are recorded here. For an existing attendance record, managers can apply
          the time correction in Attendance.
        </p>
      </Panel>
    </>
  );
}
