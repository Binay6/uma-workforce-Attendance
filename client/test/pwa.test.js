/** Test the PWA contract and worker logic without a physical phone. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = name => readFileSync(new URL('../public/' + name, import.meta.url));
test('install manifest references valid PNG icons and a standalone, root-scoped app', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(i => i.sizes === size+'x'+size);
    assert.ok(icon);
    const bytes = read(icon.src.slice(1));
    assert.equal(bytes.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), size);
    assert.equal(bytes.readUInt32BE(20), size);
  }
});
test('service worker caches only a generic offline page and never handles APIs or mutations', async () => {
  const events = new Map(), cached = [], deleted = [];
  let offline = false, claimed = false;
  const fallback = new Response('You are offline');
  runInNewContext(read('sw.js').toString(), {
    self: { location: { origin: 'https://example.test' }, clients: { claim: async () => { claimed = true; } },
      addEventListener: (name, fn) => events.set(name, fn) },
    caches: { open: async () => ({ add: async req => cached.push(new URL(req.url).pathname) }),
      keys: async () => ['uma-offline-old','other-app-cache','uma-offline-v1'],
      delete: async key => deleted.push(key), match: async path => path === '/offline.html' ? fallback : undefined },
    Request: class extends Request { constructor(path, options) { super(new URL(path,'https://example.test'), options); } },
    Response, URL,
    fetch: async () => { if (offline) throw Error('offline'); return new Response('live'); },
  });
  async function lifecycle(name) { let promise; events.get(name)({waitUntil: p => promise=p}); await promise; }
  await lifecycle('install'); await lifecycle('activate');
  assert.deepEqual(cached,['/offline.html']);
  assert.deepEqual(deleted,['uma-offline-old']);
  assert.ok(claimed);
  function request(path, method='GET', mode='navigate') {
    let response; events.get('fetch')({ request:{url:new URL(path,'https://example.test').href, method, mode}, respondWith:p=>response=p });
    return response;
  }
  for (const path of ['/api','/api/me','/api/attendance/check-in','/api/users/id/reset-password','https://other.test/']) assert.equal(request(path),undefined);
  assert.equal(request('/','POST'),undefined);
  assert.equal(request('/assets/app.js','GET','cors'),undefined);
  assert.equal(await (await request('/')).text(),'live');
  offline=true;
  assert.equal(await (await request('/')).text(),'You are offline');
});
