/**
 * FILE GUIDE: Application shell and session coordinator. Start here to understand sign-in, role-specific
 * navigation, and shared attendance state. Page components own their screen-specific UI; API
 * requests go through api.js. Keep the shared tracker mounted during employee navigation.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Holidays } from './pages/Holidays.jsx';
import { AttendanceCalendar } from './components/AttendanceCalendar.jsx';
import { AttendancePage } from './pages/AttendancePage.jsx';
import { EmployeeHome } from './pages/EmployeeHome.jsx';
import { Employees } from './pages/Employees.jsx';
import { Locations } from './pages/Locations.jsx';
import { Login } from './pages/Login.jsx';
import { Profile } from './pages/Profile.jsx';
import { ChangePassword } from './pages/ChangePassword.jsx';
import { Requests } from './pages/Requests.jsx';
import { Schedule } from './pages/Schedule.jsx';
import { Shifts } from './pages/Shifts.jsx';
import { StaffHome } from './pages/StaffHome.jsx';
import { Stores } from './pages/Stores.jsx';
import { Tracking } from './components/Tracking.jsx';
import { useLoad } from './hooks/useLoad.js';
import { api } from './api.js';

const NAV_ICONS = {
  Overview: '◫',
  Attendance: '◷',
  Requests: '▤',
  Employees: '♙',
  Stores: '⌖',
  Shifts: '◴',
  Holidays: '▦',
  'Live location': '◎',
  Schedule: '◴',
  'My profile': '♙',
  'Change password': '⚿',
};

/** One session and one current attendance resource are shared across screens.
 * The employee home and tracker cannot disagree after check-in/checkout. */
export function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('uma-token') || '');
  const [me, setMe] = useState(null);
  const [calendarRevision, setCalendarRevision] = useState(0);
  const [page, setPage] = useState('Overview');
  const [err, setErr] = useState('');
  const [loginNotice, setLoginNotice] = useState('');
  // Memoizing the API wrapper keeps dependent hooks from refetching on every render.
  const call = useCallback((path, options) => api(path, options, token), [token]);
  const employee = me?.role === 'employee';
  // Only employees have personal active attendance; a null path disables this request for staff.
  const current = useLoad(call, token && employee && !me?.mustChangePassword ? '/attendance/current' : null);

  useEffect(() => {
    if (!token) return;
    let live = true;
    const refreshProfile = async () => {
      try {
        const user = await call('/me');
        if (live) {
          setMe(user);
          setErr('');
        }
      } catch (error) {
        if (!live) return;
        if (error.status === 401 || error.status === 403) {
          setErr(error.message);
          sessionStorage.removeItem('uma-token');
          setToken('');
          setMe(null);
        } else {
          // A temporary connection error is not an authentication failure.
          setErr(error.message);
        }
      }
    };
    refreshProfile();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refreshProfile();
    }, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [token, call]);

  useEffect(() => {
    if (!employee || !token || me?.mustChangePassword) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') current.reload();
    };
    const timer = setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [employee, token, me?.mustChangePassword, current.reload]);

  function login(nextToken) {
    setLoginNotice('');
    sessionStorage.setItem('uma-token', nextToken);
    setMe(null);
    setErr('');
    setToken(nextToken);
    setPage('Overview');
  }

  function logout() {
    setLoginNotice('');
    // Unmounting Tracking queues its final clear with the old authorized call.
    // Do not wait for an unavailable network before closing the local session.
    sessionStorage.removeItem('uma-token');
    setToken('');
    setMe(null);
    setPage('Overview');
    setErr('');
  }

  function passwordChanged() {
    logout();
    setLoginNotice('Password changed. Sign in with your new password.');
  }

  if (!token)
    return (
      <>
        <Login onLogin={login} />
        {loginNotice && <div className="notice success" role="status">{loginNotice}</div>}
        {err && <div className="loginerror">{err}</div>}
      </>
    );
  if (!me)
    return (
      <div className="loading">
        {err ? (
          <>
            {err} <button onClick={logout}>Return to sign in</button>
          </>
        ) : (
          'Loading your workspace…'
        )}
      </div>
    );

  if (me.mustChangePassword) return <main>
    <ChangePassword call={call} onChanged={passwordChanged} required />
    <button className="secondary" onClick={logout}>Sign out</button>
  </main>;

  // Navigation improves usability, but the backend still authorizes each request independently.
  const tabs = employee
    ? ['Overview', 'Attendance', 'Requests', 'Schedule', 'My profile', 'Change password']
    : [
        'Overview',
        'Attendance',
        'Requests',
        'Employees',
        'Change password',
        ...(me.role === 'admin' ? ['Stores', 'Shifts', 'Holidays'] : []),
        ...(me.capabilities?.monitorLocations ? ['Live location'] : []),
      ];
  // If an administrator changes the user's role, render a safe page rather
  // than leaving a previously authorized screen visible.
  const activePage = tabs.includes(page) ? page : 'Overview';
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <div className="logo">U</div>
          <div>
            <strong>Uma Workforce</strong>
            <small>Enterprise portal</small>
          </div>
        </div>
        <div className="navlabel">WORKSPACE</div>
        <nav>
          {tabs.map((tab) => (
            <button
              key={tab}
              className={activePage === tab ? 'selected' : ''}
              onClick={() => setPage(tab)}
            >
              <span>{NAV_ICONS[tab]}</span>
              {tab}
            </button>
          ))}
        </nav>
        <div className="account">
          <div className="avatar">{me.name[0]}</div>
          <div>
            <strong>{me.name}</strong>
            <small>
              {me.role} · {me.employeeId}
            </small>
          </div>
        </div>
        <button className="logout" onClick={logout}>
          Sign out
        </button>
      </aside>
      <main>
        <div className="topbar">
          <div>
            <p className="eyebrow">UMA ENTERPRISE / {me.role.toUpperCase()}</p>
            <h1>{activePage}</h1>
          </div>
          <div className="date">
            {new Date().toLocaleDateString('en-IN', {
              timeZone: 'Asia/Kolkata',
              dateStyle: 'full',
            })}
          </div>
        </div>
        {err && (
          <div className="notice error" role="status">
            {err}
          </div>
        )}
        {employee && (
          <Tracking
            call={call}
            shift={me.shift}
            attendance={!current.error ? current.data : null}
          />
        )}
        {activePage === 'Overview' &&
          (employee ? (
            <EmployeeHome call={call} me={me} current={current} />
          ) : (
            <StaffHome call={call} me={me} setPage={setPage} />
          ))}
        {activePage === 'Attendance' && (
          <>
            <AttendanceCalendar call={call} me={me} revision={calendarRevision} />
            <AttendancePage
              call={call}
              me={me}
              token={token}
              onAttendanceChanged={() => setCalendarRevision((value) => value + 1)}
            />
          </>
        )}
        {activePage === 'Requests' && <Requests call={call} me={me} />}
        {activePage === 'Employees' && <Employees call={call} me={me} />}
        {activePage === 'Stores' && <Stores call={call} />}
        {activePage === 'Holidays' && <Holidays call={call} />}
        {activePage === 'Shifts' && <Shifts call={call} />}
        {activePage === 'Live location' && <Locations call={call} />}
        {activePage === 'Schedule' && <Schedule call={call} me={me} />}
        {activePage === 'Change password' && <ChangePassword call={call} onChanged={passwordChanged} />}
        {activePage === 'My profile' && <Profile me={me} />}
        <footer>Uma Workforce · All times shown in IST</footer>
      </main>
    </div>
  );
}
