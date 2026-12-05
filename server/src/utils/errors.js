/**
 * FILE GUIDE: HTTP error class and async route wrapper. Pass expected errors to central Express
 * middleware rather than leaking a stack trace to the browser.
 */

/** An expected business/validation failure with a safe HTTP response message. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export function fail(status, message) {
  throw new HttpError(status, message);
}

// Starting with a resolved promise also captures synchronous throws inside fn.
// Express 4 otherwise does not automatically handle rejected async handlers.
export const wrap = (fn) => (req, res, next) =>
  Promise.resolve()
    .then(() => fn(req, res, next))
    .catch(next);
