/* THERMAL-9 offline service worker.
 * The build (vite.config.ts -> pwa-precache plugin) writes dist/sw.js from this file, filling in
 * the VERSION and PRECACHE placeholders below with the build id and the list of every file in dist.
 * - First visit downloads and caches the whole game (models, sounds, code) in the background.
 * - Afterwards everything is served from the cache, so the game runs with no network.
 * - index.html is network-first so a new deploy is picked up as soon as there is a connection.
 */
const VERSION = '__VERSION__';
const CACHE = 'thermal9-' + VERSION;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // 'no-cache' asks the server if the browser's copy is still current, so files the loading screen just
      // downloaded are not sent twice and a new deploy still replaces changed ones
      // one by one so a single failed file does not abort the whole install
      for (const url of PRECACHE) {
        try {
          await cache.add(new Request(url, { cache: 'no-cache' }));
        } catch (e) {
          /* skip */
        }
      }
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('thermal9-') && k !== CACHE && k !== CACHE + '-fonts').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Switzer comes from its CDN (the Thai font ships with the game): keep a copy so the UI looks right offline
  if (url.origin !== self.location.origin) {
    if (req.method === 'GET' && /fonts\.googleapis\.com|fonts\.gstatic\.com|fontshare\.com/.test(url.hostname)) {
      event.respondWith(
        caches.open(CACHE + '-fonts').then((c) =>
          c.match(req).then((hit) => hit || fetch(req).then((res) => (c.put(req, res.clone()), res)))
        )
      );
    }
    return;
  }

  // The game HEAD-checks optional models before loading them: answer from the cache when offline
  // accounts / cloud save always go to the network
  if (url.pathname.startsWith('/api/') || url.pathname === '/version.json') return;

  if (req.method === 'HEAD') {
    event.respondWith(
      fetch(req).catch(() =>
        caches.match(url.pathname).then((hit) => (hit ? new Response(null, { status: 200, headers: hit.headers }) : new Response(null, { status: 404 })))
      )
    );
    return;
  }
  if (req.method !== 'GET') return;

  const isPage = req.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html');
  if (isPage) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(url.pathname).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
    )
  );
});
