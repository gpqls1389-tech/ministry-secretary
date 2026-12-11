// PHŌNĒ Teacher 서버. Pro와 따로 배포되는 독립 사이트이며, 로그인은 Pro(ID 제공자)의 OIDC 호환 흐름(Authorization Code + PKCE)을 쓰고
// 이 사이트는 자기 세션(자기 쿠키·자기 D1)을 따로 발급한다. Pro의 토큰이나 쿠키를 공유하지 않는다.
import { handlePlans } from './plans.js';
import { PREVIEW_USER, PREVIEW_SECONDS, previewOn, codeOk, previewToken, previewValid, previewApi } from './preview.js';
const SESSION_MS = 14 * 864e5;
const LOGIN_MS = 10 * 60e3;
const enc = new TextEncoder();
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = n => b64url(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const sha256Hex = async s => [...(await sha256(s))].map(x => x.toString(16).padStart(2, '0')).join('');
const same = (a, b) => { const x = enc.encode(String(a)), y = enc.encode(String(b)); let d = x.length ^ y.length; for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0); return d === 0; };
const SEC = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SEC, ...extra } });
const go = (to, cookies = []) => { const h = new Headers({ Location: to, ...SEC }); for (const c of cookies) h.append('Set-Cookie', c); return new Response(null, { status: 302, headers: h }); };
const cookieOf = (req, name) => { for (const p of (req.headers.get('Cookie') || '').split(/;\s*/)) { const i = p.indexOf('='); if (i > 0 && p.slice(0, i) === name) return p.slice(i + 1); } return ''; };
const SESSION = secure => (secure ? '__Host-pt_session' : 'pt_session');
const LOGIN = secure => (secure ? '__Host-pt_login' : 'pt_login');
const PREVIEW = secure => (secure ? '__Host-pt_preview' : 'pt_preview');
const setCookie = (secure, name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
const proOrigin = env => { try { return new URL(String(env.PRO_URL || '')).origin; } catch { return ''; } };

export async function currentAccount(db, request, secure, now) {
  const t = cookieOf(request, SESSION(secure)); if (!t) return null;
  return db.prepare('SELECT a.sub, a.email, a.name, s.pro_token FROM sessions s JOIN accounts a ON a.sub=s.sub WHERE s.token_hash=? AND s.expires_at>?').bind(await sha256Hex(t), now).first();
}

export async function handle(request, env, now = Date.now()) {
  const url = new URL(request.url); const path = url.pathname.replace(/\/+$/, '') || '/'; const secure = url.protocol === 'https:'; const method = request.method.toUpperCase();
  try {
    const pro = proOrigin(env);
    if (!env.DB || !pro || !env.PRO_CLIENT_SECRET) return json({ ok: false, error: '서버 설정이 끝나지 않았어요.' }, 503);
    const db = env.DB; const redirectUri = `${url.origin}/auth/callback`;
    const fetchPro = env.PRO_FETCH || fetch;
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    const limited = async (key, max) => { const r = await db.prepare('SELECT n, reset_at FROM rate WHERE key=?').bind(key).first(); return !!(r && r.reset_at > now && r.n >= max); };
    const failed = async (key, win) => { await db.prepare('INSERT INTO rate(key, n, reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n = CASE WHEN reset_at > ? THEN n + 1 ELSE 1 END, reset_at = CASE WHEN reset_at > ? THEN reset_at ELSE ? END').bind(key, now + win, now, now, now + win).run(); };

    if (path === '/auth/preview' && method === 'POST') { // 관리자 코드로 샘플 데이터 미리보기 열기(실제 정보에는 닿지 않는다)
      const origin = request.headers.get('Origin'); if (origin && origin !== url.origin) return json({ ok: false, error: '허용되지 않은 요청입니다.' }, 403);
      if (!(request.headers.get('Content-Type') || '').includes('application/json')) return json({ ok: false, error: 'JSON 요청만 받을 수 있습니다.' }, 415);
      if (!previewOn(env)) return json({ ok: false, error: '미리보기가 켜져 있지 않아요.' }, 404);
      if ((await limited(`pv:${ip}`, 5)) || (await limited('pv:all', 30))) return json({ ok: false, error: '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.' }, 429);
      const b = await request.json().catch(() => ({}));
      if (!codeOk(env, b.code)) { await failed(`pv:${ip}`, 15 * 60e3); await failed('pv:all', 3600e3); return json({ ok: false, error: '코드가 맞지 않아요.' }, 401); }
      return json({ ok: true }, 200, { 'Set-Cookie': setCookie(secure, PREVIEW(secure), await previewToken(env, now), PREVIEW_SECONDS) });
    }
    const inPreview = async () => previewOn(env) && (await previewValid(env, cookieOf(request, PREVIEW(secure)), now));

    if (path === '/auth/login' && method === 'GET') { // Pro의 로그인·동의 화면으로 보낸다(state·PKCE는 이 브라우저에만 남는다)
      const state = rand(24), verifier = rand(48); const challenge = b64url(await sha256(verifier));
      const to = new URL(`${pro}/oauth/`); for (const [k, v] of Object.entries({ client_id: 'phone-teacher', redirect_uri: redirectUri, state, code_challenge: challenge, code_challenge_method: 'S256' })) to.searchParams.set(k, v);
      return go(to.href, [setCookie(secure, LOGIN(secure), `${state}.${verifier}`, LOGIN_MS / 1000)]);
    }

    if (path === '/auth/callback' && method === 'GET') {
      const mine = cookieOf(request, LOGIN(secure)); const [state, verifier] = mine.split('.'); const clear = setCookie(secure, LOGIN(secure), '', 0);
      const back = reason => go(`/?login=${reason}`, [clear]);
      if (!state || !verifier || !same(url.searchParams.get('state') || '', state)) return back('expired'); // 내가 시작한 로그인이 아니면 버린다(CSRF·재사용 방지)
      if (url.searchParams.get('error')) return back('denied');
      const code = url.searchParams.get('code'); if (!code) return back('failed');
      let r; try {
        r = await fetchPro(`${pro}/api/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ grant_type: 'authorization_code', client_id: 'phone-teacher', client_secret: env.PRO_CLIENT_SECRET, code, code_verifier: verifier, redirect_uri: redirectUri }) });
      } catch { return back('unavailable'); }
      if (!r.ok) return back(r.status >= 500 ? 'unavailable' : 'failed');
      const t = await r.json().catch(() => null); const u = t && t.user; if (!u || typeof u.sub !== 'string' || !u.sub) return back('failed');
      await db.prepare('INSERT INTO accounts(sub, email, name, created_at) VALUES(?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email, name=excluded.name').bind(u.sub, String(u.email || '').slice(0, 254), String(u.name || '').slice(0, 40), now).run();
      const token = rand(32);
      await db.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now).run();
      await db.prepare('INSERT INTO sessions(token_hash, sub, created_at, expires_at, pro_token) VALUES(?,?,?,?,?)').bind(await sha256Hex(token), u.sub, now, now + SESSION_MS, String(t.access_token || '').slice(0, 100)).run();
      return go('/', [clear, setCookie(secure, SESSION(secure), token, SESSION_MS / 1000)]);
    }

    if (path === '/api/me' && method === 'GET') {
      const a = await currentAccount(db, request, secure, now);
      if (!a && (await inPreview())) return json({ ok: true, configured: true, user: PREVIEW_USER });
      return json({ ok: true, configured: true, user: a ? { email: a.email, name: a.name } : null });
    }

    if ((path === '/api/plans' || path.startsWith('/api/plans/') || path.startsWith('/api/teacher/')) && !(await currentAccount(db, request, secure, now)) && (await inPreview())) return previewApi({ path, method, now, json }); // 미리보기: 샘플 응답만(실제 데이터·Pro에 닿지 않음)
    if (path === '/api/plans' || path.startsWith('/api/plans/')) { // 개인 공과 준비실(교회 연결과 무관, 로그인한 본인 것만)
      const account = await currentAccount(db, request, secure, now); if (!account) return json({ ok: false, error: '로그인이 필요해요.' }, 401);
      if (method !== 'GET') {
        const origin = request.headers.get('Origin'); if (origin && origin !== url.origin) return json({ ok: false, error: '허용되지 않은 요청입니다.' }, 403);
        const sfs = request.headers.get('Sec-Fetch-Site'); if (sfs && sfs !== 'same-origin' && sfs !== 'none') return json({ ok: false, error: '허용되지 않은 요청입니다.' }, 403);
        if (method !== 'DELETE' && !(request.headers.get('Content-Type') || '').includes('application/json')) return json({ ok: false, error: 'JSON 요청만 받을 수 있습니다.' }, 415);
      }
      const readJson = async req => { const t = await req.text(); if (t.length > 20_000) throw Object.assign(new Error('big'), { status: 413 }); try { return JSON.parse(t); } catch { return {}; } };
      const res = await handlePlans({ db, account, request, path, method, now, json, readJson }); if (res) return res; return json({ ok: false, error: '찾을 수 없습니다.' }, 404);
    }
    if (path.startsWith('/api/teacher/')) { // 교사 연동 요청은 Pro로 그대로 전달한다(Pro가 연결·역할·반을 서버에서 확인). 브라우저는 Pro 토큰을 보지 못한다.
      const a = await currentAccount(db, request, secure, now); if (!a || !a.pro_token) return json({ ok: false, error: '로그인이 필요해요.' }, 401);
      if (method !== 'GET') {
        const origin = request.headers.get('Origin'); if (origin && origin !== url.origin) return json({ ok: false, error: '허용되지 않은 요청입니다.' }, 403);
        const sfs = request.headers.get('Sec-Fetch-Site'); if (sfs && sfs !== 'same-origin' && sfs !== 'none') return json({ ok: false, error: '허용되지 않은 요청입니다.' }, 403);
        if (!(request.headers.get('Content-Type') || '').includes('application/json')) return json({ ok: false, error: 'JSON 요청만 받을 수 있습니다.' }, 415);
      }
      const text = method === 'GET' ? undefined : await request.text(); if (text !== undefined && text.length > 100_000) return json({ ok: false, error: '요청이 너무 커요.' }, 413);
      let r; try { r = await fetchPro(`${pro}${path}${url.search}`, { method, headers: { Authorization: `Bearer ${a.pro_token}`, ...(text !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: text }); } catch { return json({ ok: false, error: '포네 서버에 연결하지 못했어요.' }, 502); }
      if (r.status === 401) { const t = cookieOf(request, SESSION(secure)); await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256Hex(t)).run(); } // Pro가 토큰을 받아주지 않으면 이 세션도 끝낸다
      const out = await r.text(); return new Response(out, { status: r.status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SEC } });
    }

    if (path === '/auth/logout' && method === 'POST') { // 같은 출처의 JSON 요청만(다른 사이트가 로그아웃시키지 못하게)
      const origin = request.headers.get('Origin'); if (origin && origin !== url.origin) return json({ ok: false, error: '허용되지 않은 요청입니다.' }, 403);
      if (!(request.headers.get('Content-Type') || '').includes('application/json')) return json({ ok: false, error: 'JSON 요청만 받을 수 있습니다.' }, 415);
      const t = cookieOf(request, SESSION(secure));
      if (t) { const a = await currentAccount(db, request, secure, now); if (a && a.pro_token) { try { await fetchPro(`${pro}/api/oauth/revoke`, { method: 'POST', headers: { Authorization: `Bearer ${a.pro_token}`, 'Content-Type': 'application/json' }, body: '{}' }); } catch { /* 토큰은 14일 뒤 어차피 만료 */ } } await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256Hex(t)).run(); }
      const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', ...SEC }); h.append('Set-Cookie', setCookie(secure, SESSION(secure), '', 0)); h.append('Set-Cookie', setCookie(secure, PREVIEW(secure), '', 0));
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: h });
    }
    return json({ ok: false, error: '찾을 수 없습니다.' }, 404);
  } catch (e) {
    if (e && e.status === 413) return json({ ok: false, error: '내용이 너무 길어요.' }, 413);
    return json({ ok: false, error: '서버에서 처리하지 못했어요.' }, 500);
  }
}
