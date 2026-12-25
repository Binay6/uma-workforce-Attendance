/**
 * FILE GUIDE: React entry point. Mount the root App into the HTML root element; global CSS is imported
 * once here.
 */

import React from 'react';
import { App } from './App.jsx';
import { createRoot } from 'react-dom/client';
import './style.css';

// Mount the root component only; feature code lives in pages and shared modules.
createRoot(document.getElementById('root')).render(<App />);

// Install only the production service worker; Vite development stays cache-free.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .catch(() => console.warn('Installable app support unavailable; normal website still works.'));
  });
}
