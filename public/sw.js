// 목회 비서 서비스 워커(MB12.24): 인터넷이 없어도 앱 화면을 열 수 있게 파일을 이 기기에 저장해 둔다.
// - 화면 파일(html·js·css 등): 인터넷이 되면 항상 최신을 받고(받은 것을 저장), 안 되면 저장해 둔 것을 쓴다 → 새 버전이 나오면 연결될 때 자동으로 바뀐다.
// - 글꼴·외부 라이브러리(fonts·vendor): 한 번 받으면 저장해 둔 것을 쓴다(파일이 바뀌지 않는 이름).
// - /api/ 는 절대 저장하지 않는다(로그인·데이터는 서버/앱이 따로 처리).
const CACHE = 'ms-shell-v3';
const TIMEOUT = 4000; // 연결이 느려도 4초 뒤에는 저장해 둔 화면으로 연다
const CACHE_WAIT = 1500; // 저장소가 멈춰도 화면은 열려야 한다: 저장본 읽기는 이만큼만 기다리고, 저장(쓰기)은 기다리지 않는다(MB12.43)

// 다른 주소로 넘겨진(redirected) 응답은 화면 열기에 그대로 쓸 수 없어(브라우저가 연결 실패로 처리) 내용만 옮겨 새 응답으로 만든다.
const clean = async res => (res && res.redirected ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers }) : res);
const keep = async (c, key, res) => { if (res && res.ok && res.type === 'basic') await c.put(key, await clean(res.clone())); };
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    try { const list = await (await fetch('precache.json', { cache: 'reload' })).json(); await Promise.all(list.map(async u => { try { await keep(c, new Request(u), await fetch(new Request(u, { cache: 'reload' }))); } catch { /* 하나가 실패해도 계속 */ } })); } catch { /* 목록을 못 받아도 설치는 진행(실행하면서 저장) */ }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => { e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })()); });

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
// 저장본 찾기: 저장소가 늦거나 오류면 없는 것으로 본다
const lookup = (key, opts) => withTimeout(caches.open(CACHE).then(c => c.match(key, opts)), CACHE_WAIT).catch(() => undefined);
// 저장은 응답을 먼저 보낸 뒤 뒤에서 한다
function save(e, key, res) {
  if (!(res && res.ok && res.type === 'basic')) return;
  const copy = res.clone();
  const done = caches.open(CACHE).then(c => keep(c, key, copy)).catch(() => { /* 저장 실패는 화면과 무관 */ });
  try { e.waitUntil(done); } catch { /* 이미 끝난 이벤트 */ }
}
async function networkFirst(e, req, fallbackKey) {
  // 화면 열기(navigate) 요청은 원래 요청의 헤더를 옮기지 않고 주소만으로 새로 받는다(설치 프로그램의 한글 이름이 든 헤더 때문에 실패하던 문제)
  const net = (async () => { const res = await clean(await fetch(fallbackKey ? req.url : req, { cache: 'no-cache' })); save(e, fallbackKey || req, res); return res; })();
  try { return await withTimeout(net, TIMEOUT); } catch {
    const hit = await lookup(fallbackKey || req, { ignoreSearch: true }); if (hit) return clean(hit);
    return net; // 저장본이 없으면 느려도 네트워크를 끝까지 기다린다(오프라인이면 여기서 오류)
  }
}
async function cacheFirst(e, req) {
  const hit = await lookup(req); if (hit) return hit;
  const res = await fetch(req); save(e, req, res); return res;
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // 서버 호출은 그대로 통과
  if (url.pathname === '/sw.js' || url.pathname === '/precache.json') return;
  if (url.pathname.startsWith('/privacy')) return; // 방침 같은 따로 있는 문서는 앱 화면 저장본을 덮어쓰지 않게 그대로 통과
  if (url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/vendor/')) { e.respondWith(cacheFirst(e, req)); return; }
  // Phone-Basic(/basic/)은 다른 화면이라 Pro의 첫 화면 저장본과 섞지 않는다
  // 다른 포네 사이트 로그인 화면(/oauth/)은 앱 화면이 아니라 따로 있는 정적 화면이라 저장본으로 바꿔치지 않는다
  if (req.mode === 'navigate' && (url.pathname === '/oauth' || url.pathname.startsWith('/oauth/'))) return;
  if (req.mode === 'navigate' && (url.pathname === '/basic' || url.pathname.startsWith('/basic/'))) { e.respondWith(networkFirst(e, req, new Request(url.pathname))); return; }
  // Phone-Teacher(/teacher/)도 따로 있는 화면이라 자기 첫 화면 저장본을 쓴다
  if (req.mode === 'navigate' && (url.pathname === '/teacher' || url.pathname.startsWith('/teacher/'))) { e.respondWith(networkFirst(e, req, new Request('teacher/index.html'))); return; }
  if (req.mode === 'navigate') { e.respondWith(networkFirst(e, req, new Request('index.html'))); return; } // 어느 주소로 열어도 같은 앱 화면
  e.respondWith(networkFirst(e, req));
});
