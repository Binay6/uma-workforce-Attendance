/** Single common shift settings. The normal closing time is deliberately not prefilled. */
import React, { useState } from 'react';
import { Notice, Panel } from '../components/ui.jsx';
import { json } from '../api.js';
import { useAction } from '../hooks/useAction.js';
import { useLoad } from '../hooks/useLoad.js';

export function Shifts({ call }) {
  const r = useLoad(call, '/shifts'), a = useAction();
  const [draft, setDraft] = useState(null);
  const existing = r.data[0];
  const end = draft ?? existing?.end ?? '';
  return <Panel title="Common shift" subtitle="Applies to all employees. Existing attendance history is preserved.">
    <Notice message={a.message || (r.error ? {error:true,text:r.error} : null)} />
    <form onSubmit={e => {
      e.preventDefault();
      a.run(async () => {
        await call('/shifts' + (existing ? '/' + existing._id : ''),
          json(existing ? 'PATCH' : 'POST', { start:'10:00', end, maxBreaks:2 }));
        setDraft(null);
        await r.reload();
        return 'Common shift saved.';
      });
    }}>
      <div className="formrow">
        <label>Start (IST)<input type="time" value="10:00" readOnly /></label>
        <label>Normal end (IST)<input type="time" required min="10:01" value={end} onChange={e => setDraft(e.target.value)} /></label>
        <label>Daily breaks<input type="number" readOnly value={2} /></label>
      </div>
      <p className="muted">The scheduled closing time controls the tracking window. Automatic checkout at 11:59 PM is a separate rule.</p>
      <button className="primary" disabled={a.busy || !r.loaded || !!r.error || !end}>Save common shift</button>
    </form>
  </Panel>;
}
