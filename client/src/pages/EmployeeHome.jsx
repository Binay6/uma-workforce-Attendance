/**
 * FILE GUIDE: Employee workday workflow. This page coordinates camera capture and GPS with existing
 * check-in, break and checkout endpoints. The shared current-attendance resource is refreshed
 * after mutations to keep location tracking consistent.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Badge, Empty, Notice, Panel, Stat, Table } from '../components/ui.jsx';
import { Profile } from './Profile.jsx';
import { gps, json, photo, time } from '../api.js';
import { useAction } from '../hooks/useAction.js';

/** Coordinate camera capture, GPS, and the employee attendance lifecycle. The API is authoritative for geofence and break validation. */
export function EmployeeHome({ call, me, current: cur }) {
  const a = useAction();
  const [selfie, setSelfie] = useState(''),
    [preview, setPreview] = useState(''),
    [camera, setCamera] = useState(false);
  const video = useRef(null),
    stream = useRef(null),
    cameraGeneration = useRef(0);
  const record = cur.data?._id ? cur.data : null,
    open = record?.active,
    breaking = record?.breaks?.some((b) => !b.end);
  // Increment the generation so a still-pending camera permission request cannot reopen the camera.
  function stopCam() {
    cameraGeneration.current += 1;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
  }
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState !== 'visible') stopCam();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      cameraGeneration.current += 1;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);
  // The browser asks for permission. A secure origin (HTTPS or localhost) is normally required.
  async function startCam() {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera requires localhost or HTTPS.');
    const generation = ++cameraGeneration.current;
    const captured = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user' },
      audio: false,
    });
    // Permission may be granted after leaving the page. Stop those tracks too.
    if (generation !== cameraGeneration.current || document.visibilityState !== 'visible') {
      captured.getTracks().forEach((track) => track.stop());
      throw Error('Camera request was cancelled.');
    }
    stream.current = captured;
    setCamera(true);
    return 'Camera opened. Capture your selfie.';
  }
  useEffect(() => {
    if (camera && video.current && stream.current) video.current.srcObject = stream.current;
  }, [camera]);
  // Draw one video frame to an off-screen canvas; the stream itself is never uploaded.
  function capture() {
    const v = video.current;
    if (!v?.videoWidth) return;
    const c = document.createElement('canvas'),
      scale = Math.min(1, 640 / v.videoWidth);
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const s = c.toDataURL('image/jpeg', 0.75);
    setSelfie(s);
    setPreview(s);
    stopCam();
  }
  // Refresh the shared attendance resource after every successful mutation.
  const act = (type) =>
    a.run(async () => {
      // Only check-in and checkout need fresh GPS; break actions use the active attendance record.
      const body = ['check-in', 'check-out', 'break-end'].includes(type) ? await gps() : {};
      if (type === 'check-in') {
        if (!selfie) throw Error('Capture a selfie first.');
        body.selfie = selfie;
      }
      try {
        const result = await call('/attendance/' + type, json('POST', body));
        setSelfie('');
        setPreview('');
        return result;
      } finally {
        // A 409 may mean another device already completed the action.
        await cur.reload();
      }
    });
  return (
    <>
      <div className="welcome">
        <div>
          <p className="eyebrow">YOUR WORKDAY</p>
          <h2>Hello, {me.name}</h2>
          <p>
            {me.store?.name || 'No assigned store'} · {me.shift?.name || 'No shift'}
          </p>
        </div>
        <Badge>
          {open
            ? breaking
              ? 'On break'
              : 'Checked in'
            : record
              ? 'Checked out'
              : 'Not checked in'}
        </Badge>
      </div>
      <div className="stats">
        <Stat label="Check-in" value={time(record?.checkIn)} />
        <Stat label="Check-out" value={time(record?.checkOut)} />
        <Stat
          label="Breaks used"
          value={`${record?.breaks?.length || 0} / ${record?.maxBreaks ?? me.maxBreaks ?? me.shift?.maxBreaks ?? 0}`}
        />
      </div>
      <Panel
        title="Mark attendance"
        subtitle="Check in, check out and end breaks within 150 m of an authorized store."
      >
        <Notice message={a.message || (cur.error ? { error: true, text: cur.error } : null)} />
        {!cur.loaded ? (
          <Empty>
            {cur.error ? 'Attendance unavailable. Refresh to retry.' : 'Loading attendance…'}
          </Empty>
        ) : !record ? (
          <>
            <div className="cameraarea">
              {camera ? (
                <>
                  <video ref={video} autoPlay playsInline muted />
                  <button className="primary" onClick={capture}>
                    Capture selfie
                  </button>
                  <button className="secondary" onClick={stopCam}>
                    Cancel camera
                  </button>
                </>
              ) : (
                <>
                  {preview && <img className="selfie" src={preview} alt="Selfie preview" />}
                  <button className="secondary" disabled={a.busy} onClick={() => a.run(startCam)}>
                    Open selfie camera
                  </button>
                  {import.meta.env.DEV && (
                    <label className="filelabel">
                      Device camera / image (demo fallback)
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={(e) =>
                          a.run(async () => {
                            const s = await photo(e.target.files[0]);
                            setSelfie(s);
                            setPreview(s);
                            return 'Selfie ready.';
                          })
                        }
                      />
                    </label>
                  )}
                </>
              )}
            </div>
            <button
              className="primary"
              disabled={a.busy || !selfie || !!cur.error}
              onClick={() => act('check-in')}
            >
              Check in with GPS
            </button>
          </>
        ) : open ? (
          <div className="actions">
            <button
              className="secondary"
              disabled={
                a.busy || !!cur.error || (!breaking && record.breaks.length >= record.maxBreaks)
              }
              onClick={() => act(breaking ? 'break-end' : 'break-start')}
            >
              {breaking ? 'End break' : 'Start break'}
            </button>
            <button
              className="primary"
              disabled={a.busy || !!cur.error || breaking}
              onClick={() => act('check-out')}
            >
              Check out with GPS
            </button>
          </div>
        ) : (
          <Empty>Attendance completed for today.</Empty>
        )}
      </Panel>
      {record?.breaks?.length > 0 && (
        <Panel title="Today's breaks">
          <Table
            headers={['Start', 'End', 'Duration']}
            rows={record.breaks.map((b) => [time(b.start), b.autoClosed ? `${time(b.end)} (system closed)` : time(b.end), b.end ? `${Math.round((new Date(b.end)-new Date(b.start))/60000)} min` : 'Ongoing'])}
          />
        </Panel>
      )}
      {record?.needsReview && <p className="muted">Automatic checkout at {time(record.checkOut)}; recorded hours require review.</p>}
      <Profile me={me} />
    </>
  );
}
