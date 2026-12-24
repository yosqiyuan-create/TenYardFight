// 通信できる時は常に新しい版、できない時は保存した版を使う
const CACHE = 'ten-yard-fight';
const FILES = ['./', './index.html', './style.css', './sprites.js', './sound.js', './game.js',
  './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.searchParams.has('check')) return;   // 更新ボタンの通信確認
  u.search = '';
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 5000);
    try {
      const r = await fetch(u.href, {cache: 'no-cache', signal: stop.signal});
      if (r.ok) { await c.put(u.href, r.clone()); return r; }
      return (await c.match(u.href)) || r;
    } catch (err) {
      return (await c.match(u.href)) || Response.error();
    } finally { clearTimeout(timer); }
  })());
});
