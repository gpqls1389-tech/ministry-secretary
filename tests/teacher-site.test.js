import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle as pro } from '../functions/_lib/handler.js';
import { handle as site } from '../teacher-site/functions/_lib/handler.js';
import { call, envOf, signup } from './_community_util.js';

const SITE = 'https://teacher.test'; const SECRET = 's'.repeat(40);
function siteDb() {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON'); for (const m of ['0001_init', '0002_session_token', '0003_lesson_plans', '0004_rate']) db.exec(fs.readFileSync(new URL(`../teacher-site/migrations/${m}.sql`, import.meta.url), 'utf8'));
  return { raw: db, prepare: sql => { const st = db.prepare(sql); return { bind: (...a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => ({ meta: st.run(...a) }) }) }; } };
}
const cookies = res => (res.headers.get('Set-Cookie') || '').split(/,(?=\s*[A-Za-z_-]+=)/).map(x => x.split(';')[0].trim());
async function world() {
  const env = envOf({ OAUTH_TEACHER_URL: SITE, OAUTH_TEACHER_SECRET: SECRET, TEACHER_ENABLED: '1' });
  const tenv = { DB: siteDb(), PRO_URL: 'https://pro.test', PRO_CLIENT_SECRET: SECRET, PREVIEW_CODE: 'ABCD-EFGH-2345-WXYZ-6789', PRO_FETCH: (u, init) => pro(new Request(u.replace('https://pro.test', 'https://site.test'), init), env) };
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

test('개인 공과 준비실: 본인 것만 만들고 고치고 지운다, 남의 것·로그인 전·다른 사이트 요청은 거부', async () => {
  const w = await world(); const a = await w.login(w.teacher); const b = await w.login(w.other);
  assert.equal((await w.S('GET', '/api/plans')).status, 401);
  const made = await w.S('POST', '/api/plans', a, { title: ' 다윗과  골리앗 ', scripture: '삼상 17장', age: '초등', minutes: 30, goal: '용기', body: 'x'.repeat(5000), evil: '<script>' }, SITE); assert.equal(made.status, 201);
  const id = (await made.json()).id; const got = await (await w.S('GET', `/api/plans/${id}`, a)).json();
  assert.equal(got.plan.title, '다윗과 골리앗'); assert.equal(got.plan.age, '초등'); assert.equal(got.plan.minutes, 30); assert.equal(got.plan.body.length, 1200); assert.equal(got.plan.evil, undefined);
  assert.equal((await w.S('PUT', `/api/plans/${id}`, a, { title: '다윗', age: '없는부서', minutes: 999 }, SITE)).status, 200);
  const re = (await (await w.S('GET', `/api/plans/${id}`, a)).json()).plan; assert.equal(re.age, ''); assert.equal(re.minutes, 0);
  const list = await (await w.S('GET', '/api/plans', a)).json(); assert.equal(list.items.length, 1); assert.equal(list.items[0].title, '다윗');
  assert.equal((await w.S('GET', `/api/plans/${id}`, b)).status, 404); assert.equal((await w.S('PUT', `/api/plans/${id}`, b, { title: '탈취' }, SITE)).status, 404); assert.equal((await w.S('DELETE', `/api/plans/${id}`, b, undefined, SITE)).status, 404);
  assert.equal((await (await w.S('GET', '/api/plans', b)).json()).items.length, 0);
  assert.equal((await w.S('POST', '/api/plans', a, { title: '나쁜 요청' }, 'https://evil.test')).status, 403);
  assert.equal((await w.S('POST', '/api/plans', a, { title: '' }, SITE)).status, 400);
  assert.equal((await w.S('DELETE', `/api/plans/${id}`, a, undefined, SITE)).status, 200); assert.equal((await w.S('GET', `/api/plans/${id}`, a)).status, 404);
});

test('개인 공과 준비실: 200개 한도, 계정이 지워지면 노트도 지워진다', async () => {
  const w = await world(); const a = await w.login(w.teacher);
  const sub = w.tenv.DB.raw.prepare('SELECT sub FROM accounts').get().sub;
  const ins = w.tenv.DB.raw.prepare("INSERT INTO lesson_plans(sub, title, body, created_at, updated_at) VALUES(?, 't', '{}', 1, 1)"); for (let i = 0; i < 200; i++) ins.run(sub);
  const over = await w.S('POST', '/api/plans', a, { title: '201번째' }, SITE); assert.equal(over.status, 409);
  w.tenv.DB.raw.prepare('DELETE FROM accounts WHERE sub=?').run(sub); assert.equal(w.tenv.DB.raw.prepare('SELECT COUNT(*) AS c FROM lesson_plans').get().c, 0);
});

test('관리자 미리보기: 코드로 샘플 화면만 열리고 실제 데이터·Pro·DB에는 닿지 않는다', async () => {
  const w = await world(); let proCalls = 0; const real = w.tenv.PRO_FETCH; w.tenv.PRO_FETCH = (u, i) => { proCalls++; return real(u, i); };
  const P = (path, cookie, method = 'GET', body) => w.S(method, path, cookie, body, method === 'GET' ? undefined : SITE);
  assert.equal((await P('/api/teacher/classes')).status, 401); // 코드 전에는 닫혀 있다
  assert.equal((await P('/auth/preview', undefined, 'POST', { code: 'WRONG-CODE' })).status, 401);
  const ok = await P('/auth/preview', undefined, 'POST', { code: 'abcd-efgh-2345-wxyz-6789' }); assert.equal(ok.status, 200); // 대소문자·하이픈 무시
  const ck = cookies(ok).find(c => c.startsWith('__Host-pt_preview=')); assert.ok(ck);
  const me = await (await P('/api/me', ck)).json(); assert.equal(me.user.preview, true); assert.equal((await (await P('/api/me')).json()).user, null);
  const cls = await (await P('/api/teacher/classes', ck)).json(); assert.equal(cls.items.length, 1);
  const cur = await (await P('/api/teacher/classes/1', ck)).json(); assert.equal(cur.packet.students.length, 8); assert.ok(cur.packet.services.some(s => s.lesson && s.lesson.title));
  assert.equal((await P('/api/teacher/classes/1/records', ck, 'POST', { records: [] })).status, 201);
  assert.equal((await P('/api/teacher/accept', ck, 'POST', { code: 'x' })).status, 403); assert.equal((await P('/api/teacher/links', ck)).status, 403); // 교역자 쪽·연결 기능은 막힘
  assert.equal((await (await P('/api/plans', ck)).json()).items.length, 2);
  assert.equal((await P('/api/plans', ck, 'POST', { title: '새 노트' })).status, 201);
  assert.equal(proCalls, 0); // Pro로 한 번도 보내지 않았다
  const raw = w.tenv.DB.raw; assert.equal(raw.prepare('SELECT COUNT(*) AS c FROM lesson_plans').get().c, 0); assert.equal(raw.prepare('SELECT COUNT(*) AS c FROM accounts').get().c, 0); assert.equal(raw.prepare('SELECT COUNT(*) AS c FROM sessions').get().c, 0);
  const bad = ck.replace(/\.[^.]+$/, '.AAAA'); assert.equal((await P('/api/teacher/classes', bad)).status, 401); // 값을 바꾸면 무효
  const [name, val] = ck.split('='); const [exp, sig] = val.split('.'); assert.equal((await P('/api/teacher/classes', `${name}=${Number(exp) + 99999999}.${sig}`)).status, 401);
  const old = await site(new Request(SITE + '/api/me', { headers: { Cookie: ck } }), w.tenv, Date.now() + 5 * 3600e3); assert.equal((await old.json()).user, null); // 4시간 뒤 만료
  const out = await P('/auth/logout', ck, 'POST', {}); assert.equal(out.status, 200); assert.ok((out.headers.get('Set-Cookie') || '').includes('pt_preview=;'));
});

test('관리자 미리보기: 코드가 없으면 꺼져 있고, 틀린 시도는 제한된다', async () => {
  const w = await world(); const tenv = { ...w.tenv }; delete tenv.PREVIEW_CODE;
  const off = await site(new Request(SITE + '/auth/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x' }) }), tenv); assert.equal(off.status, 404);
  const hit = code => site(new Request(SITE + '/auth/preview', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '5.5.5.5' }, body: JSON.stringify({ code }) }), w.tenv);
  for (let i = 0; i < 5; i++) assert.equal((await hit('no' + i)).status, 401);
  assert.equal((await hit('ABCD-EFGH-2345-WXYZ-6789')).status, 429); // 5번 틀리면 맞는 코드도 잠시 막힌다
  const weak = { ...w.tenv, PREVIEW_CODE: 'short' }; assert.equal((await site(new Request(SITE + '/auth/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'short' }) }), weak)).status, 404); // 짧은 코드는 켜지지 않는다
});
