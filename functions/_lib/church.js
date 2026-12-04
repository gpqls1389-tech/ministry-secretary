// 우리 교회 나눔(Phone-Business 1단계) API: /api/church
// 모든 요청은 먼저 로그인 계정의 church_members 줄을 찾고, 그 교회 번호로만 조회·수정한다. 화면이 보낸 교회 번호는 받지 않는다.
import { cleanShare, SHARE_KINDS, SHARE_MAX } from '../../public/js/churchshare.js';

export const CHURCH_LIMITS = { name: 30, person: 20, dept: 12, title: 80, summary: 1000, post: 4000, comment: 1000, members: 300, shares: 2000, page: 20 };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RATE = { create: ['chn', 3, 24 * 3600e3], join: ['chj', 10, 3600e3], share: ['chs', 60, 3600e3], post: ['chp', 20, 3600e3], comment: ['chc', 60, 3600e3] };

const clean = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
const one = s => clean(s).replace(/\s+/g, ' ');
export const normalizeCode = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const newCode = () => { const r = crypto.getRandomValues(new Uint8Array(12)); const s = [...r].map(x => CODE_CHARS[x % 32]).join(''); return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`; };
const hashCode = async c => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('church:' + normalizeCode(c))))].map(x => x.toString(16).padStart(2, '0')).join('');

const ready = new WeakSet();
export async function ensureChurch(db) {
  if (ready.has(db)) return;
  const q = sql => db.prepare(sql).bind().run();
  await q('CREATE TABLE IF NOT EXISTS churches (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, invite_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL)');
  await q("CREATE TABLE IF NOT EXISTS church_members (id INTEGER PRIMARY KEY AUTOINCREMENT, church_id INTEGER NOT NULL REFERENCES churches(id) ON DELETE CASCADE, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, dept TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'member', joined_at INTEGER NOT NULL)");
  await q("CREATE TABLE IF NOT EXISTS church_shares (id INTEGER PRIMARY KEY AUTOINCREMENT, church_id INTEGER NOT NULL REFERENCES churches(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', dept TEXT NOT NULL DEFAULT '', dept_only INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, client_key TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0, imports INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (church_id, author_id, client_key))");
  await q("CREATE TABLE IF NOT EXISTS church_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, church_id INTEGER NOT NULL REFERENCES churches(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, dept TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL)");
  await q('CREATE TABLE IF NOT EXISTS church_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, church_id INTEGER NOT NULL REFERENCES churches(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, target_id INTEGER NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL)');
  await q('CREATE TABLE IF NOT EXISTS church_prays (post_id INTEGER NOT NULL REFERENCES church_posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (post_id, user_id))');
  ready.add(db);
}

const memberOf = (db, userId) => db.prepare('SELECT m.id, m.church_id, m.name, m.dept, m.role, c.name AS church FROM church_members m JOIN churches c ON c.id = m.church_id WHERE m.user_id = ?').bind(userId).first();

// 이 사람이 교회에 남긴 것을 지우고 구성원에서 뺀다. 관리자가 없어지면 가장 먼저 들어온 사람이 이어받고, 아무도 없으면 교회 공간을 지운다.
async function dropMember(db, churchId, userId) {
  const mine = [userId, churchId];
  for (const sql of [
    "DELETE FROM church_comments WHERE kind='share' AND target_id IN (SELECT id FROM church_shares WHERE author_id=? AND church_id=?)",
    "DELETE FROM church_comments WHERE kind='post' AND target_id IN (SELECT id FROM church_posts WHERE author_id=? AND church_id=?)",
    'DELETE FROM church_prays WHERE post_id IN (SELECT id FROM church_posts WHERE author_id=? AND church_id=?)',
    'DELETE FROM church_prays WHERE user_id=? AND post_id IN (SELECT id FROM church_posts WHERE church_id=?)',
    'DELETE FROM church_comments WHERE author_id=? AND church_id=?',
    'DELETE FROM church_shares WHERE author_id=? AND church_id=?',
    'DELETE FROM church_posts WHERE author_id=? AND church_id=?',
    'DELETE FROM church_members WHERE user_id=? AND church_id=?',
  ]) await db.prepare(sql).bind(...mine).run();
  const left = await db.prepare("SELECT COUNT(*) AS c, SUM(role='admin') AS a FROM church_members WHERE church_id=?").bind(churchId).first();
  if (!left.c) await db.prepare('DELETE FROM churches WHERE id=?').bind(churchId).run();
  else if (!left.a) await db.prepare("UPDATE church_members SET role='admin' WHERE id = (SELECT id FROM church_members WHERE church_id=? ORDER BY joined_at, id LIMIT 1)").bind(churchId).run();
}

export async function churchPurge(db, userId) {
  await ensureChurch(db); const m = await memberOf(db, userId); if (m) await dropMember(db, m.church_id, userId);
}

// 가입 화면에서 교회 초대 코드를 쓴 경우: 코드가 맞는 교회를 찾고, 가입 뒤 구성원으로 넣는다
export async function churchByCode(db, code) {
  if (normalizeCode(code).length !== 12) return null; await ensureChurch(db);
  return db.prepare('SELECT c.id, (SELECT COUNT(*) FROM church_members m WHERE m.church_id=c.id) AS members FROM churches c WHERE c.invite_hash=?').bind(await hashCode(code)).first();
}
export async function addMember(db, churchId, userId, name, now, role = 'member') {
  await db.prepare('INSERT INTO church_members(church_id, user_id, name, role, joined_at) VALUES(?,?,?,?,?)').bind(churchId, userId, one(name).slice(0, CHURCH_LIMITS.person) || '새 구성원', role, now).run();
}

export async function handleChurch({ db, user, request, path, method, now, body, json, HttpError, limited, fail }) {
  await ensureChurch(db);
  const rest = path.slice('/api/church'.length) || '/'; const params = new URL(request.url).searchParams; let m;
  const need = (cond, msg, status = 400) => { if (!cond) throw new HttpError(status, msg); };
  const throttle = async name => { const [pre, max, win] = RATE[name]; const key = `${pre}:${user.id}`; need(!(await limited(db, key, max, now)), '잠시 동안 너무 많이 요청했어요. 나중에 다시 해 주세요.', 429); await fail(db, key, now, win); };
  const field = (v, max, label, min = 1) => { const s = one(v); need(s.length >= min && s.length <= max, `${label}은(는) ${min}~${max}자로 적어 주세요.`); return s; };
  let me = await memberOf(db, user.id);

  if (rest === '/' && method === 'GET') {
    if (!me) return json({ ok: true, church: null });
    const n = await db.prepare('SELECT (SELECT COUNT(*) FROM church_members WHERE church_id=?1) AS members, (SELECT COUNT(*) FROM church_shares WHERE church_id=?1) AS shares').bind(me.church_id).first();
    return json({ ok: true, church: { name: me.church, members: n.members, shares: n.shares }, me: { id: me.id, name: me.name, dept: me.dept, admin: me.role === 'admin' } });
  }
  if (rest === '/' && method === 'POST') {
    need(!me, '이미 교회 공간에 참여하고 있어요.', 409); const b = await body(request);
    const name = field(b.name, CHURCH_LIMITS.name, '교회 이름', 2); const person = field(b.person, CHURCH_LIMITS.person, '내 이름');
    await throttle('create'); const code = newCode(); const h = await hashCode(code);
    await db.prepare('INSERT INTO churches(name, invite_hash, created_at) VALUES(?,?,?)').bind(name, h, now).run();
    const c = await db.prepare('SELECT id FROM churches WHERE invite_hash=?').bind(h).first();
    await addMember(db, c.id, user.id, person, now, 'admin'); return json({ ok: true, code }, 201);
  }
  if (rest === '/join' && method === 'POST') {
    need(!me, '이미 교회 공간에 참여하고 있어요.', 409); const b = await body(request); const person = field(b.person, CHURCH_LIMITS.person, '내 이름');
    await throttle('join'); const c = await churchByCode(db, b.code); need(c, '교회 초대 코드가 맞지 않아요.', 403);
    need(c.members < CHURCH_LIMITS.members, '이 교회 공간은 인원이 가득 찼어요.', 403);
    await addMember(db, c.id, user.id, person, now); return json({ ok: true }, 201);
  }
  need(me, '먼저 교회 공간에 참여해 주세요.', 403);
  const cid = me.church_id; const admin = me.role === 'admin';
  const needAdmin = () => need(admin, '교회 관리자만 할 수 있어요.', 403);
  // 부서 공개 자료는 같은 부서 구성원·작성자·교회 관리자만
  const VISIBLE = '(s.dept_only = 0 OR s.author_id = ? OR s.dept = ? OR ? = 1)'; const vis = [user.id, me.dept, admin ? 1 : 0];

  if (rest === '/invite' && method === 'POST') { needAdmin(); const code = newCode(); await db.prepare('UPDATE churches SET invite_hash=? WHERE id=?').bind(await hashCode(code), cid).run(); return json({ ok: true, code }); }
  if (rest === '/members' && method === 'GET') {
    const r = await db.prepare('SELECT id, name, dept, role, user_id FROM church_members WHERE church_id=? ORDER BY dept, name, id').bind(cid).all();
    return json({ ok: true, items: r.results.map(x => ({ id: x.id, name: x.name, dept: x.dept, admin: x.role === 'admin', mine: x.user_id === user.id })) });
  }
  if (rest === '/me' && method === 'PUT') { const b = await body(request); await db.prepare('UPDATE church_members SET name=? WHERE id=?').bind(field(b.name, CHURCH_LIMITS.person, '내 이름'), me.id).run(); return json({ ok: true }); }
  if (rest === '/leave' && method === 'POST') { await dropMember(db, cid, user.id); return json({ ok: true }); }
  if ((m = rest.match(/^\/members\/(\d+)$/))) {
    needAdmin(); const t = await db.prepare('SELECT id, user_id, role, dept FROM church_members WHERE id=? AND church_id=?').bind(Number(m[1]), cid).first(); need(t, '구성원을 찾을 수 없어요.', 404);
    if (method === 'PUT') {
      const b = await body(request); const dept = one(b.dept ?? t.dept); need(dept.length <= CHURCH_LIMITS.dept, `부서 이름은 ${CHURCH_LIMITS.dept}자까지예요.`);
      const role = b.admin === undefined ? t.role : b.admin === true ? 'admin' : 'member';
      need(!(t.user_id === user.id && role !== 'admin' && (await db.prepare("SELECT COUNT(*) AS c FROM church_members WHERE church_id=? AND role='admin'").bind(cid).first()).c < 2), '관리자가 한 명은 있어야 해요. 다른 분을 먼저 관리자로 지정해 주세요.');
      await db.prepare('UPDATE church_members SET dept=?, role=? WHERE id=?').bind(dept, role, t.id).run(); return json({ ok: true });
    }
    if (method === 'DELETE') { need(t.user_id !== user.id, '나는 ‘교회 공간 나가기’를 이용해 주세요.'); await dropMember(db, cid, t.user_id); return json({ ok: true }); }
  }

  // ----- 사역 자료실 -----
  const SHARE_COLS = 's.id, s.kind, s.title, s.summary, s.dept, s.dept_only, s.client_key, s.views, s.imports, s.created_at, s.updated_at, s.author_id, m.name AS author, (SELECT COUNT(*) FROM church_comments c WHERE c.kind=\'share\' AND c.target_id=s.id) AS comments';
  const SHARE_FROM = 'FROM church_shares s LEFT JOIN church_members m ON m.user_id = s.author_id AND m.church_id = s.church_id';
  const shareOut = r => ({ id: r.id, kind: r.kind, title: r.title, summary: r.summary, dept: r.dept, deptOnly: !!r.dept_only, author: r.author || '', mine: r.author_id === user.id, key: r.author_id === user.id ? r.client_key : undefined, views: r.views, imports: r.imports, comments: r.comments, at: r.created_at, updated: r.updated_at });
  const comments = async (kind, id) => (await db.prepare('SELECT c.id, c.body, c.created_at, c.author_id, m.name AS author FROM church_comments c LEFT JOIN church_members m ON m.user_id=c.author_id AND m.church_id=c.church_id WHERE c.church_id=? AND c.kind=? AND c.target_id=? ORDER BY c.id LIMIT 200').bind(cid, kind, id).all()).results.map(c => ({ id: c.id, body: c.body, author: c.author || '', mine: c.author_id === user.id, at: c.created_at }));
  const loadShare = async id => { const r = await db.prepare(`SELECT ${SHARE_COLS}, s.body ${SHARE_FROM} WHERE s.id=? AND s.church_id=? AND ${VISIBLE}`).bind(id, cid, ...vis).first(); need(r, '자료를 찾을 수 없어요. 지워졌거나 볼 수 없는 자료예요.', 404); return r; };

  if (rest === '/shares' && method === 'GET') {
    const where = ['s.church_id = ?', VISIBLE]; const args = [cid, ...vis]; const kind = params.get('kind'); const dept = one(params.get('dept')).slice(0, CHURCH_LIMITS.dept); const q = one(params.get('q')).slice(0, 30); const before = Math.trunc(Number(params.get('before'))) || 0;
    if (Object.hasOwn(SHARE_KINDS, kind || '')) { where.push('s.kind = ?'); args.push(kind); }
    if (dept) { where.push('s.dept = ?'); args.push(dept); }
    if (q) { const like = `%${q.replace(/[\\%_]/g, c => '\\' + c)}%`; where.push("(s.title LIKE ? ESCAPE '\\' OR s.summary LIKE ? ESCAPE '\\' OR m.name LIKE ? ESCAPE '\\')"); args.push(like, like, like); }
    if (params.get('mine') === '1') { where.push('s.author_id = ?'); args.push(user.id); }
    if (before) { where.push('s.id < ?'); args.push(before); }
    const r = (await db.prepare(`SELECT ${SHARE_COLS} ${SHARE_FROM} WHERE ${where.join(' AND ')} ORDER BY s.id DESC LIMIT ${CHURCH_LIMITS.page + 1}`).bind(...args).all()).results;
    const items = r.slice(0, CHURCH_LIMITS.page).map(shareOut);
    return json({ ok: true, items, next: r.length > CHURCH_LIMITS.page ? items[items.length - 1].id : 0 });
  }
  if (rest === '/shares' && method === 'POST') {
    const b = await body(request, SHARE_MAX + 4000); const title = field(b.title, CHURCH_LIMITS.title, '제목', 2); const summary = clean(b.summary); need(summary.length <= CHURCH_LIMITS.summary, `설명은 ${CHURCH_LIMITS.summary}자까지예요.`);
    const key = String(b.key || ''); need(/^[a-z]+-[a-z0-9-]{1,40}$/.test(key) && key.startsWith(b.kind + '-'), '공유 요청 형식이 올바르지 않아요.');
    const data = cleanShare(b.kind, b.data, msg => { throw new HttpError(422, msg); });
    const deptOnly = b.deptOnly === true; need(!deptOnly || me.dept, '부서에만 공개하려면 관리자가 내 부서를 먼저 지정해야 해요.');
    await throttle('share');
    const find = () => db.prepare('SELECT id FROM church_shares WHERE church_id=? AND author_id=? AND client_key=?').bind(cid, user.id, key).first();
    const had = await find();
    if (!had) need((await db.prepare('SELECT COUNT(*) AS c FROM church_shares WHERE church_id=?').bind(cid).first()).c < CHURCH_LIMITS.shares, '자료실이 가득 찼어요. 안 쓰는 자료를 지워 주세요.', 403);
    // 같은 자료를 다시 보내면(재시도·공유본 업데이트) 한 건을 고친다
    await db.prepare('INSERT INTO church_shares(church_id, author_id, kind, title, summary, dept, dept_only, body, client_key, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(church_id, author_id, client_key) DO UPDATE SET title=excluded.title, summary=excluded.summary, dept=excluded.dept, dept_only=excluded.dept_only, body=excluded.body, updated_at=excluded.updated_at')
      .bind(cid, user.id, b.kind, title, summary, me.dept, deptOnly ? 1 : 0, JSON.stringify(data), key, now, now).run();
    return json({ ok: true, id: (await find()).id, updated: !!had }, had ? 200 : 201);
  }
  if ((m = rest.match(/^\/shares\/(\d+)(\/imported)?$/))) {
    const r = await loadShare(Number(m[1]));
    if (m[2] && method === 'POST') { if (r.author_id !== user.id) await db.prepare('UPDATE church_shares SET imports = imports + 1 WHERE id=?').bind(r.id).run(); return json({ ok: true }); }
    if (!m[2] && method === 'GET') {
      if (r.author_id !== user.id) { await db.prepare('UPDATE church_shares SET views = views + 1 WHERE id=?').bind(r.id).run(); r.views++; }
      return json({ ok: true, share: { ...shareOut(r), data: JSON.parse(r.body), canDelete: admin || r.author_id === user.id }, comments: await comments('share', r.id) });
    }
    if (!m[2] && method === 'DELETE') {
      need(admin || r.author_id === user.id, '내가 올린 자료만 지울 수 있어요.', 403);
      await db.prepare("DELETE FROM church_comments WHERE kind='share' AND target_id=?").bind(r.id).run(); await db.prepare('DELETE FROM church_shares WHERE id=?').bind(r.id).run(); return json({ ok: true });
    }
  }

  // ----- 활동 소식 -----
  const POST_COLS = "p.id, p.title, p.body, p.dept, p.created_at, p.author_id, m.name AS author, (SELECT COUNT(*) FROM church_comments c WHERE c.kind='post' AND c.target_id=p.id) AS comments, (SELECT COUNT(*) FROM church_prays y WHERE y.post_id=p.id) AS prays, EXISTS(SELECT 1 FROM church_prays y WHERE y.post_id=p.id AND y.user_id=?) AS prayed";
  const POST_FROM = 'FROM church_posts p LEFT JOIN church_members m ON m.user_id = p.author_id AND m.church_id = p.church_id';
  const postOut = r => ({ id: r.id, title: r.title, body: r.body, dept: r.dept, author: r.author || '', mine: r.author_id === user.id, canDelete: admin || r.author_id === user.id, comments: r.comments, prays: r.prays, prayed: !!r.prayed, at: r.created_at });
  const loadPost = async id => { const r = await db.prepare(`SELECT ${POST_COLS} ${POST_FROM} WHERE p.id=? AND p.church_id=?`).bind(user.id, id, cid).first(); need(r, '소식을 찾을 수 없어요.', 404); return r; };

  if (rest === '/posts' && method === 'GET') {
    const before = Math.trunc(Number(params.get('before'))) || 0;
    const r = (await db.prepare(`SELECT ${POST_COLS} ${POST_FROM} WHERE p.church_id=? AND (?=0 OR p.id<?) ORDER BY p.id DESC LIMIT ${CHURCH_LIMITS.page + 1}`).bind(user.id, cid, before, before).all()).results;
    const items = r.slice(0, CHURCH_LIMITS.page).map(postOut);
    return json({ ok: true, items, next: r.length > CHURCH_LIMITS.page ? items[items.length - 1].id : 0 });
  }
  if (rest === '/posts' && method === 'POST') {
    const b = await body(request, CHURCH_LIMITS.post + 1000); const title = field(b.title, CHURCH_LIMITS.title, '제목', 2); const text = clean(b.body); need(text.length >= 2 && text.length <= CHURCH_LIMITS.post, `내용은 2~${CHURCH_LIMITS.post}자로 적어 주세요.`);
    await throttle('post'); await db.prepare('INSERT INTO church_posts(church_id, author_id, dept, title, body, created_at) VALUES(?,?,?,?,?,?)').bind(cid, user.id, me.dept, title, text, now).run();
    return json({ ok: true }, 201);
  }
  if ((m = rest.match(/^\/posts\/(\d+)(\/pray)?$/))) {
    const r = await loadPost(Number(m[1]));
    if (m[2] && method === 'POST') {
      const b = await body(request);
      await db.prepare(b.on === false ? 'DELETE FROM church_prays WHERE post_id=? AND user_id=?' : 'INSERT OR IGNORE INTO church_prays(post_id, user_id) VALUES(?,?)').bind(r.id, user.id).run();
      return json({ ok: true });
    }
    if (!m[2] && method === 'GET') return json({ ok: true, post: postOut(r), comments: await comments('post', r.id) });
    if (!m[2] && method === 'DELETE') {
      need(admin || r.author_id === user.id, '내가 올린 소식만 지울 수 있어요.', 403);
      await db.prepare("DELETE FROM church_comments WHERE kind='post' AND target_id=?").bind(r.id).run(); await db.prepare('DELETE FROM church_prays WHERE post_id=?').bind(r.id).run(); await db.prepare('DELETE FROM church_posts WHERE id=?').bind(r.id).run(); return json({ ok: true });
    }
  }
  if (rest === '/comments' && method === 'POST') {
    const b = await body(request, CHURCH_LIMITS.comment + 500); const kind = b.kind === 'share' ? 'share' : 'post'; const text = clean(b.body); need(text && text.length <= CHURCH_LIMITS.comment, `댓글은 1~${CHURCH_LIMITS.comment}자로 적어 주세요.`);
    const target = kind === 'share' ? await loadShare(Math.trunc(Number(b.id)) || 0) : await loadPost(Math.trunc(Number(b.id)) || 0);
    await throttle('comment'); await db.prepare('INSERT INTO church_comments(church_id, author_id, kind, target_id, body, created_at) VALUES(?,?,?,?,?,?)').bind(cid, user.id, kind, target.id, text, now).run();
    return json({ ok: true }, 201);
  }
  if ((m = rest.match(/^\/comments\/(\d+)$/)) && method === 'DELETE') {
    const c = await db.prepare('SELECT id, author_id FROM church_comments WHERE id=? AND church_id=?').bind(Number(m[1]), cid).first(); need(c, '댓글을 찾을 수 없어요.', 404);
    need(admin || c.author_id === user.id, '내가 쓴 댓글만 지울 수 있어요.', 403); await db.prepare('DELETE FROM church_comments WHERE id=?').bind(c.id).run(); return json({ ok: true });
  }
  return null;
}
