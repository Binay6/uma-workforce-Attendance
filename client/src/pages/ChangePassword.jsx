/** Available to every signed-in role, including employees using a temporary password. */
import React, { useState } from 'react';
import { json } from '../api.js';
import { Notice, Panel } from '../components/ui.jsx';
import { useAction } from '../hooks/useAction.js';

export function ChangePassword({ call, onChanged, required = false }) {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const action = useAction();
  function submit(event) {
    event.preventDefault();
    action.run(async () => {
      if (newPassword !== confirmation) throw Error('New passwords do not match.');
      await call('/auth/change-password', json('POST', { currentPassword, newPassword }));
      setCurrent(''); setNew(''); setConfirmation('');
      onChanged();
    });
  }
  return <Panel title="Change password" subtitle={required ? 'Replace your temporary password before accessing your workspace.' : 'Update your own password securely.'}>
    <form className="editor" onSubmit={submit}>
      <div className="formrow">
        <label>{required ? 'Temporary password' : 'Current password'}<input required type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrent(e.target.value)} /></label>
        <label>New password<input required minLength={12} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNew(e.target.value)} /></label>
        <label>Confirm new password<input required minLength={12} type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      </div>
      <p className="muted">Use at least 12 characters. All existing sessions will be signed out.</p>
      <Notice message={action.message} />
      <button className="primary" disabled={action.busy}>Save new password</button>
    </form>
  </Panel>;
}
