// 포네 티처 서비스 워커: 화면 파일은 저장해 두었다가 오프라인에서도 열고, 서버 호출(/api, /auth)은 건드리지 않는다.
const CACHE = 'pt-shell-v2';
const SHELL = ['/', '/teacher.js', '/logic.js', '/teacher.css', '/manifest.webmanifest', '/img/favicon.svg', '/img/icon-192.png', '/fonts/pretendard/pretendardvariable-dynamic-subset.css'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname === '/sw.js') return;
  e.respondWith((async () => {
    const key = req.mode === 'navigate' ? '/' : req;
    try { const res = await fetch(req.mode === 'navigate' ? '/' : req, { cache: 'no-cache' }); if (res.ok) { const c = await caches.open(CACHE); c.put(key, res.clone()); } return res; }
    catch { const hit = await caches.match(key, { ignoreSearch: true }); if (hit) return hit; throw new Error('offline'); }
  })());
});
