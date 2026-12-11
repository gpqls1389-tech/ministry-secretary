import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { handle as pro } from '../functions/_lib/handler.js';
import { handle as site } from '../teacher-site/functions/_lib/handler.js';
import { call, envOf, signup, count } from './_community_util.js';

const SITE = 'https://teacher.test'; const SECRET = 's'.repeat(40);
const b64 = b => Buffer.from(b).toString('base64url');
function siteDb() {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON'); for (const m of ['0001_init', '0002_session_token', '0003_lesson_plans', '0004_rate']) db.exec(fs.readFileSync(new URL(`../teacher-site/migrations/${m}.sql`, import.meta.url), 'utf8'));
  return { raw: db, prepare: sql => { const st = db.prepare(sql); return { bind: (...a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => ({ meta: st.run(...a) }) }) }; } };
}
const world = async extra => {
  const env = envOf({ OAUTH_TEACHER_URL: SITE, OAUTH_TEACHER_SECRET: SECRET, ...extra }); const ck = await signup(env, 'pastor@church.kr', '김목사');
  const tenv = { DB: siteDb(), PRO_URL: 'https://pro.test', PRO_CLIENT_SECRET: SECRET, PRO_FETCH: (u, init) => pro(new Request(u.replace('https://pro.test', 'https://site.test'), init), env) };
  return { env, ck, tenv };
};
const S = (tenv, path, cookie) => site(new Request(SITE + path, { headers: cookie ? { Cookie: cookie } : {}, redirect: 'manual' }), tenv);
const cookieOf = res => (res.headers.get('Set-Cookie') || '').split(/,(?=\s*[A-Za-z_-]+=)/).map(x => x.split(';')[0].trim());
const start = async tenv => { // 티처에서 로그인 시작 → Pro로 가는 주소와 이 브라우저에 남는 쿠키
  const r = await S(tenv, '/auth/login'); assert.equal(r.status, 302); const to = new URL(r.headers.get('Location')); return { to, login: cookieOf(r).find(c => c.startsWith('__Host-pt_login=')) };
};
const approve = (env, ck, q, over = {}) => call(env, 'POST', '/api/oauth/approve', { cookie: ck, body: { client_id: q.get('client_id'), redirect_uri: q.get('redirect_uri'), state: q.get('state'), code_challenge: q.get('code_challenge'), code_challenge_method: 'S256', ...over } });

test('로그인 전체 흐름: 티처 → Pro 동의 → 티처 세션, Pro 쿠키는 공유하지 않는다', async () => {
  const { env, ck, tenv } = await world(); const { to, login } = await start(tenv);
  assert.equal(to.origin, 'https://pro.test'); assert.equal(to.pathname, '/oauth/');
  const info = await call(env, 'GET', `/api/oauth/client?client_id=phone-teacher&redirect_uri=${encodeURIComponent(to.searchParams.get('redirect_uri'))}`); assert.equal(info.json.name, '포네 티처');
  const ok = await approve(env, ck, to.searchParams); assert.equal(ok.status, 200);
  const back = new URL(ok.json.redirect); assert.equal(back.origin + back.pathname, `${SITE}/auth/callback`);
  const cb = await S(tenv, back.pathname + back.search, login); assert.equal(cb.status, 302); assert.equal(cb.headers.get('Location'), '/');
  const sess = cookieOf(cb).find(c => c.startsWith('__Host-pt_session=')); assert.ok(sess);
  const me = await (await S(tenv, '/api/me', sess)).json(); assert.equal(me.user.email, 'pastor@church.kr'); assert.equal(me.user.name, '김목사');
  assert.equal((await (await S(tenv, '/api/me')).json()).user, null);
  assert.ok(!sess.includes(ck.split('=')[1])); // Pro 세션 값을 그대로 쓰지 않는다
});

test('승인 코드는 한 번만, 다른 PKCE·다른 주소·틀린 비밀·만료는 거부', async () => {
  const { env, ck, tenv } = await world(); const { to, login } = await start(tenv); const q = to.searchParams;
  const issue = async () => new URL((await approve(env, ck, q)).json.redirect).searchParams.get('code');
  const tok = (code, o = {}) => call(env, 'POST', '/api/oauth/token', { origin: null, body: { grant_type: 'authorization_code', client_id: 'phone-teacher', client_secret: SECRET, code, code_verifier: login.split('=')[1].split('.')[1], redirect_uri: q.get('redirect_uri'), ...o } });
  const c1 = await issue(); assert.equal((await tok(c1)).status, 200); assert.equal((await tok(c1)).status, 400); // 재사용 불가
  assert.equal((await tok(await issue(), { client_secret: 'x'.repeat(40) })).status, 400);
  assert.equal((await tok(await issue(), { code_verifier: b64(crypto.randomBytes(40)) })).status, 400);
  assert.equal((await tok(await issue(), { redirect_uri: 'https://evil.test/auth/callback' })).status, 400);
  const late = await issue(); const t = await call(env, 'POST', '/api/oauth/token', { origin: null, now: Date.now() + 61_000, body: { grant_type: 'authorization_code', client_id: 'phone-teacher', client_secret: SECRET, code: late, code_verifier: login.split('=')[1].split('.')[1], redirect_uri: q.get('redirect_uri') } }); assert.equal(t.status, 400);
});

test('동의 단계: 로그인 필요, 등록되지 않은 주소·잘못된 PKCE 거부, 정지·삭제 계정', async () => {
  const { env, ck, tenv } = await world(); const { to } = await start(tenv); const q = to.searchParams;
  assert.equal((await approve(env, null, q)).status, 401);
  assert.equal((await approve(env, ck, q, { redirect_uri: 'https://evil.test/auth/callback' })).status, 400);
  assert.equal((await approve(env, ck, q, { code_challenge: 'short' })).status, 400);
  assert.equal((await approve(env, ck, q, { code_challenge_method: 'plain' })).status, 400);
  assert.equal((await call(env, 'GET', '/api/oauth/client?client_id=other&redirect_uri=x')).status, 400);
  await approve(env, ck, q); assert.equal(count(env, 'SELECT COUNT(*) AS c FROM oauth_codes'), 1);
  assert.equal((await call(env, 'POST', '/api/delete-account', { cookie: ck, body: { password: 'correct-horse-9' } })).status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) AS c FROM oauth_codes'), 0); // 계정을 지우면 함께 지워진다
});

test('티처 쪽: 남이 시작한 로그인·취소·Pro 장애는 세션을 만들지 않는다', async () => {
  const { env, ck, tenv } = await world(); const { to, login } = await start(tenv);
  const q = to.searchParams; const redirect = new URL((await approve(env, ck, q)).json.redirect);
  let r = await S(tenv, redirect.pathname + redirect.search); assert.match(r.headers.get('Location'), /login=expired/); // 쿠키 없음
  r = await S(tenv, `/auth/callback?code=x&state=wrong`, login); assert.match(r.headers.get('Location'), /login=expired/);
  r = await S(tenv, `/auth/callback?error=access_denied&state=${q.get('state')}`, login); assert.match(r.headers.get('Location'), /login=denied/);
  const down = { ...tenv, PRO_FETCH: async () => { throw new Error('down'); } };
  r = await S(down, redirect.pathname + redirect.search, login); assert.match(r.headers.get('Location'), /login=unavailable/);
  assert.equal(count({ DB: tenv.DB }, 'SELECT COUNT(*) AS c FROM sessions'), 0);
});

test('꺼져 있으면 Pro는 기존과 같다: 환경 변수가 없으면 oauth 경로는 404, 짧은 비밀도 켜지지 않음', async () => {
  const env = envOf(); await signup(env, 'a@church.kr'); assert.equal((await call(env, 'GET', '/api/oauth/client?client_id=phone-teacher&redirect_uri=x')).status, 404);
  const weak = envOf({ OAUTH_TEACHER_URL: SITE, OAUTH_TEACHER_SECRET: 'short' }); assert.equal((await call(weak, 'GET', '/api/oauth/client?client_id=phone-teacher&redirect_uri=x')).status, 404);
});

test('티처 로그아웃은 같은 출처만, 서비스 워커는 /oauth/를 앱 화면으로 바꾸지 않는다', async () => {
  const { env, ck, tenv } = await world(); const { to, login } = await start(tenv);
  const cb = await S(tenv, new URL((await approve(env, ck, to.searchParams)).json.redirect).pathname + new URL((await approve(env, ck, to.searchParams)).json.redirect).search, login);
  const sess = cookieOf(cb).find(c => c.startsWith('__Host-pt_session='));
  const out = (origin) => site(new Request(SITE + '/auth/logout', { method: 'POST', headers: { Cookie: sess, 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: '{}' }), tenv);
  assert.equal((await out('https://evil.test')).status, 403); assert.equal((await (await S(tenv, '/api/me', sess)).json()).user.email, 'pastor@church.kr');
  assert.equal((await out(SITE)).status, 200); assert.equal((await (await S(tenv, '/api/me', sess)).json()).user, null);
  assert.ok(fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8').includes("startsWith('/oauth/'))) return;"));
});

test('화면 파일: 로그인·티처 첫 화면에 인라인 스크립트가 없다', () => {
  for (const f of ['../public/oauth/index.html', '../teacher-site/public/index.html']) assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(fs.readFileSync(new URL(f, import.meta.url), 'utf8')), f);
  assert.ok(fs.readFileSync(new URL('../teacher-site/public/_headers', import.meta.url), 'utf8').includes("script-src 'self'"));
});

test('Pro의 /api/me: 교사 연동이 켜져 있고 티처 사이트가 설정된 때만 초대 링크 주소를 준다', async () => {
  const on = envOf({ TEACHER_ENABLED: '1', OAUTH_TEACHER_URL: SITE, OAUTH_TEACHER_SECRET: SECRET }); const ck = await signup(on, 'a@church.kr');
  assert.equal((await call(on, 'GET', '/api/me', { cookie: ck })).json.teacherUrl, SITE);
  const noSite = envOf({ TEACHER_ENABLED: '1' }); const c2 = await signup(noSite, 'b@church.kr'); assert.equal((await call(noSite, 'GET', '/api/me', { cookie: c2 })).json.teacherUrl, '');
  const off = envOf({ OAUTH_TEACHER_URL: SITE, OAUTH_TEACHER_SECRET: SECRET }); const c3 = await signup(off, 'c@church.kr'); assert.equal((await call(off, 'GET', '/api/me', { cookie: c3 })).json.teacherUrl, '');
});
