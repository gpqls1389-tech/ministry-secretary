// 2단계 인증(TOTP, RFC 6238): 인증 앱(Google Authenticator·Microsoft Authenticator 등)의 6자리 코드. 선택 사항이며 관리자에게 권한다.
// 비밀 키는 서버에만 있고(D1), 복구 코드는 SHA-256만 저장한다. 같은 코드를 두 번 쓸 수 없고(재사용 방지), 틀리면 시도 횟수가 쌓인다.
const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;
export const b32 = u8 => { let bits = 0, v = 0, o = ''; for (const x of u8) { v = (v << 8) | x; bits += 8; while (bits >= 5) { o += A32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) o += A32[(v << (5 - bits)) & 31]; return o; };
export const unb32 = s => { let bits = 0, v = 0; const o = []; for (const c of String(s).toUpperCase().replace(/[\s=-]/g, '')) { const i = A32.indexOf(c); if (i < 0) throw new Error('bad base32'); v = (v << 5) | i; bits += 5; if (bits >= 8) { o.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Uint8Array.from(o); };
async function hmacSha1(key, msg) { const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, msg)); }
export async function totpAt(secret, step) {
  const msg = new Uint8Array(8); new DataView(msg.buffer).setUint32(4, step >>> 0); new DataView(msg.buffer).setUint32(0, Math.floor(step / 2 ** 32));
  const h = await hmacSha1(unb32(secret), msg); const o = h[19] & 15; const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}
// 맞는 코드면 그 코드의 시간 구간 번호를, 아니면 null. 앞뒤 30초 오차는 허용하고, lastStep 이하(이미 쓴 코드)는 거부한다.
export async function verifyTotp(secret, code, now, lastStep = 0) {
  const c = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) return null; const cur = Math.floor(now / 1000 / STEP);
  for (const d of [0, -1, 1]) { const s = cur + d; if (s > lastStep && (await totpAt(secret, s)) === c) return s; }
  return null;
}
export const newSecret = () => b32(crypto.getRandomValues(new Uint8Array(20)));
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
const newRecovery = () => { const a = b32(crypto.getRandomValues(new Uint8Array(7))).slice(0, 10); return `${a.slice(0, 5)}-${a.slice(5)}`; };
export const otpauth = (email, secret) => `otpauth://totp/${encodeURIComponent('포네')}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent('포네')}&algorithm=SHA1&digits=6&period=${STEP}`;

const ready = new WeakSet();
export async function ensureTotp(db) {
  if (ready.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS totp (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, secret TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, last_step INTEGER NOT NULL DEFAULT 0, recovery TEXT NOT NULL DEFAULT \'[]\', created_at INTEGER NOT NULL)').bind().run();
  ready.add(db);
}
export async function totpEnabled(db, userId) { await ensureTotp(db); const r = await db.prepare('SELECT enabled FROM totp WHERE user_id=?').bind(userId).first(); return !!(r && r.enabled); }
export async function totpPurge(db, userId) { await ensureTotp(db); await db.prepare('DELETE FROM totp WHERE user_id=?').bind(userId).run(); }

// 코드(인증 앱 6자리 또는 복구 코드)가 맞는지 확인하고, 썼으면 소비한다. 맞으면 true.
export async function consumeCode(db, userId, code, now) {
  await ensureTotp(db); const r = await db.prepare('SELECT secret, enabled, last_step, recovery FROM totp WHERE user_id=?').bind(userId).first(); if (!r || !r.enabled) return false;
  const step = await verifyTotp(r.secret, code, now, r.last_step);
  if (step) { await db.prepare('UPDATE totp SET last_step=? WHERE user_id=? AND last_step<?').bind(step, userId, step).run(); return true; }
  const rec = JSON.parse(r.recovery || '[]'); const h = await sha(String(code || '').trim().toUpperCase().replace(/\s/g, ''));
  if (rec.includes(h)) { await db.prepare('UPDATE totp SET recovery=? WHERE user_id=?').bind(JSON.stringify(rec.filter(x => x !== h)), userId).run(); return true; }
  return false;
}

// /api/totp 경로(로그인한 사용자 본인만)
export async function handleTotp({ db, user, path, method, now, body, request, json, HttpError, limited, fail, verifyPassword }) {
  if (!path.startsWith('/api/totp')) return null; await ensureTotp(db);
  const row = () => db.prepare('SELECT secret, enabled, recovery FROM totp WHERE user_id=?').bind(user.id).first();
  const gate = async () => { if (await limited(db, `pw:${user.id}`, 8, now)) throw new HttpError(429, '시도가 너무 많습니다. 잠시 후 다시 해 주세요.'); };
  if (path === '/api/totp' && method === 'GET') { const r = await row(); return json({ ok: true, enabled: !!(r && r.enabled), recovery: r && r.enabled ? JSON.parse(r.recovery).length : 0 }); }
  if (path === '/api/totp/setup' && method === 'POST') { // 비밀번호를 다시 확인한 뒤 새 비밀 키를 만든다(아직 켜지지 않음)
    const b = await body(request); await gate(); const u = await db.prepare('SELECT pw_hash FROM users WHERE id=?').bind(user.id).first();
    if (!(await verifyPassword(String(b.password || ''), u.pw_hash))) { await fail(db, `pw:${user.id}`, now); throw new HttpError(401, '비밀번호가 맞지 않습니다.'); }
    const cur = await row(); if (cur && cur.enabled) throw new HttpError(409, '이미 켜져 있어요. 다시 만들려면 먼저 끄세요.');
    const secret = newSecret(); await db.prepare('INSERT INTO totp(user_id,secret,enabled,last_step,recovery,created_at) VALUES(?,?,0,0,\'[]\',?) ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret, enabled=0, last_step=0, recovery=\'[]\', created_at=excluded.created_at').bind(user.id, secret, now).run();
    return json({ ok: true, secret, uri: otpauth(user.email, secret) });
  }
  if (path === '/api/totp/enable' && method === 'POST') { // 앱에 나온 6자리를 맞게 넣으면 켜지고, 복구 코드를 한 번만 보여 준다
    const b = await body(request); await gate(); const r = await row(); if (!r || r.enabled) throw new HttpError(409, '먼저 ‘2단계 인증 켜기’로 시작하세요.');
    const step = await verifyTotp(r.secret, b.code, now, 0); if (!step) { await fail(db, `pw:${user.id}`, now); throw new HttpError(400, '코드가 맞지 않아요. 앱에 보이는 6자리를 다시 입력하세요.'); }
    const codes = Array.from({ length: 8 }, newRecovery); const hashes = await Promise.all(codes.map(sha));
    await db.prepare('UPDATE totp SET enabled=1, last_step=?, recovery=? WHERE user_id=?').bind(step, JSON.stringify(hashes), user.id).run();
    return json({ ok: true, recovery: codes });
  }
  if (path === '/api/totp/disable' && method === 'POST') { // 비밀번호 + 인증 코드(또는 복구 코드)를 모두 확인해야 끌 수 있다
    const b = await body(request); await gate(); const r = await row(); if (!r) return json({ ok: true });
    const u = await db.prepare('SELECT pw_hash FROM users WHERE id=?').bind(user.id).first();
    if (!(await verifyPassword(String(b.password || ''), u.pw_hash))) { await fail(db, `pw:${user.id}`, now); throw new HttpError(401, '비밀번호가 맞지 않습니다.'); }
    if (r.enabled && !(await consumeCode(db, user.id, b.code, now))) { await fail(db, `pw:${user.id}`, now); throw new HttpError(401, '인증 코드가 맞지 않아요.'); }
    await db.prepare('DELETE FROM totp WHERE user_id=?').bind(user.id).run(); return json({ ok: true });
  }
  return null;
}
