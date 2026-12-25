/**
 * FILE GUIDE: Shared resource-loading hook. A request generation identifies the latest fetch, so
 * switching filters cannot render an older response. Keep the call and path dependencies
 * stable to prevent unnecessary requests.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createRequestGate } from '../utils/requestState.js';

/** Load one API resource. Abort is optional at the transport layer, but stale
 * responses can never overwrite current state or another date range. A null
 * path disables loading (useful for a role-specific resource). */
export function useLoad(call, path) {
  const [result, setResult] = useState({ path: null, call: null, data: undefined, error: '' });
  const gate = useRef(createRequestGate());
  const reload = useCallback(async () => {
    const ticket = gate.current.next();
    if (!path) return;
    setResult((previous) => ({
      path,
      call,
      data: previous.path === path && previous.call === call ? previous.data : undefined,
      error: '',
    }));
    try {
      const data = await call(path);
      if (gate.current.isCurrent(ticket)) setResult({ path, call, data, error: '' });
    } catch (error) {
      if (gate.current.isCurrent(ticket)) {
        setResult((previous) => ({ ...previous, error: error.message }));
      }
    }
  }, [call, path]);

  useEffect(() => {
    reload();
    return () => gate.current.invalidate();
  }, [reload]);

  const matching = result.path === path && result.call === call;
  return {
    data: matching ? (result.data ?? []) : [],
    loaded: matching && result.data !== undefined,
    error: matching ? result.error : '',
    reload,
  };
}
