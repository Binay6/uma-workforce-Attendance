/**
 * FILE GUIDE: Shared mutation handler. The lock prevents rapid duplicate clicks while the busy/message
 * state gives feedback. Server-side uniqueness and concurrency checks remain necessary for
 * requests from multiple devices.
 */

import { useEffect, useRef, useState } from 'react';
import { createActionLock } from '../utils/requestState.js';

/** Prevent duplicate form actions before React has a chance to re-render.
 * Server indexes/version checks remain the final authority across devices. */
export function useAction() {
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(createActionLock());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run(fn) {
    if (!lock.current.acquire()) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await fn();
      if (mounted.current)
        setMessage({
          text: typeof result === 'string' ? result : result?.message || 'Saved successfully.',
        });
    } catch (error) {
      if (mounted.current) setMessage({ error: true, text: error.message });
    } finally {
      lock.current.release();
      if (mounted.current) setBusy(false);
    }
  }
  return { message, busy, run };
}
