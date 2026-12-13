/**
 * FILE GUIDE: Vite development proxy. Local API calls must reach the local
 * Express server, not the deployed production backend. Vercel production
 * rewrites are configured separately in vercel.json.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:4000',
    },
  },
});
