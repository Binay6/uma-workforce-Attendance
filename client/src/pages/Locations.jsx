/**
 * FILE GUIDE: Staff live-location screen. It polls authorized location results; the API excludes stale
 * and ineligible records. Do not add independent device tracking here.
 */

import React, { useEffect } from 'react';
import { Notice, Panel, Table } from '../components/ui.jsx';
import { time } from '../api.js';
import { useLoad } from '../hooks/useLoad.js';

/** Poll the latest authorized employee locations, not a historical movement trail. */
export function Locations({ call }) {
  const r = useLoad(call, '/locations');
  useEffect(() => {
    const t = setInterval(r.reload, 15000);
    return () => clearInterval(t);
  }, [r.reload]);
  return (
    <Panel
      title="Live foreground locations"
      subtitle="Only fresh locations (last 2 minutes), during assigned shifts and open attendance. Refreshes every 15 seconds."
      action={
        <button className="secondary" onClick={r.reload}>
          Refresh
        </button>
      }
    >
      <Notice message={r.error ? { error: true, text: r.error } : null} />
      <Table
        headers={['Employee', 'Coordinates', 'Accuracy', 'Last update', 'Map']}
        rows={(r.error
          ? []
          : r.data.filter((x) => Date.now() - new Date(x.location.at).getTime() <= 120000)
        ).map((x) => [
          `${x.name} (${x.employeeId})`,
          `${x.location.lat.toFixed(5)}, ${x.location.lng.toFixed(5)}`,
          `${Math.round(x.location.accuracy)} m`,
          time(x.location.at),
          <a
            target="_blank"
            rel="noreferrer"
            href={`https://www.google.com/maps?q=${x.location.lat},${x.location.lng}`}
          >
            Open map ↗
          </a>,
        ])}
      />
      <p className="muted">
        If the app closes or connectivity is lost, the last location may remain visible for up to
        two minutes before expiring.
      </p>
    </Panel>
  );
}
