import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle as pro } from '../functions/_lib/handler.js';
import { handle as site } from '../teacher-site/functions/_lib/handler.js';
import { call, envOf, signup } from './_community_util.js';

const SITE = 'https://teacher.test'; const SECRET = 's'.repeat(40);
function siteDb() {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON'); for (const m of ['0001_init', '0002_session_token']) db.exec(fs.readFileSync(new URL(`../teacher-site/migrations/${m}.sql`, import.meta.url), 'utf8'));
  return { raw: db, prepare: sql => { const st = db.prepare(sql); return { bind: (...a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => ({ meta: st.run(...a) }) }) }; } };
}
const cookies = res => (res.headers.get('Set-Cookie') || '').split(/,(?=\s*[A-Za-z_-]+=)/).map(x => x.split(';')[0].trim());
async function world() {
  const env = envOf({ OAUTH_TEACHER_URL: SITE, OAUTH_TEACHER_SECRET: SECRET, TEACHER_ENABLED: '1' });
  const tenv = { DB: siteDb(), PRO_URL: 'https://pro.test', PRO_CLIENT_SECRET: SECRET, PRO_FETCH: (u, init) => pro(new Request(u.replace('https://pro.test', 'https://site.test'), init), env) };
  const S = (method, path, cookie, body, origin) => site(new Request(SITE + path, { method, redirect: 'manual', headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(origin ? { Origin: origin } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), tenv);
  const login = async proCookie => { // 티처 → Pro 동의 → 티처 세션
    const r = await S('GET', '/auth/login'); const to = new URL(r.headers.get('Location')); const q = to.searchParams; const lc = cookies(r).find(c => c.startsWith('__Host-pt_login='));
    const ok = await call(env, 'POST', '/api/oauth/approve', { cookie: proCookie, body: { client_id: 'phone-teacher', redirect_uri: q.get('redirect_uri'), state: q.get('state'), code_challenge: q.get('code_challenge'), code_challenge_method: 'S256' } });
    const back = new URL(ok.json.redirect); const cb = await S('GET', back.pathname + back.search, lc); return cookies(cb).find(c => c.startsWith('__Host-pt_session='));
  };
  return { env, tenv, S, login, pastor: await signup(env, 'pastor@church.kr', '김목사'), teacher: await signup(env, 'teacher@church.kr', '이교사'), other: await signup(env, 'other@church.kr', '박목사') };
}
const packet = { students: [{ id: 5, name: '김가온', birthday: '03-02' }], services: [{ id: 9, date: '2026-12-06', title: '주일예배', attendance: {} }], notices: [] };

test('티처 사이트로 초대 → 승인 → 반 자료 → 출석 보내기 → Pro 받은 기록', async () => {
  const w = await world(); const sess = await w.login(w.teacher); assert.ok(sess);
  const inv = await call(w.env, 'POST', '/api/teacher/invites', { cookie: w.pastor, body: { name: '이교사', dept: '아동부', className: '3-1' } }); assert.equal(inv.status, 201);
  const acc = await w.S('POST', '/api/teacher/accept', sess, { code: inv.json.code }, SITE); assert.equal(acc.status, 201);
  const id = (await call(w.env, 'GET', '/api/teacher/links', { cookie: w.pastor })).json.items[0].id;
  assert.equal((await call(w.env, 'POST', `/api/teacher/links/${id}/approve`, { cookie: w.pastor, body: {} })).status, 200);
  assert.equal((await call(w.env, 'PUT', `/api/teacher/links/${id}/packet`, { cookie: w.pastor, body: packet })).status, 200);
  const cls = await (await w.S('GET', '/api/teacher/classes', sess)).json(); assert.equal(cls.items[0].className, '3-1');
  const cur = await (await w.S('GET', `/api/teacher/classes/${id}`, sess)).json(); assert.equal(cur.packet.students[0].name, '김가온');
  const sent = await w.S('POST', `/api/teacher/classes/${id}/records`, sess, { records: [{ kind: 'attendance', data: { service_id: 9, person_id: 5, present: true } }] }, SITE); assert.equal(sent.status, 201);
  assert.equal((await call(w.env, 'GET', '/api/teacher/inbox', { cookie: w.pastor })).json.items.length, 1);
});

test('격리·권한: 다른 교역자의 반·다른 교사·토큰으로 다른 Pro API는 못 본다', async () => {
  const w = await world(); const sess = await w.login(w.teacher);
  const inv = await call(w.env, 'POST', '/api/teacher/invites', { cookie: w.other, body: { name: '이교사', dept: '청년부', className: '1반' } });
  await w.S('POST', '/api/teacher/accept', sess, { code: inv.json.code }, SITE);
  assert.equal((await (await w.S('GET', '/api/teacher/links', sess)).json()).items?.length ?? 0, 0); // 교사는 교역자용 목록을 못 본다(내 연결로 비어 있음)
  const noLogin = await w.S('GET', '/api/teacher/classes'); assert.equal(noLogin.status, 401);
  // 토큰은 /api/teacher/* 말고는 Pro에서 쓸 수 없다
  const token = w.tenv.DB.raw.prepare('SELECT pro_token FROM sessions').get().pro_token; assert.ok(token.length > 20);
  const bearer = path => w.env && pro(new Request('https://site.test' + path, { headers: { Authorization: `Bearer ${token}` } }), w.env);
  assert.equal((await bearer('/api/state')).status, 401); assert.equal((await bearer('/api/history')).status, 401);
  assert.equal((await bearer('/api/teacher/classes')).status, 200);
  assert.equal((await w.S('POST', '/api/teacher/accept', sess, { code: 'x' }, 'https://evil.test')).status, 403); // 다른 사이트에서 오는 쓰기 요청 거부
  assert.equal((await w.S('POST', '/api/teacher/accept', sess, undefined)).status, 415);
});

test('로그아웃하면 Pro 토큰도 바로 폐기, 토큰이 거절되면 티처 세션도 끝난다', async () => {
  const w = await world(); const sess = await w.login(w.teacher);
  const token = w.tenv.DB.raw.prepare('SELECT pro_token FROM sessions').get().pro_token;
  const out = await w.S('POST', '/auth/logout', sess, {}, SITE); assert.equal(out.status, 200);
  const r = await pro(new Request('https://site.test/api/teacher/classes', { headers: { Authorization: `Bearer ${token}` } }), w.env); assert.equal(r.status, 401);
  const s2 = await w.login(w.teacher); w.env.DB.raw.exec('DELETE FROM oauth_tokens'); // Pro가 토큰을 받아주지 않으면
  assert.equal((await w.S('GET', '/api/teacher/classes', s2)).status, 401); assert.equal((await (await w.S('GET', '/api/me', s2)).json()).user, null); // 티처 세션도 끝난다
  const s3 = await w.login(w.teacher); w.tenv.DB.raw.exec("UPDATE sessions SET pro_token=''"); assert.equal((await w.S('GET', '/api/teacher/classes', s3)).status, 401); // 토큰 없는 옛 세션은 다시 로그인
});

test('Pro 쪽이 꺼져 있으면(OAUTH 없음) 토큰은 아무것도 열지 못한다', async () => {
  const env = envOf({ TEACHER_ENABLED: '1' }); await signup(env, 'a@church.kr');
  const r = await pro(new Request('https://site.test/api/teacher/classes', { headers: { Authorization: 'Bearer ' + 'a'.repeat(43) } }), env); assert.equal(r.status, 401);
});

test('티처 사이트가 쓰는 허용 목록 파일은 Pro와 같은 내용이다', () => {
  const r = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(r('../teacher-site/public/teachershare.js'), r('../public/js/teachershare.js'));
});
