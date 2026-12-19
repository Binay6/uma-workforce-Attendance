import React, { useState } from 'react';
import { json } from '../api.js';
import { Notice, Panel } from './ui.jsx';
import { useAction } from '../hooks/useAction.js';

/** Same form for a normal password change and forced recovery. */
export function ChangePassword({ call, recovery = false, onChanged }) {
  const [oldPassword, setOld] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmPassword, setConfirm] = useState('');
  const a = useAction();
  return <Panel title="Change password" subtitle={recovery ?
    'Enter your temporary password in the Old password field. Choose a private new password before continuing.' :
    'Enter your current password and choose a new one.'}>
    <form onSubmit={e => { e.preventDefault(); a.run(async () => {
      if (newPassword !== confirmPassword) throw Error('New passwords do not match.');
      await call('/auth/change-password', json('POST', { oldPassword, newPassword, confirmPassword }));
      setOld(''); setNew(''); setConfirm('');
      onChanged();
    }); }}>
      <label>Old password<input required autoComplete="current-password" type="password" value={oldPassword} onChange={e => setOld(e.target.value)} /></label>
      <label>New password<input required minLength={12} autoComplete="new-password" type="password" value={newPassword} onChange={e => setNew(e.target.value)} /></label>
      <label>Confirm new password<input required minLength={12} autoComplete="new-password" type="password" value={confirmPassword} onChange={e => setConfirm(e.target.value)} /></label>
      <Notice message={a.message} />
      <button className="primary" disabled={a.busy}>{a.busy ? 'Saving…' : 'Change password'}</button>
    </form>
  </Panel>;
}
