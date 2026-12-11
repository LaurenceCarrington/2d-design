// Caches the built editor and its bundled assets for offline reopening.
const CACHE_PREFIX = '2d-design-offline:' + self.registration.scope + ':';
const CACHE_NAME = CACHE_PREFIX + __CACHE_VERSION__;
const FILES = __PRECACHE_FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES.map((file) => new URL(file, self.registration.scope).href))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  // Keep the previous build for already-open tabs that still request its chunks.
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).slice(0, -1).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE_NAME)).match(new URL('index.html', self.registration.scope).href)));
    return;
  }
  // Static same-origin assets are identical regardless of the browser's Origin header.
  event.respondWith((async () => {
    const keys = (await caches.keys()).filter((key) => key.startsWith(CACHE_PREFIX));
    for (const key of [CACHE_NAME, ...keys.filter((key) => key !== CACHE_NAME).reverse()]) {
      const response = await (await caches.open(key)).match(request, { ignoreVary: true });
      if (response) return response;
    }
    return fetch(request);
  })());
});
