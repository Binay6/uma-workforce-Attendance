/**
 * FILE GUIDE: Common request-body protection. Reject invalid payload shapes before controllers interpret
 * fields; field-specific validation still belongs in the relevant service or controller.
 */

import { fail } from '../utils/errors.js';

/** All mutation endpoints consume JSON objects. Bodyless requests (such as
 * ending a break) are normalized to an empty object for compatibility. */
export function validateBody(req, res, next) {
  if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
    if (req.body === undefined) req.body = {};
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))
      fail(400, 'Request body must be a JSON object.');
  }
  next();
}
