/**
 * FILE GUIDE: Sign-in and self-registration forms. Successful authentication passes the token up to App;
 * registrations remain pending until approved by admin. Server-side credential validation is
 * authoritative.
 */

import React, { useEffect, useState } from 'react';
import { InstallApp } from '../components/InstallApp.jsx';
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
  const [details, setDetails] = useState({ gender: '', birthDate: '', mobile: '', joiningDate: '', designation: '', payrollType: '', store: '' });
  const [stores, setStores] = useState([]);
  const [storeError, setStoreError] = useState('');
  const [loadingStores, setLoadingStores] = useState(false);
  const [storeAttempt, setStoreAttempt] = useState(0);
  const field = (key, value) => setDetails(previous => ({ ...previous, [key]: value }));
  // Fetch only public active-store names when registration opens.
  useEffect(() => {
    if (!register) return;
    let live = true;
    setLoadingStores(true);
    setStoreError('');
    api('/auth/stores').then(result => {
      if (live) setStores(result);
    }).catch(error => {
      if (live) setStoreError(error.message);
    }).finally(() => {
      if (live) setLoadingStores(false);
    });
    return () => { live = false; };
  }, [register, storeAttempt]);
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
            ? 'Your assigned store manager or admin must approve your registration.'
            : 'Sign in with your employee ID.'}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            a.run(async () => {
              const result = await api(
                register ? '/auth/register' : '/auth/login',
                json('POST', register ? { employeeId, name, password, ...details } : { employeeId, password }),
              );
              if (register) {
                setRegister(false);
                setPassword('');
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
          {register && (
            <>
              <label>Gender
                <select required value={details.gender} onChange={e => field('gender', e.target.value)}>
                  <option value="">Select</option>
                  {['Female', 'Male', 'Other', 'Prefer not to say'].map(value => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label>Date of birth<input required type="date" value={details.birthDate} onChange={e => field('birthDate', e.target.value)} /></label>
              <label>Mobile<input required type="tel" autoComplete="tel" value={details.mobile} onChange={e => field('mobile', e.target.value)} /></label>
              <label>Joining date<input required type="date" value={details.joiningDate} onChange={e => field('joiningDate', e.target.value)} /></label>
              <label>Designation<input required value={details.designation} onChange={e => field('designation', e.target.value)} /></label>
              <label>Payroll type
                <select required value={details.payrollType} onChange={e => field('payrollType', e.target.value)}>
                  <option value="">Select</option><option value="payroll">Payroll</option><option value="non-payroll">Non-payroll</option>
                </select>
              </label>
              <label>Assigned store
                <select required disabled={loadingStores || !!storeError} value={details.store} onChange={e => field('store', e.target.value)}>
                  <option value="">{loadingStores ? 'Loading stores…' : 'Select store'}</option>
                  {stores.map(store => <option key={store._id} value={store._id}>{store.name}</option>)}
                </select>
              </label>
              {storeError && <><Notice message={{ error: true, text: storeError }} /><button type="button" className="secondary" onClick={() => setStoreAttempt(x => x + 1)}>Retry stores</button></>}
            </>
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
              minLength={register ? 12 : undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button disabled={a.busy || (register && (loadingStores || !!storeError || !details.store))} className="primary">
            {a.busy ? 'Please wait…' : register ? 'Register' : 'Sign in'}
          </button>
        </form>
        <Notice message={a.message} />
        {!register && <p className="muted">Forgot your password? Ask your assigned store manager or admin for a temporary password. Managers should contact admin.</p>}
        <button className="link" onClick={() => setRegister(!register)}>
          {register ? 'Back to sign in' : 'New employee? Register'}
        </button>
        <InstallApp />
      </div>
    </div>
  );
}
