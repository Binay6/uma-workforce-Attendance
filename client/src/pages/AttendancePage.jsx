/**
 * FILE GUIDE: Existing attendance register and CSV export. Managers can open evidence or authorized
 * corrections. The calendar is an additional view; do not replace the detailed register or
 * its date filters.
 */

import React, { useEffect, useState } from 'react';
import { AttendanceEdit } from '../components/AttendanceEdit.jsx';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { ManualAttendance } from '../components/ManualAttendance.jsx';
import { fetchBlob, time, today } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Show the date-filtered attendance register, evidence viewer, CSV export, and manager-only edit actions. */
export function AttendancePage({ call, me, token, onAttendanceChanged }) {
  const [from, setFrom] = useState(today().slice(0, 7) + '-01'),
    [to, setTo] = useState(today()),
    [selected, setSelected] = useState(null),
    [image, setImage] = useState('');
  const [page, setPage] = useState(1);
  const query = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const r = useLoad(call, '/attendance' + query + `&page=${page}&limit=100`);
  const a = useAction();
  // A successful edit must update both the existing register and the calendar.
  async function reloadAfterEdit() {
    onAttendanceChanged?.();
    await r.reload();
  }
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  async function download() {
    const blob = await fetchBlob('/attendance/report.csv' + query, token),
      url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = 'uma-attendance.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'CSV exported.';
  }
  return (
    <Panel
      title="Attendance register"
      subtitle="Filter by date; managers can classify attendance manually."
      action={
        me.role !== 'employee' && (
          <button className="secondary" disabled={a.busy} onClick={() => a.run(download)}>
            Export CSV
          </button>
        )
      }
    >
      <div className="formrow">
        <label>
          From
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
              setSelected(null);
              setImage('');
            }}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
              setSelected(null);
              setImage('');
            }}
          />
        </label>
        <button className="secondary" onClick={r.reload}>
          Refresh
        </button>
      </div>
      <Notice message={a.message || (r.error ? { error: true, text: r.error } : null)} />
      <Table
        headers={[
          'Date',
          'Employee',
          'Check-in',
          'Check-out',
          'Stores',
          'Breaks',
          'Classification',
          ...(me.role !== 'employee' ? ['Actions'] : []),
        ]}
        rows={r.data.map((x) => [
          x.day,
          x.employee?.name,
          time(x.checkIn),
          time(x.checkOut),
          `${x.inStoreSnapshot?.name || x.inStore?.name || '—'} → ${x.outStoreSnapshot?.name || x.outStore?.name || '—'}`,
          x.breaks.length,
          <div>
            <Badge>{x.classification}</Badge>
            {x.source === 'manual' && <small className="muted"> · Manual</small>}
          </div>,
          ...(me.role !== 'employee'
            ? [
                <div className="actions">
                  <button
                    className="small"
                    disabled={a.busy}
                    onClick={() =>
                      a.run(async () => {
                        setImage(
                          URL.createObjectURL(
                            await fetchBlob(`/attendance/${x._id}/selfie`, token),
                          ),
                        );
                        return 'Evidence loaded.';
                      })
                    }
                  >
                    Selfie
                  </button>
                  {me.role !== 'employee' && (
                    <button className="small" onClick={() => setSelected(x)}>
                      Classify / correct
                    </button>
                  )}
                </div>,
              ]
            : []),
        ])}
      />
      <div className="actions">
        <button
          className="secondary"
          disabled={page === 1}
          onClick={() => {
            setPage((value) => value - 1);
            setSelected(null);
            setImage('');
          }}
        >
          Previous
        </button>
        <span>Page {page}</span>
        <button
          className="secondary"
          disabled={!r.loaded || r.data.length < 100}
          onClick={() => {
            setPage((value) => value + 1);
            setSelected(null);
            setImage('');
          }}
        >
          Next
        </button>
      </div>
      {image && (
        <div className="evidence">
          <img src={image} alt="Check-in evidence" />
          <button className="secondary" onClick={() => setImage('')}>
            Close evidence
          </button>
        </div>
      )}
      {me.role !== 'employee' && <ManualAttendance call={call} reload={reloadAfterEdit} />}
      {selected && (
        <AttendanceEdit
          key={selected._id}
          item={selected}
          call={call}
          done={() => {
            setSelected(null);
            reloadAfterEdit();
          }}
          cancel={() => setSelected(null)}
        />
      )}
    </Panel>
  );
}
