/**
 * FILE GUIDE: Foreground employee location reporting. The shared attendance and shift determine
 * eligibility; the request queue prevents stale writes from following a clear. Stop tracking
 * when the page becomes hidden or the component unmounts.
 */

import React, { useEffect, useRef, useState } from 'react';
import { json } from '../api.js';
import { createSerialQueue } from '../utils/requestState.js';
import { isShiftActive } from '../utils/shift.js';

const OPTIONS = { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 };

/** Explicit, foreground-only sharing. Do not even request GPS when attendance
 * is closed or the locally known shift has ended. The backend independently
 * rechecks the current shift, role, active attendance and sample freshness. */
export function Tracking({ call, shift, attendance }) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState('Off');
  const enqueue = useRef(createSerialQueue());
  const attendanceId = attendance?.active ? attendance._id : null;
  const start = shift?.start;
  const end = shift?.end;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let watcher = null;
    let generation = 0;
    let last = 0;
    let sending = false;
    let clearNeeded = false;
    const eligible = () =>
      alive &&
      attendanceId &&
      document.visibilityState === 'visible' &&
      isShiftActive({ start, end });

    const clear = () => {
      if (!clearNeeded) return;
      clearNeeded = false;
      // A clear follows any pending POST. Never retry a previous sample later.
      enqueue
        .current(() => call('/location', { method: 'DELETE', keepalive: true }))
        .catch(() => {});
    };
    const stop = () => {
      generation += 1;
      if (watcher !== null) navigator.geolocation?.clearWatch(watcher);
      watcher = null;
      last = 0;
      clear();
    };
    const sync = () => {
      if (!eligible()) {
        stop();
        if (alive)
          setStatus(attendanceId ? 'Paused — outside shift or hidden' : 'Paused — check in first');
        return;
      }
      if (!navigator.geolocation) {
        setStatus('GPS unavailable');
        return;
      }
      if (watcher !== null) return;
      const current = ++generation;
      const onPosition = (position) => {
        if (current !== generation || !eligible() || sending || Date.now() - last < 20000) return;
        last = Date.now();
        sending = true;
        clearNeeded = true;
        enqueue
          .current(async () => {
            // The tab may have hidden or the employee may have stopped sharing
            // while this sample was waiting behind another network request.
            if (current !== generation || !eligible()) return;
            const { latitude, longitude, accuracy } = position.coords;
            await call('/location', json('POST', { lat: latitude, lng: longitude, accuracy }));
            if (current === generation && eligible())
              setStatus('On · subject to server eligibility');
          })
          .catch(() => {
            if (current === generation && eligible()) setStatus('Offline — no new location');
          })
          .finally(() => {
            sending = false;
          });
      };
      const onError = () => {
        if (current !== generation || !alive) return;
        setStatus('GPS unavailable');
        clear();
      };
      watcher = navigator.geolocation.watchPosition(onPosition, onError, OPTIONS);
      // watchPosition may not emit when the employee is stationary. Refresh
      // every 30 seconds, not every animation frame or background task.
      heartbeat = () => {
        if (eligible() && watcher !== null)
          navigator.geolocation.getCurrentPosition(onPosition, onError, OPTIONS);
      };
      setStatus('Waiting for GPS…');
    };
    let heartbeat = () => {};
    const timer = setInterval(() => {
      sync();
      heartbeat();
    }, 30000);
    const onVisibility = () => sync();
    const onPageHide = () => stop();
    sync();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onVisibility);
    return () => {
      alive = false;
      clearInterval(timer);
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onVisibility);
    };
  }, [enabled, attendanceId, start, end, call]);

  return (
    <div className="tracking">
      <div>
        <strong>Foreground location: {enabled ? status : 'Off'}</strong>
        <small>
          Only while checked in, within your assigned shift, and with the app visible. No background
          tracking.
        </small>
      </div>
      <button
        className="secondary"
        disabled={!enabled && !attendanceId}
        onClick={() => setEnabled((value) => !value)}
      >
        {enabled ? 'Stop sharing' : 'Enable sharing'}
      </button>
    </div>
  );
}
