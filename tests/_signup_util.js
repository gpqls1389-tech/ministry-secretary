// 시험 공용: 첫 계정은 초대 코드로, 그 뒤 계정은 신청 → 승인 → 로그인으로 만든다(이 파일은 시험으로 실행되지 않는다)
import { approveSignup } from '../functions/_lib/signup.js';
export async function joinAs(call, env, email, { name = '', password, ip, church, invite = env.INVITE_CODE } = {}) {
  if (!env.DB.raw.prepare('SELECT COUNT(*) c FROM users').get().c) return call(env, 'POST', '/api/register', { body: { email, name, password, invite }, ip });
  const asked = await call(env, 'POST', '/api/signup', { body: { email, name: name || email.split('@')[0], password, church }, ip });
  if (asked.status !== 202) return asked;
  const row = env.DB.raw.prepare('SELECT id FROM signup_requests WHERE email=?').get(email.trim().toLowerCase());
  await approveSignup(env.DB, env, row.id, Date.now(), Error);
  if (!name) env.DB.raw.prepare("UPDATE users SET name='' WHERE email=?").run(email.trim().toLowerCase());
  const r = await call(env, 'POST', '/api/login', { body: { email, password }, ip });
  return { ...r, status: r.status === 200 ? 201 : r.status };
}
