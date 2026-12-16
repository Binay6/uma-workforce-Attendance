/**
 * FILE GUIDE: Backend process entry point. Validate configuration, connect MongoDB, initialize indexes,
 * run retention cleanup and only then accept requests. Shutdown drains requests before
 * closing the database.
 */

import mongoose from 'mongoose';
import { Attendance, Holiday, Request, Shift, Store, User } from './models.js';
import { closeOverdueAttendance } from './services/autoCheckout.js';
import { cleanup } from './services/cleanupService.js';
import { rejectDemoCredentials } from './services/productionGuard.js';
import { createApp } from './app.js';
import { validateConfig } from './config.js';

// Startup must finish connection, index creation and initial retention cleanup
// before accepting writes. In particular, unique attendance indexes protect
// against simultaneous check-ins across clients and processes.
validateConfig();
await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
await Promise.all([Store, Shift, User, Attendance, Request, Holiday].map((model) => model.init()));
await rejectDemoCredentials();
await cleanup();
await closeOverdueAttendance();
let closing = false;
const checkoutTimer = setInterval(async () => {
  if (closing) return;
  closing = true;
  try { await closeOverdueAttendance(); }
  catch (error) { console.error('Automatic checkout failed', { name: error.name, code: error.code }); }
  finally { closing = false; }
}, 15000);
checkoutTimer.unref();

// Skip overlapping cleanup runs rather than creating an unbounded job backlog.
let cleaning = false;
const timer = setInterval(async () => {
  if (cleaning) return;
  cleaning = true;
  try {
    await cleanup();
  } catch (error) {
    console.error('Retention cleanup failed', { name: error.name, code: error.code });
  } finally {
    cleaning = false;
  }
}, 60000);
timer.unref();

const server = createApp().listen(Number(process.env.PORT) || 4000, () =>
  console.log('Uma API ready'),
);
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  clearInterval(checkoutTimer);
  // Stop accepting new requests before disconnecting their database.
  const timeout = setTimeout(() => process.exit(1), 15000);
  timeout.unref();
  try {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await mongoose.disconnect();
    clearTimeout(timeout);
  } catch {
    process.exitCode = 1;
  }
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
