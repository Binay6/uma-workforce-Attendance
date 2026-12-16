/** Staff directory. Managers only review their store's registrations.
 * Admin-only detail, creation and edit endpoints enforce access on the server.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Badge, Notice, Panel, Table } from '../components/ui.jsx';
import { id } from '../utils/display.js';
import { json } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

const empty = { employeeId: '', name: '', gender: '', birthDate: '', mobile: '',
  joiningDate: '', leavingDate: '', designation: '', payrollType: '', store: '',
  role: 'employee', status: 'active', password: '' };

export function Employees({ call, me }) {
  const r = useLoad(call, '/users'), stores = useLoad(call, '/stores'), a = useAction();
  const [f, setF] = useState(null);
  const [reset, setReset] = useState(null);
  const resetForm = useRef(null);
  useEffect(() => { if (reset?.id) resetForm.current?.scrollIntoView({ block: 'start' }); }, [reset?.id]);
  const isAdmin = me.role === 'admin';
  function field(key, value) { setF(old => ({ ...old, [key]: value })); }
  function edit(x) {
    setReset(null);
    a.run(async () => {
      const details = await call('/users/' + x._id);
      setF({ ...empty, ...details, store: id(details.store) || '' });
      return 'Employee details loaded.';
    });
  }
  function decide(x, decision) {
    if (!window.confirm((decision === 'approve' ? 'Approve ' : 'Reject ') + x.name + '?')) return;
    a.run(async () => {
      await call('/users/' + x._id + '/registration-decision', json('POST', { decision }));
      setF(null);
      await r.reload();
      return 'Registration ' + (decision === 'approve' ? 'approved.' : 'rejected.');
    });
  }
  function resetSubmit(e) {
    e.preventDefault();
    a.run(async () => {
      if (reset.temporaryPassword !== reset.confirmation) throw Error('Temporary passwords do not match.');
      const result = await call('/users/' + reset.id + '/reset-password', json('POST', { currentPassword: reset.currentPassword, temporaryPassword: reset.temporaryPassword }));
      setReset(null);
      return result.message;
    });
  }
  function save(e) {
    e.preventDefault();
    a.run(async () => {
      // Legacy accounts may lack new fields. An edit sends populated fields only;
      // the server enforces complete fields on new registrations and creations.
      const payload = { role: f.role, store: f.store || null };
      for (const key of ['name','gender','birthDate','mobile','joiningDate','designation','payrollType']) {
        if (!f._id || f[key]) payload[key] = f[key] || '';
      }
      if (f._id) {
        payload.status = f.status;
        payload.leavingDate = f.leavingDate || null;
        await call('/users/' + f._id, json('PATCH', payload));
      } else {
        await call('/users', json('POST', { ...payload, employeeId: f.employeeId, password: f.password }));
      }
      setF(null);
      await r.reload();
      return 'Employee saved.';
    });
  }
  return (
    <Panel title="Employee directory" subtitle={isAdmin ? 'Manage employee accounts and registration decisions.' : 'Review your assigned store registrations.'}
      action={<div className="actions">
        <button className="secondary" onClick={r.reload}>Refresh</button>
        {isAdmin && <button className="primary" disabled={a.busy} onClick={() => { setReset(null); setF({ ...empty }); }}>Add employee</button>}
      </div>}>
      <Notice message={a.message || ([r, stores].find(x => x.error) ? { error: true, text: [r, stores].find(x => x.error).error } : null)} />
      <Table headers={['ID', 'Name', 'Designation', 'Role', 'Store', 'Payroll', 'Joined', 'Left', 'Status', 'Action']}
        rows={r.data.map(x => [
          x.employeeId, x.name, x.designation || '—', x.role, x.store?.name || '—',
          x.payrollType || '—', x.joiningDate || '—', x.leavingDate || '—', <Badge>{x.status}</Badge>,
          <div className="actions">
            {x.role === 'employee' && x.status === 'pending' && <>
              <button className="small" disabled={a.busy} onClick={() => decide(x, 'approve')}>Approve</button>
              <button className="secondary small" disabled={a.busy} onClick={() => decide(x, 'reject')}>Reject</button>
            </>}
            {x.status === 'active' && (x.role === 'employee' || (isAdmin && x.role === 'manager')) && <button className="secondary small" disabled={a.busy} onClick={() => { setF(null); setReset({ id: x._id, name: x.name, currentPassword: '', temporaryPassword: '', confirmation: '' }); }}>Reset password</button>}
            {isAdmin && x.role !== 'admin' && <button className="small" disabled={a.busy} onClick={() => edit(x)}>Manage</button>}
          </div>
        ])} />
      {reset && <form ref={resetForm} className="editor" onSubmit={resetSubmit}>
        <h3>Reset password for {reset.name}</h3>
        <p className="muted">Verify the employee’s identity first. It expires after 24 hours and must be replaced after sign-in. Previous sessions are revoked.</p>
        <div className="formrow">
          <label>Your own password<input required type="password" autoComplete="current-password" value={reset.currentPassword} onChange={e => setReset(r => ({ ...r, currentPassword: e.target.value }))} /></label>
          <label>Temporary password<input required minLength={12} type="password" autoComplete="new-password" value={reset.temporaryPassword} onChange={e => setReset(r => ({ ...r, temporaryPassword: e.target.value }))} /></label>
          <label>Confirm temporary password<input required minLength={12} type="password" autoComplete="new-password" value={reset.confirmation} onChange={e => setReset(r => ({ ...r, confirmation: e.target.value }))} /></label>
        </div>
        <div className="actions"><button className="primary" disabled={a.busy}>Reset password</button><button type="button" className="secondary" disabled={a.busy} onClick={() => setReset(null)}>Cancel</button></div>
      </form>}
      {isAdmin && f && <form className="editor" onSubmit={save}>
        <h3>{f._id ? 'Manage ' + f.name : 'Add employee'}</h3>
        <div className="formrow">
          <label>Employee ID<input required disabled={!!f._id} value={f.employeeId} onChange={e => field('employeeId', e.target.value)} /></label>
          <label>Full name<input required value={f.name} onChange={e => field('name', e.target.value)} /></label>
          <label>Gender<select required={!f._id} value={f.gender || ''} onChange={e => field('gender', e.target.value)}>
            <option value="">Select</option>
            {['Female','Male','Other','Prefer not to say'].map(x => <option key={x}>{x}</option>)}
          </select></label>
          <label>Date of birth<input required={!f._id} type="date" value={f.birthDate || ''} onChange={e => field('birthDate', e.target.value)} /></label>
          <label>Mobile<input required={!f._id} type="tel" value={f.mobile || ''} onChange={e => field('mobile', e.target.value)} /></label>
          <label>Joining date<input required={!f._id} type="date" value={f.joiningDate || ''} onChange={e => field('joiningDate', e.target.value)} /></label>
          {f._id && <label>Leaving date<input type="date" value={f.leavingDate || ''} onChange={e => field('leavingDate', e.target.value)} /></label>}
          <label>Designation<input required={!f._id} value={f.designation || ''} onChange={e => field('designation', e.target.value)} /></label>
          <label>Payroll type<select required={!f._id} value={f.payrollType || ''} onChange={e => field('payrollType', e.target.value)}>
            <option value="">Select</option><option value="payroll">Payroll</option><option value="non-payroll">Non-payroll</option>
          </select></label>
          <label>Role<select disabled={f.status === 'pending'} value={f.role} onChange={e => field('role', e.target.value)}>
            <option value="employee">Employee</option><option value="manager">Manager</option>
          </select></label>
          {f._id && <label>Status<select value={f.status} onChange={e => field('status', e.target.value)}>
            {(f.status === 'pending' ? ['pending'] : ['active','disabled']).map(x => <option key={x}>{x}</option>)}
          </select></label>}
          <label>Assigned store<select required={f.status === 'active' || !f._id} value={f.store} onChange={e => field('store', e.target.value)}>
            <option value="">Select store</option>{stores.data.filter(s => s.active || s._id === f.store).map(s => <option key={s._id} value={s._id}>{s.name}{s.active ? '' : ' (inactive)'}</option>)}
          </select></label>
          {!f._id && <label>Initial password<input required minLength={12} type="password" autoComplete="new-password" value={f.password} onChange={e => field('password', e.target.value)} /></label>}
        </div>
        <p className="muted">New accounts use the configured common shift and two breaks. Pending registrations must be decided separately.</p>
        <div className="actions"><button className="primary" disabled={a.busy}>Save employee</button>
          <button type="button" className="secondary" onClick={() => setF(null)}>Cancel</button></div>
      </form>}
    </Panel>
  );
}
