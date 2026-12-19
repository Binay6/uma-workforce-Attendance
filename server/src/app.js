/**
 * FILE GUIDE: Express application factory. Configure security middleware and register routes in order,
 * then attach the central error handler. The database/listener lifecycle belongs to index.js;
 * integration tests can instantiate this factory separately.
 */

import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { wrap } from './security.js';
import { errorHandler } from './middleware/errorHandler.js';
import { validateBody } from './middleware/validateBody.js';
import { registerAuthRoutes } from './routes/authRoutes.js';
import { registerStoresRoutes } from './routes/storesRoutes.js';
import { registerShiftsRoutes } from './routes/shiftsRoutes.js';
import { registerUsersRoutes } from './routes/usersRoutes.js';
import { registerAttendanceRoutes } from './routes/attendanceRoutes.js';
import { registerRequestsRoutes } from './routes/requestsRoutes.js';
import { registerCalendarRoutes } from './routes/calendarRoutes.js';
import { registerLocationRoutes } from './routes/locationRoutes.js';

/** Configure HTTP middleware, API routing and production SPA hosting. No database connection or listener is started here. */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { imgSrc: ["'self'", 'data:', 'blob:'], upgradeInsecureRequests: null },
      },
    }),
  );

  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));

  app.use(express.json({ limit: '2mb' }));

  const api = express.Router();

  app.use('/api', api);
  // Authenticated personal data must not be cached by intermediaries.

  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  api.use(wrap(validateBody));

  const route = (method, url, ...fns) => api[method](url, ...fns.map((fn) => wrap(fn)));

  api.get('/health', (req, res) => res.json({ ok: mongoose.connection.readyState === 1 }));

  registerAuthRoutes(route);

  registerStoresRoutes(route);

  registerShiftsRoutes(route);

  registerUsersRoutes(route);

  registerAttendanceRoutes(route);

  registerCalendarRoutes(route);

  registerRequestsRoutes(route);

  registerLocationRoutes(route);

  api.use((req, res) => res.status(404).json({ message: 'API route not found.' }));

  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));

  if (existsSync(dist)) {
    app.use(express.static(dist, { setHeaders(res, filename) {
      if (/[/\\](sw\.js|manifest\.webmanifest|index\.html)$/.test(filename)) res.setHeader('Cache-Control', 'no-cache');
    } }));

    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);

  return app;
}
