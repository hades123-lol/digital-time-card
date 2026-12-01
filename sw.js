/* Offline support. Fresh files are used when the network answers quickly, the saved copy otherwise.
   Your records are not stored here; updating the app never touches them. */
const CACHE = 'bundy-v1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'maskable-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bundy-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(request, { ignoreSearch: true }).then((hit) => hit || (request.mode === 'navigate' ? cache.match('index.html') : undefined));
    const fresh = fetch(request);
    // keep the saved copy up to date, even if it arrives after we have already answered
    event.waitUntil(fresh.then((response) => (response.ok ? cache.put(request, response.clone()) : null)).catch(() => {}));
    // a slow connection should not leave you staring at a blank screen
    const slow = new Promise((resolve) => setTimeout(resolve, 3000)).then(saved);
    try {
      const first = await Promise.race([fresh, slow.then((hit) => hit || fresh)]);
      if (!first.ok) return (await saved()) || first;
      return first;
    } catch (e) {
      return (await saved()) || Response.error();
    }
  })());
});
