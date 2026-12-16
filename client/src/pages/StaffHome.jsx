/**
 * FILE GUIDE: Manager/admin overview. Summary cards and shortcuts link to existing operational screens;
 * detailed permissions and calculations are enforced on the server.
 */

import React from 'react';
import { Badge, Notice, Panel, Stat, Table } from '../components/ui.jsx';
import { time, today } from '../api.js';
import { useLoad } from '../hooks/useLoad.js';

/** Display company or assigned-store counts using already-scoped API responses. */
export function StaffHome({ call, me, setPage }) {
  const a = useLoad(call, `/attendance?from=${today()}&to=${today()}`),
    u = useLoad(call, '/users'),
    r = useLoad(call, '/requests');
  return (
    <>
      <div className="welcome">
        <div>
          <p className="eyebrow">WORKFORCE CONTROL</p>
          <h2>{me.role === 'admin' ? 'Company dashboard' : 'Store dashboard'}</h2>
          <p>{me.role === 'admin' ? 'All authorized locations' : me.store?.name}</p>
        </div>
        <Badge>{me.role}</Badge>
      </div>
      <div className="stats">
        <Stat label="Employees" value={u.data.filter((x) => x.role === 'employee').length} />
        <Stat label="Today's check-ins" value={a.data.length} />
        <Stat label="Open attendance" value={a.data.filter((x) => x.active).length} />
        <Stat
          label="Pending requests"
          value={r.data.filter((x) => x.status === 'pending').length}
        />
      </div>
      {[a, u, r].map(
        (x, i) => x.error && <Notice key={i} message={{ error: true, text: x.error }} />,
      )}
      <Panel title="Quick access">
        <div className="actions">
          {[
            'Attendance',
            'Requests',
            'Employees',
            ...(me.role === 'admin' ? ['Stores', 'Shifts'] : []),
            ...(me.capabilities?.monitorLocations ? ['Live location'] : []),
          ].map((x) => (
            <button key={x} className="secondary" onClick={() => setPage(x)}>
              {x} →
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Today's attendance">
        <Table
          headers={['Employee', 'Check-in', 'Store', 'Status']}
          rows={a.data.map((x) => [
            x.employee?.name,
            time(x.checkIn),
            x.inStore?.name,
            <Badge>{x.active ? 'Checked in' : 'Checked out'}</Badge>,
          ])}
        />
      </Panel>
    </>
  );
}
