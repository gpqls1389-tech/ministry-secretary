import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../functions/_lib/handler.js';
import { createStore } from '../public/js/store.js';
import { SHARE_KINDS, cleanShare, buildShare, listSources, shareText, importShare } from '../public/js/churchshare.js';
import { ADMIN_FORMS } from '../public/js/admin.js';
import { joinAs } from './_signup_util.js';

function fakeD1() {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON'); db.exec(fs.readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  return { raw: db, prepare: sql => { const st = db.prepare(sql); return { bind: (...a) => ({ first: async () => st.get(...a) || null, all: async () => ({ results: st.all(...a) }), run: async () => ({ success: true, meta: { changes: Number(st.run(...a).changes) } }) }) }; } };
}
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const BASE = 'https://site.test'; const INV = 'invite-xyz-12345'; const PW = 'correct-horse-9';
async function call(env, method, path, { body, cookie, ip = '1.1.1.1' } = {}) {
  const headers = { 'CF-Connecting-IP': ip, Origin: BASE }; if (cookie) headers.Cookie = cookie; if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const res = await handle(new Request(BASE + path, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }), env);
  const sc = res.headers.get('Set-Cookie'); return { status: res.status, json: await res.json(), cookie: sc ? sc.split(';')[0] : null };
}
let ipn = 0;
async function signup(env, email, church) { const r = await joinAs(call, env, email, { name: email.split('@')[0], password: PW, church, ip: `9.9.9.${++ipn}` }); assert.equal(r.status, 201, JSON.stringify(r.json)); return r.cookie; }
async function world() {
  const env = { DB: fakeD1(), INVITE_CODE: INV };
  const a = await signup(env, 'a@x.kr'); const made = await call(env, 'POST', '/api/church', { cookie: a, body: { name: '새빛교회', person: '가 목사' } }); assert.equal(made.status, 201);
  const b = await signup(env, 'b@x.kr', made.json.code.toLowerCase()); // 교회 코드로 가입하면 바로 참여
  const out = await signup(env, 'o@x.kr'); const other = await call(env, 'POST', '/api/church', { cookie: out, body: { name: '다른교회', person: '남' } });
  return { env, a, b, out, code: made.json.code, otherCode: other.json.code };
}
const order = { title: '주일 순서', type: 'regular', time: '11:00', note: '', blocks: [{ kind: 'item', title: '찬양', min: 10, who: '홍길동' }] };
const shareBody = (extra = {}) => ({ kind: 'order', key: 'order-5', title: '주일 순서', summary: '', data: order, ...extra });
const count = (env, t) => env.DB.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;

test('교회 공간: 로그인·참여가 필요하고, 코드로 가입·참여하며, 코드 원문은 저장하지 않는다', async () => {
  const { env, a, b, code } = await world();
  assert.equal((await call(env, 'GET', '/api/church')).status, 401);
  const info = await call(env, 'GET', '/api/church', { cookie: b }); assert.equal(info.json.church.name, '새빛교회'); assert.equal(info.json.church.members, 2); assert.equal(info.json.me.admin, false);
  const c = await signup(env, 'c@x.kr'); assert.equal((await call(env, 'GET', '/api/church/shares', { cookie: c })).status, 403);
  assert.equal((await call(env, 'POST', '/api/church/join', { cookie: c, body: { code: 'AAAA-BBBB-CCCC', person: '다' } })).status, 403);
  assert.equal((await call(env, 'POST', '/api/church/join', { cookie: c, body: { code, person: '다' } })).status, 201);
  assert.equal((await call(env, 'POST', '/api/church/join', { cookie: c, body: { code, person: '다' } })).status, 409);
  assert.ok(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM churches').all()).includes(code));
  assert.equal((await call(env, 'POST', '/api/church/invite', { cookie: b })).status, 403);
  const next = await call(env, 'POST', '/api/church/invite', { cookie: a }); assert.equal(next.status, 200);
  const d = await signup(env, 'd@x.kr'); assert.equal((await call(env, 'POST', '/api/church/join', { cookie: d, body: { code, person: '라' } })).status, 403, '이전 코드는 못 쓴다');
});

test('자료실: 다른 교회는 보지도 고치지도 못하고, 재시도는 한 건이며, 허용한 칸만 저장한다', async () => {
  const { env, a, b, out } = await world();
  const p1 = await call(env, 'POST', '/api/church/shares', { cookie: a, body: shareBody({ data: { ...order, people: ['비밀'], visits: ['비밀'] } }) }); assert.equal(p1.status, 201);
  const p2 = await call(env, 'POST', '/api/church/shares', { cookie: a, body: shareBody({ title: '주일 순서(수정)' }) }); assert.equal(p2.json.id, p1.json.id); assert.equal(p2.json.updated, true); assert.equal(count(env, 'church_shares'), 1);
  assert.ok(!env.DB.raw.prepare('SELECT body FROM church_shares').get().body.includes('비밀'));
  const id = p1.json.id; const seen = await call(env, 'GET', '/api/church/shares/' + id, { cookie: b }); assert.equal(seen.json.share.title, '주일 순서(수정)'); assert.equal(seen.json.share.views, 1); assert.equal(seen.json.share.key, undefined);
  assert.ok(!JSON.stringify(seen.json).includes('@x.kr'));
  assert.equal((await call(env, 'GET', '/api/church/shares', { cookie: out })).json.items.length, 0);
  for (const [m, path] of [['GET', `/api/church/shares/${id}`], ['DELETE', `/api/church/shares/${id}`], ['POST', `/api/church/shares/${id}/imported`]]) assert.equal((await call(env, m, path, { cookie: out })).status, 404, m + path);
  assert.equal((await call(env, 'POST', '/api/church/comments', { cookie: out, body: { kind: 'share', id, body: '침입' } })).status, 404);
  assert.equal((await call(env, 'DELETE', '/api/church/shares/' + id, { cookie: b })).status, 403);
  assert.equal((await call(env, 'POST', '/api/church/shares', { cookie: a, body: shareBody({ kind: 'visit', key: 'visit-1' }) })).status, 422);
  assert.equal((await call(env, 'GET', '/api/church/shares?q=' + encodeURIComponent('수정'), { cookie: b })).json.items.length, 1);
  assert.equal((await call(env, 'GET', '/api/church/shares?kind=sermon', { cookie: b })).json.items.length, 0);
});

test('부서 공개: 부서는 관리자만 정하고, 다른 부서에는 보이지 않는다', async () => {
  const { env, a, b, code } = await world(); const c = await signup(env, 'c@x.kr', code);
  assert.equal((await call(env, 'POST', '/api/church/shares', { cookie: b, body: shareBody({ deptOnly: true }) })).status, 400, '부서가 없으면 부서 공개 불가');
  const ms = (await call(env, 'GET', '/api/church/members', { cookie: a })).json.items; const idOf = n => ms.find(x => x.name === n).id;
  assert.equal((await call(env, 'PUT', '/api/church/members/' + idOf('b'), { cookie: b, body: { dept: '아동부' } })).status, 403);
  await call(env, 'PUT', '/api/church/members/' + idOf('b'), { cookie: a, body: { dept: '아동부' } });
  const p = await call(env, 'POST', '/api/church/shares', { cookie: b, body: shareBody({ deptOnly: true }) }); assert.equal(p.status, 201);
  assert.equal((await call(env, 'GET', '/api/church/shares/' + p.json.id, { cookie: c })).status, 404);
  assert.equal((await call(env, 'GET', '/api/church/shares/' + p.json.id, { cookie: a })).status, 200, '교회 관리자는 볼 수 있다');
  await call(env, 'PUT', '/api/church/members/' + idOf('c'), { cookie: a, body: { dept: '아동부' } });
  assert.equal((await call(env, 'GET', '/api/church/shares', { cookie: c })).json.items.length, 1);
  assert.equal((await call(env, 'PUT', '/api/church/members/' + idOf('가 목사'), { cookie: a, body: { admin: false } })).status, 400, '마지막 관리자');
});

test('활동 소식·댓글·기도, 나가기와 계정 삭제 정리', async () => {
  const { env, a, b, out } = await world();
  assert.equal((await call(env, 'POST', '/api/church/posts', { cookie: b, body: { title: '성경학교', body: '준비를 시작해요' } })).status, 201);
  const id = (await call(env, 'GET', '/api/church/posts', { cookie: a })).json.items[0].id;
  assert.equal((await call(env, 'GET', '/api/church/posts/' + id, { cookie: out })).status, 404);
  await call(env, 'POST', `/api/church/posts/${id}/pray`, { cookie: a, body: { on: true } }); await call(env, 'POST', `/api/church/posts/${id}/pray`, { cookie: a, body: { on: true } });
  assert.equal((await call(env, 'POST', '/api/church/comments', { cookie: a, body: { kind: 'post', id, body: '응원합니다' } })).status, 201);
  const d = await call(env, 'GET', '/api/church/posts/' + id, { cookie: b }); assert.equal(d.json.post.prays, 1); assert.equal(d.json.comments.length, 1);
  await call(env, 'POST', '/api/church/shares', { cookie: a, body: shareBody() });
  assert.equal((await call(env, 'POST', '/api/church/leave', { cookie: a })).status, 200);
  assert.equal(count(env, 'church_shares'), 0); assert.equal(count(env, 'church_comments'), 0); assert.equal(count(env, 'church_prays'), 0);
  assert.equal((await call(env, 'GET', '/api/church', { cookie: b })).json.me.admin, true, '남은 사람이 관리자를 이어받는다');
  assert.equal((await call(env, 'POST', '/api/delete-account', { cookie: b, body: { password: PW } })).status, 200);
  assert.equal(count(env, 'church_posts'), 0); assert.equal(count(env, 'churches'), 1, '아무도 없는 교회 공간은 지운다');
});

test('내 자료에서 허용한 칸만 골라 나누고, 받은 자료는 복사본으로 들어간다', () => {
  const st = createStore(mem(), () => '2026-12-04'); const dept = st.depts()[0].id;
  const ev = st.saveEvent({ dept_id: dept, title: '여름성경학교', start_date: '2027-07-20', end_date: '2027-07-21', owner: '담당자비밀', expected_budget: 777000 });
  st.addTask(ev, '장소 확인', '2027-07-10', '담당자비밀'); st.addSupply(ev, '명찰');
  const e = buildShare(st, 'event', ev); assert.ok(!JSON.stringify(e).includes('담당자비밀') && !JSON.stringify(e).includes('777000')); assert.equal(e.tasks[0].offset, -10);
  const r = importShare(st, 'event', e, { deptId: dept, from: '가 목사', startDate: '2028-07-18' });
  const nid = Number(r.hash.split('/')[1]); const S = st.get(); assert.equal(S.events.find(x => x.id === nid).end_date, '2028-07-19'); assert.equal(S.tasks.find(t => t.event_id === nid).due, '2028-07-08');
  const o = st.saveOrder({ ...order, dept_id: dept }); assert.ok(!JSON.stringify(buildShare(st, 'order', o)).includes('홍길동')); assert.ok(JSON.stringify(buildShare(st, 'order', o, { who: true })).includes('홍길동'));
  const s = st.saveSermon({ dept_id: dept, title: '선한 목자', scripture: '요 10:1-18', passage: '옮겨적은본문', study: { context: '연구비밀' }, refs: [{ title: '서가비밀' }], blocks: [{ title: '도입', memo: '원고' }] });
  const sd = buildShare(st, 'sermon', s); assert.ok(!/옮겨적은본문|연구비밀|서가비밀/.test(JSON.stringify(sd))); assert.match(shareText('sermon', sd), /원고/);
  assert.match(importShare(st, 'sermon', sd, { deptId: dept, from: '가' }).hash, /^#sermon\/\d+$/);
  assert.match(importShare(st, 'order', buildShare(st, 'order', o), { deptId: dept }).hash, /^#worship\//);
  const cu = st.saveCurriculum({ name: '우리 교재', years: 1, lessons: [{ year: 1, no: 1, title: '창조' }] });
  assert.match(importShare(st, 'curriculum', buildShare(st, 'curriculum', cu), { deptId: dept }).hash, /^#curriculum\//);
  const doc = st.saveDoc({ form: ADMIN_FORMS[0].key, dept_id: dept, title: '계획서', values: { motto: '표어' } });
  assert.match(importShare(st, 'doc', buildShare(st, 'doc', doc), { deptId: dept }).hash, /^#doc\//);
  for (const k of Object.keys(SHARE_KINDS)) assert.ok(listSources(st, k).every(x => x.key.startsWith(k + '-')));
  assert.throws(() => cleanShare('people', {}));
});
