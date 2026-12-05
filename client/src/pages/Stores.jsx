/**
 * FILE GUIDE: Admin store management. Coordinates define the center of each permitted geofence; enter
 * real store latitude and longitude before production. Changing a store does not rewrite
 * saved attendance snapshots.
 */

import React, { useState } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { gps, json } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

/** Manage authorized store coordinates. The GPS button assists demo setup; real store coordinates should be independently verified. */
export function Stores({ call }) {
  const r = useLoad(call, '/stores'),
    a = useAction();
  const initial = { name: '', code: '', lat: '', lng: '', active: true };
  const [form, setForm] = useState(initial),
    [editing, setEditing] = useState('');
  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  function edit(s) {
    setEditing(s._id);
    setForm({ ...s, lat: String(s.lat), lng: String(s.lng) });
  }
  function reset() {
    setEditing('');
    setForm(initial);
  }
  return (
    <>
      <Panel
        title={editing ? 'Edit store' : 'Add authorized store'}
        subtitle="Use verified GPS coordinates. Each active store has a 100 m radius."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            a.run(async () => {
              if (!form.lat.trim() || !form.lng.trim())
                throw Error('Both coordinates are required.');
              await call(
                '/stores' + (editing ? '/' + editing : ''),
                json(editing ? 'PATCH' : 'POST', {
                  ...form,
                  lat: Number(form.lat),
                  lng: Number(form.lng),
                }),
              );
              reset();
              await r.reload();
              return 'Store saved.';
            });
          }}
        >
          <div className="formrow">
            <label>
              Store name
              <input required value={form.name} onChange={(e) => change('name', e.target.value)} />
            </label>
            <label>
              Store code
              <input
                required
                disabled={!!editing}
                value={form.code}
                onChange={(e) => change('code', e.target.value)}
              />
            </label>
          </div>
          <div className="formrow">
            <label>
              Latitude
              <input
                type="number"
                step="any"
                min="-90"
                max="90"
                required
                value={form.lat}
                onChange={(e) => change('lat', e.target.value)}
              />
            </label>
            <label>
              Longitude
              <input
                type="number"
                step="any"
                min="-180"
                max="180"
                required
                value={form.lng}
                onChange={(e) => change('lng', e.target.value)}
              />
            </label>
            <button
              type="button"
              className="secondary"
              disabled={a.busy}
              onClick={() =>
                a.run(async () => {
                  const p = await gps();
                  change('lat', String(p.lat));
                  change('lng', String(p.lng));
                  return `GPS captured (accuracy ${Math.round(p.accuracy)} m). Verify before saving.`;
                })
              }
            >
              Use my GPS
            </button>
          </div>
          {editing && (
            <label className="check">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => change('active', e.target.checked)}
              />{' '}
              Authorized / active
            </label>
          )}
          <div className="actions">
            <button className="primary" disabled={a.busy}>
              Save store
            </button>
            {editing && (
              <button type="button" className="secondary" onClick={reset}>
                Cancel
              </button>
            )}
          </div>
        </form>
        <Notice message={a.message} />
      </Panel>
      <Panel title="Store directory">
        <Notice message={r.error ? { error: true, text: r.error } : null} />
        <Table
          headers={['Code', 'Store', 'Latitude', 'Longitude', 'Status', 'Action']}
          rows={r.data.map((x) => [
            x.code,
            x.name,
            x.lat,
            x.lng,
            <Badge>{x.active ? 'active' : 'disabled'}</Badge>,
            <button className="small" onClick={() => edit(x)}>
              Edit
            </button>,
          ])}
        />
      </Panel>
    </>
  );
}
