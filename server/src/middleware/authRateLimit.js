/**
 * FILE GUIDE: Limits repeated authentication attempts. Keep login/registration throttling enabled when
 * deploying behind a reverse proxy; verify proxy configuration for the real environment.
 */

import rateLimit from 'express-rate-limit';

/** Rate-limit registration and login attempts to reduce password guessing and registration abuse. */
export const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 30,

  standardHeaders: true,

  legacyHeaders: false,

  message: { message: 'Too many attempts. Try later.' },
});
