/**
 * Offline play. vite.config.ts fills in PRECACHE ({ path: content hash }) and writes this to
 * dist/sw.js. Every file is stored under its path and hash, so an update only downloads what
 * changed, and a new version waits next to the running one until the game is next started
 * (see register.ts): a game in progress never gets a mix of old and new files.
 */
const PRECACHE = __PRECACHE__;
const CACHE = 'tiny-trek';

const keyFor = (path) => new URL(`${path}?v=${PRECACHE[path]}`, self.registration.scope).toString();

async function sha(buffer) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  return [...d.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function store(cache, path) {
  const key = keyFor(path);
  if (await cache.match(key)) return;
  const res = await fetch(new URL(path, self.registration.scope), { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  const body = await res.arrayBuffer();
  // Right after a deploy the server can still hand out an old file: try again next time.
  if ((await sha(body)) !== PRECACHE[path]) throw new Error(`${path}: not this version`);
  const type = res.headers.get('content-type') ?? 'application/octet-stream';
  await cache.put(key, new Response(body, { headers: { 'content-type': type } }));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const queue = Object.keys(PRECACHE);
      const worker = async () => {
        for (let p = queue.shift(); p !== undefined; p = queue.shift()) await store(cache, p);
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const keep = new Set(Object.keys(PRECACHE).map(keyFor));
      for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'use-new-version') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  let path = decodeURIComponent(url.href.slice(self.registration.scope.length).split(/[?#]/)[0]);
  if (path === '') path = 'index.html';
  if (!Object.hasOwn(PRECACHE, path)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(keyFor(path))) ?? fetch(request);
    })(),
  );
});
