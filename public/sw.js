// App-shell cache so the library opens offline. Books are NOT cached here:
// installed books live in IndexedDB, managed by src/lib/downloads.ts.
// The build replaces the asset list below (see vite.config.ts).
const ASSETS = self.__ASSETS || [];
const V = 'how-shell-' + (self.__BUILD || 'dev');
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(V).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg', './catalog.json', ...ASSETS])));
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('/books/') || u.hostname.endsWith('supabase.co')) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => {
    const net = fetch(e.request).then((r) => {
      if (r.ok && (u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com/.test(u.hostname))) { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); }
      return r;
    }).catch(() => hit || (e.request.mode === 'navigate' ? caches.match('./index.html', { ignoreVary: true }) : Response.error()));
    return hit || net;
  }));
});
