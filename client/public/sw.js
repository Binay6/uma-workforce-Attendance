/** PWA shell fallback only. Never cache API calls, HTML containing a live session,
 * images of employees, credentials, reports, or any other user-specific data.
 * Network-first navigation avoids retaining an outdated UI after deployment.
 */
const CACHE = 'uma-offline-v1';
const OFFLINE = '/offline.html';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE, { cache: 'reload' }))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('uma-offline-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/') ||
      event.request.method !== 'GET' || event.request.mode !== 'navigate') return;
  event.respondWith(fetch(event.request).catch(async () =>
    (await caches.match(OFFLINE)) || new Response('You are offline. Connect to continue.', { status: 503, headers: { 'Content-Type': 'text/plain' } })
  ));
});
