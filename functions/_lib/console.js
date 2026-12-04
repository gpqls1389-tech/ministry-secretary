// 관리자 화면(MB12.56): 인원·저장 용량·서버 사용량, 회원 관리, 공지, 서버 설정 상태, 관리 기록.
// 관리자에게도 회원의 사역 데이터 내용은 보내지 않는다(건수·용량·날짜만).
import { isCommunityAdmin } from './community.js';
import { ensureSignup, userCount, pendingCount, signupOpen } from './signup.js';

export const NOTICE_MAX = 300;
const LOG_KEEP = 200;
const DAY = 24 * 3600e3;
// Cloudflare 무료 요금제 한도(2026-12 공식 문서 기준, 바뀔 수 있음). 요청·읽기·쓰기는 계정 전체의 하루 한도.
export const FREE_LIMITS = { dbBytes: 500_000_000, requests: 100_000, rowsRead: 5_000_000, rowsWritten: 100_000 };
const TABLES = { users: '계정', sessions: '로그인 세션', user_state: '사역 데이터', state_history: '저장 이력', receipts: '영수증 사진', devices: '간편 로그인 기기', signup_requests: '가입 신청', posts: '커뮤니티 글', comments: '커뮤니티 댓글', dms: '쪽지', chat_messages: '대화방 글', churches: '교회 공간' };

const ready = new WeakSet();
export async function ensureConsole(db) {
  if (ready.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS suspended (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL)').bind().run();
  await db.prepare('CREATE TABLE IF NOT EXISTS site_notice (id INTEGER PRIMARY KEY, body TEXT NOT NULL, updated_at INTEGER NOT NULL)').bind().run();
  await db.prepare('CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, admin TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT \'\')').bind().run();
  ready.add(db);
}
export async function isSuspended(db, userId) { await ensureConsole(db); return !!(await db.prepare('SELECT 1 x FROM suspended WHERE user_id=?').bind(userId).first()); }
export async function currentNotice(db) {
  await ensureConsole(db); const r = await db.prepare('SELECT body, updated_at FROM site_notice WHERE id=1').bind().first();
  return r && r.body ? { text: r.body, at: r.updated_at } : null;
}
export async function adminLog(db, now, admin, action, target = '') {
  await ensureConsole(db);
  await db.prepare('INSERT INTO admin_log(at,admin,action,target) VALUES(?,?,?,?)').bind(now, admin, action, target).run();
  await db.prepare('DELETE FROM admin_log WHERE id NOT IN (SELECT id FROM admin_log ORDER BY id DESC LIMIT ?)').bind(LOG_KEEP).run();
}

async function tableNames(db) { return new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").bind().all()).results.map(r => r.name)); }

async function overview(db, now) {
  await ensureSignup(db, now); await ensureConsole(db);
  const one = async (sql, ...a) => (await db.prepare(sql).bind(...a).first()).c;
  const people = {
    total: await userCount(db), pending: await pendingCount(db),
    new30: await one('SELECT COUNT(*) c FROM users WHERE created_at > ?', now - 30 * DAY),
    online: await one('SELECT COUNT(DISTINCT user_id) c FROM sessions WHERE expires_at > ?', now),
    saved7: await one('SELECT COUNT(*) c FROM user_state WHERE updated_at > ?', now - 7 * DAY),
    saved30: await one('SELECT COUNT(*) c FROM user_state WHERE updated_at > ?', now - 30 * DAY),
    suspended: await one('SELECT COUNT(*) c FROM suspended'),
  };
  const have = await tableNames(db); const tables = [];
  for (const [name, label] of Object.entries(TABLES)) if (have.has(name)) tables.push({ label, rows: await one(`SELECT COUNT(*) c FROM ${name}`) });
  const sum = async (name, sql) => (have.has(name) ? await one(sql) : 0);
  const bytes = {
    state: await sum('user_state', 'SELECT COALESCE(SUM(LENGTH(CAST(state AS BLOB))),0) c FROM user_state'),
    history: await sum('state_history', 'SELECT COALESCE(SUM(LENGTH(CAST(state AS BLOB))),0) c FROM state_history'),
    receipts: await sum('receipts', 'SELECT COALESCE(SUM(LENGTH(data)),0) c FROM receipts'),
  };
  const meta = (await db.prepare('SELECT 1 x').bind().all()).meta; // D1이 알려 주는 데이터베이스 전체 크기
  const reports = have.has('community_reports') ? await one('SELECT COUNT(*) c FROM community_reports') : 0;
  return { people, tables, bytes, dbBytes: Number(meta?.size_after) || null, reports, limits: FREE_LIMITS };
}

// Cloudflare 사용량(요청 수·D1 읽기/쓰기): 서버 비밀값 CF_ACCOUNT_ID, CF_ANALYTICS_TOKEN이 있을 때만 읽는다. 토큰은 응답에 싣지 않는다.
async function graphql(env, query, variables) {
  const r = await (env.CF_FETCH || fetch)('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.errors?.length) throw new Error(String(j?.errors?.[0]?.message || `응답 ${r.status}`).slice(0, 200));
  const a = j.data?.viewer?.accounts?.[0]; if (!a) throw new Error('계정을 찾지 못했어요. CF_ACCOUNT_ID를 확인하세요.'); return a;
}
export async function cloudUsage(env, now) {
  if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return { linked: false };
  const iso = t => new Date(t).toISOString(); const day = t => iso(t).slice(0, 10); const today = `${day(now)}T00:00:00Z`; const out = { linked: true, requests: null, d1: null, errors: [] };
  const account = env.CF_ACCOUNT_ID;
  try {
    const q = 'query($account:String!,$today:Time!,$week:Time!,$now:Time!){viewer{accounts(filter:{accountTag:$account}){today:pagesFunctionsInvocationsAdaptiveGroups(limit:1000,filter:{datetime_geq:$today,datetime_leq:$now}){sum{requests errors}} week:pagesFunctionsInvocationsAdaptiveGroups(limit:1000,filter:{datetime_geq:$week,datetime_leq:$now}){sum{requests errors}}}}}';
    const a = await graphql(env, q, { account, today, week: iso(now - 6 * DAY).slice(0, 10) + 'T00:00:00Z', now: iso(now) });
    const add = (list, k) => (list || []).reduce((n, x) => n + (Number(x.sum?.[k]) || 0), 0);
    out.requests = { today: add(a.today, 'requests'), week: add(a.week, 'requests'), errors: add(a.week, 'errors') };
  } catch (e) { out.errors.push(`요청 수: ${e.message}`); }
  try {
    const q = 'query($account:String!,$from:Date!,$to:Date!){viewer{accounts(filter:{accountTag:$account}){d1AnalyticsAdaptiveGroups(limit:1000,filter:{date_geq:$from,date_leq:$to}){sum{rowsRead rowsWritten} dimensions{date}}}}}';
    const a = await graphql(env, q, { account, from: day(now - 6 * DAY), to: day(now) });
    const rows = a.d1AnalyticsAdaptiveGroups || []; const add = (list, k) => list.reduce((n, x) => n + (Number(x.sum?.[k]) || 0), 0); const t = rows.filter(x => x.dimensions?.date === day(now));
    out.d1 = { readToday: add(t, 'rowsRead'), writtenToday: add(t, 'rowsWritten'), readWeek: add(rows, 'rowsRead'), writtenWeek: add(rows, 'rowsWritten') };
  } catch (e) { out.errors.push(`데이터베이스 읽기·쓰기: ${e.message}`); }
  return out;
}

async function members(db, env, meId) {
  await ensureConsole(db);
  const have = await tableNames(db); const now = Date.now();
  const rows = (await db.prepare('SELECT u.id, u.email, u.name, u.created_at, s.updated_at, COALESCE(LENGTH(CAST(s.state AS BLOB)),0) AS bytes, x.at AS suspended_at FROM users u LEFT JOIN user_state s ON s.user_id=u.id LEFT JOIN suspended x ON x.user_id=u.id ORDER BY u.created_at DESC LIMIT 500').bind().all()).results;
  const group = async (name, sql, ...a) => new Map(have.has(name) ? (await db.prepare(sql).bind(...a).all()).results.map(r => [r.user_id, r.c]) : []);
  const ses = await group('sessions', 'SELECT user_id, COUNT(*) c FROM sessions WHERE expires_at > ? GROUP BY user_id', now);
  const pics = await group('receipts', 'SELECT user_id, COALESCE(SUM(size),0) c FROM receipts GROUP BY user_id');
  const out = [];
  for (const r of rows) out.push({ id: r.id, email: r.email, name: r.name, createdAt: r.created_at, savedAt: r.updated_at || null, bytes: r.bytes + (pics.get(r.id) || 0), sessions: ses.get(r.id) || 0, suspended: !!r.suspended_at, admin: await isCommunityAdmin(db, env, r), me: r.id === meId });
  return out;
}

const settings = env => ({
  signupOpen: signupOpen(env), adminEmails: !!String(env.ADMIN_EMAILS || '').trim(), maxUsers: Number(env.MAX_USERS) > 0 ? Number(env.MAX_USERS) : 0,
  inviteCode: !!env.INVITE_CODE, imageKey: !!env.OPENAI_API_KEY, usageLinked: !!(env.CF_ACCOUNT_ID && env.CF_ANALYTICS_TOKEN),
});

// 임시 비밀번호: 헷갈리는 글자를 뺀 14자
function tempPassword() { const set = 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(14))].map(x => set[x % set.length]).join(''); }

// 관리자 확인은 부르는 쪽(handler.js)에서 이미 했다
export async function handleConsole({ db, env, user, request, path, method, now, body, json, HttpError, limited, fail, hashPassword, verifyPassword, dropDevices }) {
  if (path === '/api/admin/overview' && method === 'GET') return json({ ok: true, ...(await overview(db, now)), settings: settings(env) });
  if (path === '/api/admin/usage' && method === 'GET') return json({ ok: true, ...(await cloudUsage(env, now)), limits: FREE_LIMITS });
  if (path === '/api/admin/members' && method === 'GET') return json({ ok: true, members: await members(db, env, user.id) });
  if (path === '/api/admin/log' && method === 'GET') { await ensureConsole(db); return json({ ok: true, items: (await db.prepare('SELECT at, admin, action, target FROM admin_log ORDER BY id DESC LIMIT 100').bind().all()).results }); }
  if (path === '/api/admin/notice' && method === 'GET') return json({ ok: true, notice: await currentNotice(db), max: NOTICE_MAX });
  if (path === '/api/admin/notice' && method === 'POST') {
    const text = String((await body(request, 2000)).text ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim();
    if (text.length > NOTICE_MAX) throw new HttpError(400, `공지는 ${NOTICE_MAX}자까지 쓸 수 있어요.`);
    await ensureConsole(db);
    if (text) await db.prepare('INSERT INTO site_notice(id,body,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body, updated_at=excluded.updated_at').bind(text, now).run();
    else await db.prepare('DELETE FROM site_notice WHERE id=1').bind().run();
    await adminLog(db, now, user.email, text ? '공지 올림' : '공지 내림');
    return json({ ok: true, notice: await currentNotice(db) });
  }
  const m = method === 'POST' && /^\/api\/admin\/members\/(logout|suspend|resume|reset-password)$/.exec(path);
  if (!m) return null;
  const act = m[1]; const b = await body(request);
  const t = await db.prepare('SELECT id, email FROM users WHERE id=?').bind(String(b.id || '').slice(0, 64)).first();
  if (!t) throw new HttpError(404, '회원을 찾을 수 없어요.');
  if (await isCommunityAdmin(db, env, t)) throw new HttpError(403, '관리자 계정에는 할 수 없어요. 본인 계정은 설정에서 바꾸세요.');
  await ensureConsole(db);
  const signOut = async () => { await db.prepare('DELETE FROM sessions WHERE user_id=?').bind(t.id).run(); await dropDevices(db, t.id); };
  if (act === 'logout') { await signOut(); await adminLog(db, now, user.email, '모든 기기에서 로그아웃', t.email); return json({ ok: true }); }
  if (act === 'suspend') { await db.prepare('INSERT OR IGNORE INTO suspended(user_id,at) VALUES(?,?)').bind(t.id, now).run(); await signOut(); await adminLog(db, now, user.email, '이용 정지', t.email); return json({ ok: true }); }
  if (act === 'resume') { await db.prepare('DELETE FROM suspended WHERE user_id=?').bind(t.id).run(); await adminLog(db, now, user.email, '이용 정지 해제', t.email); return json({ ok: true }); }
  // 임시 비밀번호는 그 사람의 계정에 들어갈 수 있는 힘이므로 관리자 비밀번호를 다시 확인하고 기록한다
  if (await limited(db, `pw:${user.id}`, 8, now)) throw new HttpError(429, '시도가 너무 많습니다. 잠시 후 다시 해 주세요.');
  const me = await db.prepare('SELECT pw_hash FROM users WHERE id=?').bind(user.id).first();
  if (!(await verifyPassword(String(b.password || ''), me.pw_hash))) { await fail(db, `pw:${user.id}`, now); throw new HttpError(401, '관리자 비밀번호가 맞지 않습니다.'); }
  const temp = tempPassword();
  await db.prepare('UPDATE users SET pw_hash=? WHERE id=?').bind(await hashPassword(temp), t.id).run(); await signOut(); await adminLog(db, now, user.email, '임시 비밀번호 발급', t.email);
  return json({ ok: true, password: temp });
}
