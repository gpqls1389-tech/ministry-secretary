// PHŌNĒ 계정으로 다른 포네 사이트(예: 포네 티처)에 로그인하게 해 주는 OIDC 호환 일부(Authorization Code + PKCE).
// Pro는 ID 제공자 역할만 한다. 환경 변수 OAUTH_TEACHER_URL(상대 사이트 주소)과 OAUTH_TEACHER_SECRET(32자 이상)이 모두 있을 때만 켜진다.
// 쿠키는 SameSite=Strict라 다른 사이트에서 넘어온 요청에는 실리지 않으므로, 동의 화면(/oauth/)은 Pro 안의 정적 화면이고
// 그 화면의 같은 출처 요청으로 로그인 여부를 확인한다.

const CODE_MS = 60_000;          // 승인 코드는 1분 안에 한 번만
const TOKEN_MS = 14 * 864e5;     // 액세스 토큰 14일(티처 사이트의 로그인 기간과 같음). 쓸 수 있는 곳은 사용자 정보와 /api/teacher/* 뿐이고, 로그아웃하면 바로 폐기한다.
const CLIENT_ID = 'phone-teacher';
const SCOPE = 'openid profile email';

const enc = new TextEncoder();
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha256 = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const sha256Hex = async s => [...(await sha256(s))].map(x => x.toString(16).padStart(2, '0')).join('');
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
const same = (a, b) => { // 길이와 상관없이 같은 시간에 비교(비밀 값 비교용)
  const x = enc.encode(String(a)), y = enc.encode(String(b)); let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0); return d === 0;
};

export const oauthEnabled = env => {
  const u = oauthOrigin(env);
  return !!(u && typeof env.OAUTH_TEACHER_SECRET === 'string' && env.OAUTH_TEACHER_SECRET.length >= 32);
};
export const teacherSiteUrl = env => (oauthEnabled(env) ? oauthOrigin(env) : ''); // 교사 초대 링크가 열릴 독립 사이트 주소(설정되어 있을 때만)
function oauthOrigin(env) { try { const u = new URL(String(env.OAUTH_TEACHER_URL || '')); return u.protocol === 'https:' || u.hostname === 'localhost' ? u.origin : ''; } catch { return ''; } }
const redirectOf = env => `${oauthOrigin(env)}/auth/callback`;

const ready = new WeakSet();
export async function ensureOauth(db) {
  if (ready.has(db)) return;
  const q = sql => db.prepare(sql).bind().run();
  await q('CREATE TABLE IF NOT EXISTS oauth_codes (code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, client_id TEXT NOT NULL, redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL)');
  await q('CREATE TABLE IF NOT EXISTS oauth_tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, client_id TEXT NOT NULL, scope TEXT NOT NULL, expires_at INTEGER NOT NULL)');
  ready.add(db);
}
export async function oauthPurge(db, userId) {
  await ensureOauth(db);
  await db.prepare('DELETE FROM oauth_codes WHERE user_id=?').bind(userId).run();
  await db.prepare('DELETE FROM oauth_tokens WHERE user_id=?').bind(userId).run();
}

// 티처 사이트가 서버끼리 부르는 /api/teacher/* 요청의 사용자. 토큰이 없거나 틀리면 null.
export async function bearerUser(db, request, now) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('Authorization') || ''); if (!m) return null;
  await ensureOauth(db);
  return db.prepare('SELECT u.id, u.email, u.name FROM oauth_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.expires_at>?').bind(await sha256Hex(m[1]), now).first();
}

export async function handleOauth({ db, env, user, request, url, path, method, now, body, json, HttpError, limited, fail, guard, ip }) {
  if (!oauthEnabled(env)) throw new HttpError(404, '찾을 수 없습니다.');
  await ensureOauth(db);
  const need = (cond, msg, status = 400) => { if (!cond) throw new HttpError(status, msg, { code: 'oauth' }); };
  const checkClient = (clientId, redirectUri) => { need(clientId === CLIENT_ID, '알 수 없는 사이트예요.'); need(redirectUri === redirectOf(env), '돌아갈 주소가 등록된 주소와 달라요.'); };

  if (path === '/api/oauth/client' && method === 'GET') { // 동의 화면이 보여 줄 사이트 이름(로그인 전에도 확인 가능)
    checkClient(url.searchParams.get('client_id'), url.searchParams.get('redirect_uri'));
    return json({ ok: true, name: '포네 티처', origin: oauthOrigin(env) });
  }

  if (path === '/api/oauth/approve' && method === 'POST') { // 로그인한 본인이 동의하면 1분짜리 코드를 주소에 실어 돌려보낸다
    need(user, '먼저 로그인해 주세요.', 401);
    const b = await body(request); checkClient(b.client_id, b.redirect_uri);
    need(b.code_challenge_method === 'S256' && /^[A-Za-z0-9_-]{43}$/.test(String(b.code_challenge || '')), '요청이 올바르지 않아요.');
    need(typeof b.state === 'string' && b.state.length >= 8 && b.state.length <= 200, '요청이 올바르지 않아요.');
    await guard(); // 정지된 계정은 막는다
    if (await limited(db, `oa:${user.id}`, 30, now)) throw new HttpError(429, '잠시 뒤에 다시 해 주세요.');
    await fail(db, `oa:${user.id}`, now, 3600e3);
    await db.prepare('DELETE FROM oauth_codes WHERE expires_at<?').bind(now).run();
    const code = random();
    await db.prepare('INSERT INTO oauth_codes(code_hash, user_id, client_id, redirect_uri, challenge, expires_at) VALUES(?,?,?,?,?,?)').bind(await sha256Hex(code), user.id, CLIENT_ID, b.redirect_uri, b.code_challenge, now + CODE_MS).run();
    const to = new URL(b.redirect_uri); to.searchParams.set('code', code); to.searchParams.set('state', b.state);
    return json({ ok: true, redirect: to.href });
  }

  if (path === '/api/oauth/token' && method === 'POST') { // 상대 사이트 서버가 코드를 사용자 정보로 바꾸는 곳(브라우저에서 부르지 않는다)
    if (await limited(db, `ot:${ip}`, 30, now)) throw new HttpError(429, '잠시 뒤에 다시 해 주세요.');
    const b = await body(request);
    const secretOk = same(b.client_secret || '', env.OAUTH_TEACHER_SECRET);
    const verifier = String(b.code_verifier || '');
    if (b.grant_type !== 'authorization_code' || b.client_id !== CLIENT_ID || !secretOk || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || typeof b.code !== 'string' || b.code.length > 100 || b.redirect_uri !== redirectOf(env)) { await fail(db, `ot:${ip}`, now); throw new HttpError(400, 'invalid_request', { code: 'oauth' }); }
    const row = await db.prepare('DELETE FROM oauth_codes WHERE code_hash=? RETURNING user_id, client_id, redirect_uri, challenge, expires_at').bind(await sha256Hex(b.code)).first(); // 한 번 쓰면 사라진다
    if (!row || row.expires_at <= now || row.client_id !== CLIENT_ID || row.redirect_uri !== b.redirect_uri || !same(b64url(await sha256(verifier)), row.challenge)) { await fail(db, `ot:${ip}`, now); throw new HttpError(400, 'invalid_grant', { code: 'oauth' }); }
    const u = await db.prepare('SELECT id, email, name FROM users WHERE id=?').bind(row.user_id).first(); need(u, 'invalid_grant');
    const token = random();
    await db.prepare('DELETE FROM oauth_tokens WHERE expires_at<?').bind(now).run();
    await db.prepare('INSERT INTO oauth_tokens(token_hash, user_id, client_id, scope, expires_at) VALUES(?,?,?,?,?)').bind(await sha256Hex(token), u.id, CLIENT_ID, SCOPE, now + TOKEN_MS).run();
    return json({ ok: true, access_token: token, token_type: 'Bearer', expires_in: TOKEN_MS / 1000, scope: SCOPE, user: { sub: u.id, email: u.email, name: u.name } });
  }

  if (path === '/api/oauth/userinfo' && method === 'GET') {
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('Authorization') || ''); need(m, 'invalid_token', 401);
    const r = await db.prepare('SELECT u.id, u.email, u.name FROM oauth_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.expires_at>?').bind(await sha256Hex(m[1]), now).first(); need(r, 'invalid_token', 401);
    return json({ ok: true, sub: r.id, email: r.email, name: r.name });
  }
  if (path === '/api/oauth/revoke' && method === 'POST') { // 티처에서 로그아웃하면 토큰을 바로 지운다
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('Authorization') || ''); need(m, 'invalid_token', 401);
    await db.prepare('DELETE FROM oauth_tokens WHERE token_hash=?').bind(await sha256Hex(m[1])).run();
    return json({ ok: true });
  }
  throw new HttpError(404, '찾을 수 없습니다.');
}
