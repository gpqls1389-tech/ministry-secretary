// 관리자 화면 API(MB12.56)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PW, call, envOf, signup } from './_community_util.js';
import { meter, size, usageHtml } from '../public/js/console-admin.js';

const get = (env, ck, p) => call(env, 'GET', '/api/admin/' + p, { cookie: ck });
const post = (env, ck, p, body) => call(env, 'POST', '/api/admin/' + p, { cookie: ck, body });
const login = (env, email, password = PW) => call(env, 'POST', '/api/login', { body: { email, password } });
const idOf = (env, email) => env.DB.raw.prepare('SELECT id FROM users WHERE email=?').get(email).id;
async function two() { const env = envOf(); const a = await signup(env, 'admin@church.kr'); const b = await signup(env, 'bob@church.kr'); return { env, a, b, bob: idOf(env, 'bob@church.kr') }; }

test('관리 API는 관리자만 쓸 수 있다', async () => {
  const { env, b, bob } = await two();
  for (const [ck, st] of [[undefined, 401], [b, 403]]) {
    for (const p of ['overview', 'usage', 'members', 'log', 'notice']) assert.equal((await get(env, ck, p)).status, st, p);
    for (const p of ['notice', 'members/suspend', 'members/reset-password', 'members/logout']) assert.equal((await post(env, ck, p, { id: bob, text: 'x' })).status, st, p);
  }
});

test('개요·회원 목록: 건수와 용량만 보이고 비밀번호·사역 데이터는 보내지 않는다', async () => {
  const { env, a, b } = await two();
  const state = JSON.stringify({ secretMarker: 'zzz' });
  env.DB.raw.prepare('INSERT INTO user_state(user_id,version,state,updated_at) VALUES(?,1,?,?)').run(idOf(env, 'bob@church.kr'), state, Date.now());
  const o = (await get(env, a, 'overview')).json; assert.equal(o.people.total, 2); assert.equal(o.people.saved7, 1); assert.equal(o.bytes.state, state.length); assert.equal(o.settings.usageLinked, false);
  const m = (await get(env, a, 'members')).json; assert.equal(m.members.length, 2); assert.equal(m.members.find(x => x.email === 'bob@church.kr').bytes, state.length);
  assert.doesNotMatch(JSON.stringify([o, m]), /pbkdf2|secretMarker|token/); assert.ok(b);
});

test('이용 정지·해제·로그아웃: 바로 적용되고 기록이 남으며, 관리자 계정에는 할 수 없다', async () => {
  const { env, a, b, bob } = await two();
  assert.equal((await post(env, a, 'members/suspend', { id: idOf(env, 'admin@church.kr') })).status, 403);
  assert.equal((await post(env, a, 'members/suspend', { id: bob })).status, 200);
  assert.equal((await call(env, 'GET', '/api/state', { cookie: b })).status, 401);
  const r = await login(env, 'bob@church.kr'); assert.equal(r.status, 403); assert.equal(r.json.code, 'suspended');
  assert.equal((await login(env, 'bob@church.kr', 'wrong-password-1')).status, 401);
  assert.equal((await post(env, a, 'members/resume', { id: bob })).status, 200);
  const back = await login(env, 'bob@church.kr'); assert.equal(back.status, 200);
  assert.equal((await post(env, a, 'members/logout', { id: bob })).status, 200);
  assert.equal((await call(env, 'GET', '/api/state', { cookie: back.cookie })).status, 401);
  assert.deepEqual((await get(env, a, 'log')).json.items.map(i => i.action), ['모든 기기에서 로그아웃', '이용 정지 해제', '이용 정지']);
});

test('임시 비밀번호: 관리자 비밀번호를 다시 확인한다', async () => {
  const { env, a, bob } = await two();
  assert.equal((await post(env, a, 'members/reset-password', { id: bob, password: 'wrong-password-1' })).status, 401);
  const r = await post(env, a, 'members/reset-password', { id: bob, password: PW }); assert.equal(r.status, 200);
  assert.equal((await login(env, 'bob@church.kr')).status, 401);
  assert.equal((await login(env, 'bob@church.kr', r.json.password)).status, 200);
  assert.doesNotMatch(JSON.stringify((await get(env, a, 'log')).json), new RegExp(r.json.password));
});

test('공지: 올리면 로그인한 회원에게 보이고 내리면 사라진다', async () => {
  const { env, a, b } = await two();
  assert.equal((await post(env, a, 'notice', { text: 'x'.repeat(301) })).status, 400);
  await post(env, a, 'notice', { text: '토요일 점검' });
  assert.equal((await call(env, 'GET', '/api/me', { cookie: b })).json.notice.text, '토요일 점검');
  assert.equal((await call(env, 'GET', '/api/me')).json.notice, undefined);
  await post(env, a, 'notice', { text: '' });
  assert.equal((await call(env, 'GET', '/api/me', { cookie: b })).json.notice, null);
});

test('Cloudflare 사용량: 연결 전에는 호출하지 않고, 연결하면 합계만 돌려준다(토큰은 응답에 없다)', async () => {
  const { env, a } = await two();
  assert.equal((await get(env, a, 'usage')).json.linked, false);
  const sent = [];
  const CF_FETCH = async (url, o) => { sent.push(url); const q = JSON.parse(o.body).query; const day = new Date().toISOString().slice(0, 10);
    const acc = q.includes('d1Analytics') ? { d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: 5, rowsWritten: 2 }, dimensions: { date: day } }] } : { today: [{ sum: { requests: 7, errors: 0 } }], week: [{ sum: { requests: 30, errors: 1 } }] };
    return new Response(JSON.stringify({ data: { viewer: { accounts: [acc] } } })); };
  const linked = { ...env, CF_ACCOUNT_ID: 'acc', CF_ANALYTICS_TOKEN: 'tok-should-not-leak', CF_FETCH };
  const u = (await get(linked, a, 'usage')).json; assert.equal(u.requests.today, 7); assert.equal(u.d1.readToday, 5); assert.deepEqual(u.errors, []);
  assert.ok(sent.every(x => x === 'https://api.cloudflare.com/client/v4/graphql')); assert.doesNotMatch(JSON.stringify(u), /tok-should/);
  const bad = (await get({ ...linked, CF_FETCH: async () => new Response(JSON.stringify({ errors: [{ message: 'not authorized' }] })) }, a, 'usage')).json;
  assert.equal(bad.errors.length, 2); assert.equal(bad.requests, null);
});

test('용량·사용량 표시', () => {
  assert.equal(size(1_500_000), '1.5MB'); assert.match(meter('요청', 90_000, 100_000), /90%/); assert.match(meter('요청', 90_000, 100_000), /class="hot"/);
  assert.match(usageHtml({ linked: false }, s => s), /CF_ANALYTICS_TOKEN/);
});

test('설치 안내: 아이폰·갤럭시 순서가 있고 로그인 화면에는 없다', async () => {
  const { installGuideHtml } = await import('../public/js/install.js');
  assert.match(installGuideHtml('ios'), /Safari/); assert.match(installGuideHtml('galaxy'), /삼성 인터넷/);
  const fs = await import('node:fs'); assert.doesNotMatch(fs.readFileSync(new URL('../public/js/auth.js', import.meta.url), 'utf8'), /ioshelp|설치법/);
});
