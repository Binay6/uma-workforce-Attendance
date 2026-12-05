/**
 * FILE GUIDE: Sign-in and self-registration forms. Successful authentication passes the token up to App;
 * registrations remain pending until approved by admin. Server-side credential validation is
 * authoritative.
 */

import React, { useState } from 'react';
import { Notice } from '../components/ui.jsx';
import { api, json } from '../api.js';
import { useAction } from '../hooks/useAction.js';

/** Authenticate using employee ID/password, or submit a new employee registration for admin approval. */
export function Login({ onLogin }) {
  const [register, setRegister] = useState(false),
    [employeeId, setEmployeeId] = useState(''),
    [name, setName] = useState(''),
    [password, setPassword] = useState('');
  const a = useAction();
  return (
    <div className="login">
      <div className="brandhero">
        <div className="logo">U</div>
        <p className="eyebrow">UMA ENTERPRISE</p>
        <h1>
          Workforce,
          <br />
          connected.
        </h1>
        <p>Attendance, shifts and leave management in one place.</p>
        <div className="herofoot">10 stores · One workforce</div>
      </div>
      <div className="loginform">
        <p className="eyebrow">EMPLOYEE PORTAL</p>
        <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
        <p className="muted">
          {register
            ? 'Your admin must approve your registration.'
            : 'Sign in with your employee ID.'}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            a.run(async () => {
              const result = await api(
                register ? '/auth/register' : '/auth/login',
                json('POST', { employeeId, name, password }),
              );
              if (register) {
                setRegister(false);
                return result;
              }
              onLogin(result.token);
            });
          }}
        >
          {register && (
            <label>
              Full name
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <label>
            Employee ID
            <input
              autoComplete="username"
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              placeholder="EMP001"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 8 : undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button disabled={a.busy} className="primary">
            {a.busy ? 'Please wait…' : register ? 'Register' : 'Sign in'}
          </button>
        </form>
        <Notice message={a.message} />
        <button className="link" onClick={() => setRegister(!register)}>
          {register ? 'Back to sign in' : 'New employee? Register'}
        </button>
      </div>
    </div>
  );
}
