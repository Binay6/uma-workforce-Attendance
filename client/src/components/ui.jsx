/**
 * FILE GUIDE: Shared presentation primitives. Updating these components changes all pages; keep semantic
 * labels, keyboard access and loading/error states intact. Table cells carry header labels
 * for the narrow-screen card layout.
 */

import React from 'react';

/** Show request results and validation errors consistently; role="status" also announces updates to assistive technology. */
export function Notice({ message }) {
  return message ? (
    <div role="status" className={'notice ' + (message.error ? 'error' : 'success')}>
      {message.text}
    </div>
  ) : null;
}

/** Keep empty states consistent instead of displaying a blank screen. */
export function Empty({ children = 'No records yet.' }) {
  return <div className="empty">{children}</div>;
}

/** Shared card layout used by all role dashboards. */
export function Panel({ title, subtitle, children, action }) {
  return (
    <section className="panel">
      <header className="panelhead">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Render attendance and request states with consistent styles. */
export function Badge({ children }) {
  return <span className={'badge ' + String(children).replaceAll(' ', '-')}>{children}</span>;
}

/** Small dashboard metric card. */
export function Stat({ label, value }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/** Shared table layout; the caller supplies domain-specific headers and cells. */
export function Table({ headers, rows }) {
  // On mobile, CSS reads data-label to render a compact label/value card for each row.
  return rows.length ? (
    <div className="tablewrap">
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            {headers.map((h, i) => (
              <th key={i} role="columnheader" scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r, i) => (
            <tr key={i} role="row">
              {r.map((v, j) => (
                <td key={j} role="cell" data-label={headers[j]}>
                  {v ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
