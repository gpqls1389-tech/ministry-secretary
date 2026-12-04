import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PW, call, envOf, signup, count } from './_community_util.js';

const apply = (env, email, extra = {}, ip = '2.2.2.2', now) => call(env, 'POST', '/api/signup', { body: { email, name: '새 교사', org: '새빛교회', password: PW, ...extra }, ip, now });
const login = (env, email, password = PW) => call(env, 'POST', '/api/login', { body: { email, password } });
const admin = (env, ck, act, id) => call(env, 'POST', `/api/admin/signups/${act}`, { cookie: ck, body: { id } });

test('가입 신청: 승인 전에는 계정이 없고, 승인하면 신청한 비밀번호로 로그인한다', async () => {
  const env = envOf(); const a = await signup(env, 'admin@church.kr');
  assert.equal((await apply(env, 'New@Church.kr')).status, 202);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM users'), 1);
  assert.ok(!env.DB.raw.prepare('SELECT pw_hash FROM signup_requests').get().pw_hash.includes(PW));
  const wait = await login(env, 'new@church.kr'); assert.equal(wait.status, 403); assert.equal(wait.json.code, 'pending');
  assert.equal((await login(env, 'new@church.kr', 'wrong-password-1')).status, 401);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: a })).json.pending, 1);
  const list = (await call(env, 'GET', '/api/admin/signups', { cookie: a })).json;
  assert.equal(list.requests[0].email, 'new@church.kr'); assert.equal(list.users.length, 1); assert.doesNotMatch(JSON.stringify(list), /pbkdf2/);
  assert.equal((await admin(env, a, 'approve', list.requests[0].id)).status, 200);
  const ok = await login(env, 'new@church.kr'); assert.equal(ok.status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM signup_requests'), 0);
  assert.equal((await call(env, 'GET', '/api/me', { cookie: ok.cookie })).json.admin, false);
  assert.equal((await admin(env, a, 'approve', list.requests[0].id)).status, 404);
});

test('가입 관리는 관리자만, 거절하면 지워진다', async () => {
  const env = envOf(); const a = await signup(env, 'admin@church.kr'); const b = await signup(env, 'bob@church.kr');
  await apply(env, 'x@church.kr'); const id = env.DB.raw.prepare('SELECT id FROM signup_requests').get().id;
  for (const ck of [undefined, b]) {
    const st = ck ? 403 : 401;
    assert.equal((await call(env, 'GET', '/api/admin/signups', { cookie: ck })).status, st);
    assert.equal((await admin(env, ck, 'approve', id)).status, st);
    assert.equal((await admin(env, ck, 'reject', id)).status, st);
  }
  assert.equal((await admin(env, a, 'reject', id)).status, 200);
  assert.equal((await login(env, 'x@church.kr')).status, 401);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM users'), 2);
});

test('가입 신청: 계정 유무를 알려 주지 않고, 횟수·닫기·만료·입력 제한', async () => {
  const env = envOf(); await signup(env, 'admin@church.kr');
  const dup = await apply(env, 'admin@church.kr'); assert.equal(dup.status, 202); assert.equal(count(env, 'SELECT COUNT(*) c FROM signup_requests'), 0);
  assert.equal((await apply(env, 'bad', {}, '3.3.3.3')).status, 400);
  assert.equal((await apply(env, 'y@church.kr', { name: ' ' }, '3.3.3.3')).status, 400);
  assert.equal((await apply(env, 'y@church.kr', { password: 'short' }, '3.3.3.3')).status, 400);
  assert.equal((await apply(env, 'y@church.kr', { church: 'AAAA-BBBB-CCCC' }, '3.3.3.3')).status, 403);
  for (let i = 0; i < 5; i++) await apply(env, `s${i}@church.kr`, {}, '4.4.4.4');
  assert.equal((await apply(env, 's9@church.kr', {}, '4.4.4.4')).status, 429);
  const t = Date.now() + 31 * 24 * 3600e3; await apply(env, 'late@church.kr', {}, '5.5.5.5', t);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM signup_requests'), 1);
  assert.equal((await apply({ ...env, SIGNUP_CLOSED: '1' }, 'z@church.kr', {}, '6.6.6.6')).status, 403);
});

test('초대 코드는 첫 계정에만: 이후에는 올바른 코드여도 바로 가입되지 않는다', async () => {
  const env = envOf(); assert.equal((await call(env, 'GET', '/api/me')).json.bootstrap, true);
  assert.equal((await apply(env, 'early@church.kr')).status, 403);
  await signup(env, 'admin@church.kr');
  assert.equal((await call(env, 'GET', '/api/me')).json.bootstrap, false);
  const r = await call(env, 'POST', '/api/register', { body: { email: 'b@church.kr', password: PW, invite: env.INVITE_CODE } });
  assert.equal(r.status, 403); assert.equal(count(env, 'SELECT COUNT(*) c FROM users'), 1);
});
