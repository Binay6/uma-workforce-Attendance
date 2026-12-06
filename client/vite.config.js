/**
 * FILE GUIDE: Development/build settings for React. The dev proxy forwards /api requests to Express;
 * production serves the built client from the server.
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': 'https://uma-workforce-attendance.onrender.com' } } });
