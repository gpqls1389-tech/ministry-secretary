// 2단계 인증(TOTP, MB12.73)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PW, call, envOf, signup } from './_community_util.js';
import { totpAt, verifyTotp, b32, unb32 } from '../functions/_lib/totp.js';

test('TOTP 계산은 RFC 6238 시험값과 같다', async () => {
  const secret = b32(new TextEncoder().encode('12345678901234567890')); assert.deepEqual([...unb32(secret)], [...new TextEncoder().encode('12345678901234567890')]);
  assert.equal(await totpAt(secret, Math.floor(59 / 30)), '287082'); assert.equal(await totpAt(secret, Math.floor(1111111109 / 30)), '081804'); assert.equal(await totpAt(secret, Math.floor(20000000000 / 30)), '353130');
  assert.equal(await verifyTotp(secret, '287082', 59_000, 0), 1); assert.equal(await verifyTotp(secret, '287082', 59_000, 1), null); // 이미 쓴 구간은 거부
  assert.equal(await verifyTotp(secret, '287082', 89_000, 0), 1); assert.equal(await verifyTotp(secret, '287082', 200_000, 0), null); // 앞뒤 한 구간까지만
  assert.equal(await verifyTotp(secret, 'abcdef', 59_000), null);
});

const login = (env, body) => call(env, 'POST', '/api/login', { body: { email: 'boss@church.kr', password: PW, ...body } });
async function setup() {
  const env = envOf(); const ck = await signup(env, 'boss@church.kr');
  assert.equal((await call(env, 'POST', '/api/totp/setup', { cookie: ck, body: { password: 'wrong-password-1' } })).status, 401);
  const s = (await call(env, 'POST', '/api/totp/setup', { cookie: ck, body: { password: PW } })).json; assert.match(s.secret, /^[A-Z2-7]{32}$/); assert.match(s.uri, /^otpauth:\/\/totp\//);
  return { env, ck, secret: s.secret };
}
const now = () => Math.floor(Date.now() / 1000 / 30);

test('켜기: 앱의 코드를 맞게 넣어야 켜지고 복구 코드 8개를 한 번만 준다', async () => {
  const { env, ck, secret } = await setup();
  assert.equal((await call(env, 'POST', '/api/totp/enable', { cookie: ck, body: { code: '000000' } })).status, 400);
  assert.equal((await login(env, {})).status, 200); // 아직 켜지지 않았으니 코드 없이 로그인
  const r = await call(env, 'POST', '/api/totp/enable', { cookie: ck, body: { code: await totpAt(secret, now()) } }); assert.equal(r.status, 200); assert.equal(r.json.recovery.length, 8);
  assert.deepEqual((await call(env, 'GET', '/api/totp', { cookie: ck })).json, { ok: true, enabled: true, recovery: 8 });
  assert.doesNotMatch(JSON.stringify(env.DB.raw.prepare('SELECT recovery FROM totp').get()), new RegExp(r.json.recovery[0]));
});

test('로그인: 비밀번호만으로는 안 되고, 코드는 한 번만 쓸 수 있으며, 복구 코드도 한 번만', async () => {
  const { env, ck, secret } = await setup(); const en = await call(env, 'POST', '/api/totp/enable', { cookie: ck, body: { code: await totpAt(secret, now()) } }); const rec = en.json.recovery;
  const a = await login(env, {}); assert.equal(a.status, 401); assert.equal(a.json.code, 'totp'); assert.ok(!a.cookie);
  assert.equal((await login(env, { code: '123456' })).status, 401);
  assert.equal((await login(env, { code: await totpAt(secret, now()) })).status, 401, '켤 때 쓴 코드는 다시 못 쓴다');
  const ok = await login(env, { code: await totpAt(secret, now() + 1) }); assert.equal(ok.status, 200); assert.ok(ok.cookie);
  assert.equal((await login(env, { code: await totpAt(secret, now() + 1) })).status, 401);
  assert.equal((await login(env, { code: rec[0] })).status, 200); assert.equal((await login(env, { code: rec[0] })).status, 401);
  assert.equal((await login(env, { code: rec[1].toLowerCase() })).status, 200);
  assert.equal((await login(env, { password: 'wrong-password-1', code: rec[2] })).status, 401);
});

test('코드를 6번 틀리면 잠기고, 끄려면 비밀번호와 코드가 모두 필요하다', async () => {
  const { env, ck, secret } = await setup(); await call(env, 'POST', '/api/totp/enable', { cookie: ck, body: { code: await totpAt(secret, now()) } });
  for (let i = 0; i < 6; i++) assert.equal((await login(env, { code: '000000' })).status, 401);
  assert.equal((await login(env, { code: await totpAt(secret, now() + 1) })).status, 429);
  const env2 = envOf(); const ck2 = await signup(env2, 'boss@church.kr'); const s2 = (await call(env2, 'POST', '/api/totp/setup', { cookie: ck2, body: { password: PW } })).json;
  await call(env2, 'POST', '/api/totp/enable', { cookie: ck2, body: { code: await totpAt(s2.secret, now()) } });
  assert.equal((await call(env2, 'POST', '/api/totp/disable', { cookie: ck2, body: { password: PW, code: '111111' } })).status, 401);
  assert.equal((await call(env2, 'POST', '/api/totp/disable', { cookie: ck2, body: { password: 'wrong-password-1', code: await totpAt(s2.secret, now() + 1) } })).status, 401);
  assert.equal((await call(env2, 'POST', '/api/totp/disable', { cookie: ck2, body: { password: PW, code: await totpAt(s2.secret, now() + 1) } })).status, 200);
  assert.equal((await login(env2, {})).status, 200); assert.equal((await call(env2, 'GET', '/api/totp', { cookie: ck2 })).json.enabled, false);
});

test('로그아웃 상태·다른 사이트는 막고, 이미 켠 뒤 다시 만들 수 없다', async () => {
  const { env, ck, secret } = await setup(); assert.equal((await call(env, 'GET', '/api/totp', {})).status, 401); assert.equal((await call(env, 'POST', '/api/totp/setup', { body: { password: PW } })).status, 401);
  await call(env, 'POST', '/api/totp/enable', { cookie: ck, body: { code: await totpAt(secret, now()) } });
  assert.equal((await call(env, 'POST', '/api/totp/setup', { cookie: ck, body: { password: PW } })).status, 409);
});
