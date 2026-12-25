/**
 * FILE GUIDE: Leave, half-day and attendance correction workflows. Employees submit requests, managers
 * review assigned employees, and the backend stores decisions. Approval of a correction alone
 * does not rewrite attendance.
 */

import React, { useState, useEffect } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { json, today } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Submit and review leave, half-day, and correction requests; the server enforces assigned-store approval. */
export function Requests({ call, me }) {
  const r = useLoad(call, '/requests'),
    a = useAction();
  const [kind, setKind] = useState('leave'),
    [from, setFrom] = useState(today()),
    [to, setTo] = useState(today()),
    [reason, setReason] = useState(''),
    [notes, setNotes] = useState({});
  const staff = me.role !== 'employee';
  const canSubmit = ['employee', 'manager'].includes(me.role);

  const isOwnRequest = (x) => String(x.employee?._id) === String(me._id);

  const canReview = (x) => staff && !isOwnRequest(x);

  const [history,setHistory] = useState(false);
  useEffect(()=>{const id=setInterval(()=>{if(document.visibilityState==='visible')r.reload()},10000);return()=>clearInterval(id)},[r.reload]);
  return (
    <>
      {canSubmit && (
        <Panel title="Submit request">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              a.run(async () => {
                const result = await call(
                  '/requests',
                  json('POST', {
                    kind,
                    from,
                    to: ['correction', 'half-day'].includes(kind) ? from : to,
                    reason,
                  }),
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
                  <option value="half-day">Half-day request</option>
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
              {!['correction', 'half-day'].includes(kind) && (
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
            {kind === 'leave' && <p className="muted">Company holidays are excluded from leave. A holiday-only request cannot be submitted or approved.</p>}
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
        //subtitle="Either the assigned store manager or an admin may decide."
        subtitle="Employee requests can be reviewed by their manager or an admin. Manager requests require admin approval."
        action={
          <button className="secondary" onClick={r.reload}>
            Refresh
          </button>
        }
      >
        <Notice message={a.message || (r.error ? { error: true, text: r.error } : null)} />
        {staff && (
          <button className="secondary" onClick={() => setHistory(!history)}>
            {history ? 'Show pending' : 'Show history'}
          </button>
        )}
        <Table
          headers={[
            'Employee',
            'Type',
            'Dates',
            'Reason',
            'Status',
            'Review note',
            'Reviewed by',
            ...(staff ? ['Decision'] : []),
          ]}

          //rows={r.data.filter(x=>!staff||(history?x.status!=='pending':x.status==='pending')).map((x)
          rows={r.data
            .filter(
              (x) =>
                !staff ||
                isOwnRequest(x) ||
                (history ? x.status !== 'pending' : x.status === 'pending'),
            )
            .map((x) => [
              x.employee?.name,
              x.kind === 'week-off' ? 'leave' : x.kind,
              `${x.from} – ${x.to}${x.leaveDays !== undefined ? ` (${x.leaveDays} non-holiday day${x.leaveDays === 1 ? '' : 's'})` : ''}`,
              x.reason,
              <Badge>{x.status}</Badge>,
              x.status === 'pending' && canReview(x) ? (
                <input
                  value={notes[x._id] || ''}
                  placeholder="Decision note"
                  onChange={(e) => setNotes({ ...notes, [x._id]: e.target.value })}
                />
              ) : (
                x.reviewNote
              ),
              x.reviewedBy?.name || '—',
              ...(staff
                ? [
                    x.status === 'pending' && canReview(x) ? (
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
