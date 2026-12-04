// 가입 신청과 관리자 승인(MB12.51). 신청은 계정(users)과 다른 표에 두고, 관리자가 승인해야 계정이 만들어진다.
// 거절하면 바로 지우고, 30일 동안 처리하지 않은 신청도 지운다. 비밀번호는 신청할 때부터 해시만 저장한다.
import { churchByCode, addMember, CHURCH_LIMITS, ensureChurch } from './church.js';

export const SIGNUP_LIMITS = { name: 40, org: 60, pending: 100, keepMs: 30 * 24 * 3600e3 };
const ready = new WeakSet();
export async function ensureSignup(db, now = Date.now()) {
  if (!ready.has(db)) {
    await db.prepare("CREATE TABLE IF NOT EXISTS signup_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, org TEXT NOT NULL DEFAULT '', pw_hash TEXT NOT NULL, church_id INTEGER, created_at INTEGER NOT NULL)").bind().run();
    ready.add(db);
  }
  await db.prepare('DELETE FROM signup_requests WHERE created_at < ?').bind(now - SIGNUP_LIMITS.keepMs).run();
}
export const userCount = async db => (await db.prepare('SELECT COUNT(*) c FROM users').bind().first()).c;
export const pendingCount = async db => (await db.prepare('SELECT COUNT(*) c FROM signup_requests').bind().first()).c;
const maxUsers = env => { const n = Number(env.MAX_USERS); return Number.isInteger(n) && n > 0 ? n : 0; };
export const signupOpen = env => !env.SIGNUP_CLOSED;
const one = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export async function requestSignup({ db, env, b, ip, now, HttpError, limited, fail, emailOk, pwCheck, hashPassword }) {
  const need = (cond, status, msg) => { if (!cond) throw new HttpError(status, msg); };
  need(signupOpen(env), 403, '지금은 가입 신청을 받지 않아요.');
  need(!(await limited(db, `sg:${ip}`, 5, now)), 429, '신청이 너무 많아요. 1시간 뒤에 다시 해 주세요.');
  need(!(await limited(db, 'sg:all', 60, now)), 429, '지금은 신청이 몰려 있어요. 1시간 뒤에 다시 해 주세요.');
  await fail(db, `sg:${ip}`, now, 3600e3);
  await ensureSignup(db, now);
  const users = await userCount(db);
  need(users > 0, 403, '아직 관리자 계정이 없어요. 관리자가 먼저 첫 계정을 만들어야 해요.');
  const email = String(b.email || '').trim().toLowerCase(); const name = one(b.name, SIGNUP_LIMITS.name); const org = one(b.org, SIGNUP_LIMITS.org);
  need(name, 400, '이름을 적어 주세요.'); need(emailOk(email), 400, '이메일 형식이 올바르지 않습니다.'); pwCheck(b.password, email);
  const max = maxUsers(env); need(!max || users < max, 403, '가입 가능한 인원이 모두 찼습니다.');
  let churchId = null; const code = String(b.church || '').trim();
  if (code) { // 교회 초대 코드는 선택: 맞으면 승인할 때 그 교회에 참여한다. 코드 추측은 전체 횟수로 막는다.
    need(!(await limited(db, 'inv:all', 30, now)), 429, '잘못된 교회 초대 코드 입력이 많아 잠시 잠겼어요. 코드를 비우고 신청하세요.');
    const c = await churchByCode(db, code); if (!c) { await fail(db, 'inv:all', now, 3600e3); need(false, 403, '교회 초대 코드가 맞지 않아요. 모르면 비워 두세요.'); }
    churchId = c.id;
  }
  const hash = await hashPassword(b.password); // 이미 가입·신청한 이메일이어도 같은 계산을 하고 같은 답을 준다(계정이 있는지 알아낼 수 없게)
  if (!(await db.prepare('SELECT 1 x FROM users WHERE email=?').bind(email).first())) {
    need((await pendingCount(db)) < SIGNUP_LIMITS.pending, 429, '대기 중인 신청이 너무 많아요. 관리자에게 알려 주세요.');
    await db.prepare('INSERT OR IGNORE INTO signup_requests(email,name,org,pw_hash,church_id,created_at) VALUES(?,?,?,?,?,?)').bind(email, name, org, hash, churchId, now).run();
  }
  await fail(db, 'sg:all', now, 3600e3);
}

export async function listSignups(db, env, now) {
  await ensureSignup(db, now); await ensureChurch(db);
  const requests = (await db.prepare('SELECT r.id, r.email, r.name, r.org, r.created_at, c.name AS church FROM signup_requests r LEFT JOIN churches c ON c.id=r.church_id ORDER BY r.created_at, r.id').bind().all()).results;
  const users = (await db.prepare('SELECT u.email, u.name, u.created_at, s.updated_at FROM users u LEFT JOIN user_state s ON s.user_id=u.id ORDER BY u.created_at DESC LIMIT 500').bind().all()).results;
  return { requests, users, total: await userCount(db), max: maxUsers(env), open: signupOpen(env) };
}

export async function approveSignup(db, env, id, now, HttpError) {
  await ensureSignup(db, now);
  const r = await db.prepare('SELECT * FROM signup_requests WHERE id=?').bind(id).first();
  if (!r) throw new HttpError(404, '신청을 찾을 수 없어요. 이미 처리했을 수 있어요.');
  if (await db.prepare('SELECT 1 x FROM users WHERE email=?').bind(r.email).first()) { await rejectSignup(db, id, now, HttpError); throw new HttpError(409, '이미 가입된 이메일이라 신청을 지웠어요.'); }
  const max = maxUsers(env); if (max && (await userCount(db)) >= max) throw new HttpError(403, `가입 가능한 인원(MAX_USERS ${max}명)이 모두 찼어요.`);
  const userId = crypto.randomUUID();
  await db.prepare('INSERT INTO users(id,email,name,pw_hash,created_at) VALUES(?,?,?,?,?)').bind(userId, r.email, r.name, r.pw_hash, now).run();
  await db.prepare('DELETE FROM signup_requests WHERE id=?').bind(id).run();
  let church = false;
  if (r.church_id) {
    await ensureChurch(db);
    const c = await db.prepare('SELECT c.id, (SELECT COUNT(*) FROM church_members m WHERE m.church_id=c.id) AS members FROM churches c WHERE c.id=?').bind(r.church_id).first();
    if (c && c.members < CHURCH_LIMITS.members) { await addMember(db, c.id, userId, r.name, now); church = true; }
  }
  return { email: r.email, church, asked: !!r.church_id };
}
export async function rejectSignup(db, id, now, HttpError) {
  await ensureSignup(db, now);
  const r = await db.prepare('DELETE FROM signup_requests WHERE id=?').bind(id).run();
  if (!r.meta.changes) throw new HttpError(404, '신청을 찾을 수 없어요. 이미 처리했을 수 있어요.');
}
