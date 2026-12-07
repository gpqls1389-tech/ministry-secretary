// Phone-Teacher 연동 API: /api/teacher
// 교역자(owner)가 반마다 일회용 초대 코드를 만들고 → 교사가 수락하고 → 교역자가 승인해야 연결된다.
// 모든 요청은 세션 계정이 그 연결의 교역자인지 교사인지 서버에서 확인한다. 교사에게 교역자의 user_state는 열지 않는다.
import { cleanPacket, cleanRecord, TEACHER_LIMITS } from '../../public/js/teachershare.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const normalize = c => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const newCode = () => { const s = [...crypto.getRandomValues(new Uint8Array(12))].map(x => CODE_CHARS[x % 32]).join(''); return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`; };
const hashCode = async c => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('teacher:' + normalize(c))))].map(x => x.toString(16).padStart(2, '0')).join('');
const one = v => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim();

const ready = new WeakSet();
export async function ensureTeacher(db) {
  if (ready.has(db)) return;
  const q = sql => db.prepare(sql).bind().run();
  await q("CREATE TABLE IF NOT EXISTS teacher_links (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, teacher_id TEXT REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, dept TEXT NOT NULL, class_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'lead', status TEXT NOT NULL DEFAULT 'invited', invite_hash TEXT UNIQUE, invite_expires INTEGER, created_at INTEGER NOT NULL, approved_at INTEGER)");
  await q('CREATE INDEX IF NOT EXISTS idx_teacher_links_owner ON teacher_links(owner_id)');
  await q('CREATE INDEX IF NOT EXISTS idx_teacher_links_teacher ON teacher_links(teacher_id)');
  await q('CREATE TABLE IF NOT EXISTS class_packets (link_id INTEGER PRIMARY KEY REFERENCES teacher_links(id) ON DELETE CASCADE, revision INTEGER NOT NULL, body TEXT NOT NULL, updated_at INTEGER NOT NULL)');
  // 연결을 해제해도 이미 보낸 기록은 교역자가 받을 수 있게 남긴다(link_id만 비움). 계정을 지우면 함께 지워진다.
  await q('CREATE TABLE IF NOT EXISTS teacher_records (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, link_id INTEGER REFERENCES teacher_links(id) ON DELETE SET NULL, teacher_name TEXT NOT NULL, dept TEXT NOT NULL, class_name TEXT NOT NULL, kind TEXT NOT NULL, rkey TEXT NOT NULL, body TEXT NOT NULL, applied INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL, UNIQUE (link_id, rkey))');
  await q('CREATE INDEX IF NOT EXISTS idx_teacher_records_owner ON teacher_records(owner_id, applied, id)');
  // 접근 기록: 교사가 반 자료를 열었는지·기록을 보냈는지(내용은 담지 않는다). 연결이 지워지면 함께 지워진다.
  await q('CREATE TABLE IF NOT EXISTS teacher_access (id INTEGER PRIMARY KEY AUTOINCREMENT, link_id INTEGER NOT NULL REFERENCES teacher_links(id) ON DELETE CASCADE, action TEXT NOT NULL, at INTEGER NOT NULL)');
  await q('CREATE INDEX IF NOT EXISTS idx_teacher_access_link ON teacher_access(link_id, at)');
  ready.add(db);
}

export async function teacherPurge(db, userId) {
  await ensureTeacher(db);
  await db.prepare('DELETE FROM teacher_records WHERE owner_id=? OR teacher_id=?').bind(userId, userId).run();
  await db.prepare('DELETE FROM teacher_access WHERE link_id IN (SELECT id FROM teacher_links WHERE owner_id=? OR teacher_id=?)').bind(userId, userId).run();
  await db.prepare('DELETE FROM class_packets WHERE link_id IN (SELECT id FROM teacher_links WHERE owner_id=? OR teacher_id=?)').bind(userId, userId).run();
  await db.prepare('DELETE FROM teacher_links WHERE owner_id=? OR teacher_id=?').bind(userId, userId).run();
}

export async function handleTeacher({ db, user, request, path, method, now, body, json, HttpError, limited, fail }) {
  await ensureTeacher(db);
  const rest = path.slice('/api/teacher'.length) || '/'; let m;
  const need = (cond, msg, status = 400) => { if (!cond) throw new HttpError(status, msg); };
  const bad = msg => { throw new HttpError(400, msg); };
  const field = (v, max, label) => { const s = one(v); need(s && s.length <= max, `${label}은(는) 1~${max}자로 적어 주세요.`); return s; };
  const ownLink = async id => { const r = await db.prepare('SELECT * FROM teacher_links WHERE id=? AND owner_id=?').bind(Number(id), user.id).first(); need(r, '연결을 찾을 수 없어요.', 404); return r; };
  // 교사 쪽: 승인된 내 연결만
  const myClass = async id => { const r = await db.prepare("SELECT * FROM teacher_links WHERE id=? AND teacher_id=? AND status='active'").bind(Number(id), user.id).first(); need(r, '반을 찾을 수 없어요.', 404); return r; };
  // 접근 기록 남기기: 같은 동작은 30분에 한 번만, 180일이 지난 기록은 지운다. 기록이 실패해도 본래 동작은 막지 않는다.
  const logAccess = async (linkId, action) => { try {
    await db.prepare('INSERT INTO teacher_access(link_id, action, at) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM teacher_access WHERE link_id=? AND action=? AND at>?)').bind(linkId, action, now, linkId, action, now - 30 * 60e3).run();
    await db.prepare('DELETE FROM teacher_access WHERE link_id=? AND at<?').bind(linkId, now - 180 * 864e5).run();
  } catch { /* 무시 */ } };
  const packetOf = async linkId => db.prepare('SELECT revision, body, updated_at FROM class_packets WHERE link_id=?').bind(linkId).first();

  // ----- 교역자(Pro) -----
  if (rest === '/links' && method === 'GET') {
    const r = await db.prepare('SELECT l.id, l.name, l.dept, l.class_name, l.role, l.status, l.invite_expires, u.email, u.name AS account, p.revision, p.updated_at FROM teacher_links l LEFT JOIN users u ON u.id=l.teacher_id LEFT JOIN class_packets p ON p.link_id=l.id WHERE l.owner_id=? ORDER BY l.dept, l.class_name, l.id').bind(user.id).all();
    return json({ ok: true, items: r.results.map(x => ({ id: x.id, name: x.name, dept: x.dept, className: x.class_name, role: x.role, status: x.status, expired: x.status === 'invited' && x.invite_expires <= now, email: x.email || '', account: x.account || '', revision: x.revision || 0, sharedAt: x.updated_at || 0 })) });
  }
  if ((m = rest.match(/^\/links\/(\d{1,12})\/access$/)) && method === 'GET') { // 이 교사가 반 자료를 언제 열고 기록을 보냈는지(최근 30건)
    const l = await ownLink(m[1]);
    const r = await db.prepare('SELECT action, at FROM teacher_access WHERE link_id=? ORDER BY at DESC, id DESC LIMIT 30').bind(l.id).all();
    return json({ ok: true, items: r.results.map(x => ({ action: x.action, at: x.at })) });
  }
  if (rest === '/invites' && method === 'POST') {
    const b = await body(request); const name = field(b.name, 20, '교사 이름'); const dept = field(b.dept, 12, '부서'); const cls = field(b.className, 30, '반');
    await db.prepare("DELETE FROM teacher_links WHERE owner_id=? AND status='invited' AND invite_expires<=?").bind(user.id, now).run();
    const n = await db.prepare('SELECT COUNT(*) AS c FROM teacher_links WHERE owner_id=?').bind(user.id).first();
    need(n.c < TEACHER_LIMITS.links, `교사 연결은 ${TEACHER_LIMITS.links}명까지예요.`, 403);
    const code = newCode();
    await db.prepare('INSERT INTO teacher_links(owner_id, name, dept, class_name, role, invite_hash, invite_expires, created_at) VALUES(?,?,?,?,?,?,?,?)').bind(user.id, name, dept, cls, b.role === 'assist' ? 'assist' : 'lead', await hashCode(code), now + TEACHER_LIMITS.inviteMs, now).run();
    return json({ ok: true, code, expires: now + TEACHER_LIMITS.inviteMs }, 201); // 코드는 이때 한 번만 보여 준다(서버에는 해시만)
  }
  if ((m = rest.match(/^\/links\/(\d{1,12})\/approve$/)) && method === 'POST') {
    const l = await ownLink(m[1]); need(l.status === 'pending', '승인을 기다리는 연결이 아니에요.', 409);
    await db.prepare("UPDATE teacher_links SET status='active', approved_at=? WHERE id=?").bind(now, l.id).run(); return json({ ok: true });
  }
  if ((m = rest.match(/^\/links\/(\d{1,12})$/)) && method === 'DELETE') { // 거절·초대 취소·연결 해제
    const l = await ownLink(m[1]);
    await db.prepare('DELETE FROM class_packets WHERE link_id=?').bind(l.id).run(); await db.prepare('DELETE FROM teacher_links WHERE id=?').bind(l.id).run(); return json({ ok: true });
  }
  if ((m = rest.match(/^\/links\/(\d{1,12})\/packet$/)) && method === 'PUT') {
    const l = await ownLink(m[1]); need(l.status === 'active', '승인한 교사에게만 반 자료를 올릴 수 있어요.', 409);
    const text = JSON.stringify(cleanPacket(await body(request, 40_000)));
    await db.prepare('INSERT INTO class_packets(link_id, revision, body, updated_at) VALUES(?,1,?,?) ON CONFLICT(link_id) DO UPDATE SET revision=revision+1, body=excluded.body, updated_at=excluded.updated_at').bind(l.id, text, now).run();
    return json({ ok: true, revision: (await packetOf(l.id)).revision });
  }
  if (rest === '/inbox' && method === 'GET') {
    const r = (await db.prepare(`SELECT id, teacher_name, dept, class_name, kind, body, rev, updated_at FROM teacher_records WHERE owner_id=? AND applied=0 ORDER BY id LIMIT ${TEACHER_LIMITS.batch + 1}`).bind(user.id).all()).results;
    return json({ ok: true, more: r.length > TEACHER_LIMITS.batch, items: r.slice(0, TEACHER_LIMITS.batch).map(x => ({ id: x.id, rev: x.rev, teacher: x.teacher_name, dept: x.dept, className: x.class_name, kind: x.kind, data: JSON.parse(x.body), at: x.updated_at })) });
  }
  if (rest === '/inbox/ack' && method === 'POST') { // 받은 뒤에 교사가 다시 고친 기록(rev가 달라짐)은 그대로 남겨 다시 받게 한다
    const b = await body(request); const items = (Array.isArray(b.items) ? b.items : []).slice(0, TEACHER_LIMITS.batch); let n = 0;
    for (const x of items) { if (!x || !Number.isSafeInteger(x.id) || !Number.isSafeInteger(x.rev)) continue; n += (await db.prepare('UPDATE teacher_records SET applied=1 WHERE id=? AND rev=? AND owner_id=? AND applied=0').bind(x.id, x.rev, user.id).run()).meta.changes; }
    return json({ ok: true, applied: n });
  }

  // ----- 교사(Teacher) -----
  if (rest === '/accept' && method === 'POST') {
    need(!(await limited(db, `tca:${user.id}`, 10, now)) && !(await limited(db, 'tca:all', 100, now)), '초대 코드 입력이 너무 많아요. 1시간 뒤에 다시 해 주세요.', 429);
    const code = normalize((await body(request)).code);
    const l = code.length === 12 ? await db.prepare("SELECT id, owner_id FROM teacher_links WHERE invite_hash=? AND status='invited' AND invite_expires>?").bind(await hashCode(code), now).first() : null;
    if (!l) { await fail(db, `tca:${user.id}`, now, 3600e3); await fail(db, 'tca:all', now, 3600e3); need(false, '초대 코드가 맞지 않거나 기간이 지났어요.', 403); }
    need(l.owner_id !== user.id, '내가 만든 초대는 내가 수락할 수 없어요.', 409);
    const done = await db.prepare("UPDATE teacher_links SET teacher_id=?, status='pending', invite_hash=NULL, invite_expires=NULL WHERE id=? AND status='invited'").bind(user.id, l.id).run();
    need(done.meta.changes === 1, '이미 사용한 초대 코드예요.', 409); return json({ ok: true }, 201);
  }
  if (rest === '/classes' && method === 'GET') {
    const r = await db.prepare('SELECT l.id, l.dept, l.class_name, l.role, l.status, u.name AS owner FROM teacher_links l JOIN users u ON u.id=l.owner_id WHERE l.teacher_id=? ORDER BY l.id').bind(user.id).all();
    return json({ ok: true, items: r.results.map(x => ({ id: x.id, dept: x.dept, className: x.class_name, role: x.role, status: x.status, owner: x.owner })) });
  }
  if ((m = rest.match(/^\/classes\/(\d{1,12})$/)) && method === 'GET') {
    const l = await myClass(m[1]); const p = await packetOf(l.id); await logAccess(l.id, 'open');
    return json({ ok: true, dept: l.dept, className: l.class_name, revision: p ? p.revision : 0, sharedAt: p ? p.updated_at : 0, packet: p ? JSON.parse(p.body) : null });
  }
  if ((m = rest.match(/^\/classes\/(\d{1,12})\/leave$/)) && method === 'POST') { // 승인 전에도 나갈 수 있다
    const r = await db.prepare('SELECT id FROM teacher_links WHERE id=? AND teacher_id=?').bind(Number(m[1]), user.id).first(); need(r, '반을 찾을 수 없어요.', 404);
    await db.prepare('DELETE FROM class_packets WHERE link_id=?').bind(r.id).run(); await db.prepare('DELETE FROM teacher_links WHERE id=?').bind(r.id).run(); return json({ ok: true });
  }
  if ((m = rest.match(/^\/classes\/(\d{1,12})\/records$/))) {
    const l = await myClass(m[1]);
    if (method === 'GET') {
      const r = await db.prepare('SELECT kind, body, applied, updated_at FROM teacher_records WHERE link_id=? AND teacher_id=? ORDER BY updated_at DESC, id DESC LIMIT 100').bind(l.id, user.id).all();
      return json({ ok: true, items: r.results.map(x => ({ kind: x.kind, data: JSON.parse(x.body), received: !!x.applied, at: x.updated_at })) });
    }
    if (method === 'POST') {
      need(!(await limited(db, `tcr:${user.id}`, 300, now)), '잠시 동안 너무 많이 보냈어요. 나중에 다시 해 주세요.', 429);
      const b = await body(request, 40_000); need(Array.isArray(b.records) && b.records.length && b.records.length <= TEACHER_LIMITS.batch, `기록은 한 번에 1~${TEACHER_LIMITS.batch}건이에요.`);
      const p = await packetOf(l.id); need(p, '아직 받은 반 자료가 없어요.', 409); const packet = JSON.parse(p.body);
      const records = b.records.map(r => cleanRecord(r, packet, bad)); // 하나라도 틀리면 아무것도 저장하지 않는다
      const waiting = await db.prepare('SELECT COUNT(*) AS c FROM teacher_records WHERE link_id=? AND applied=0').bind(l.id).first();
      need(waiting.c + records.length <= TEACHER_LIMITS.pending, '교역자가 아직 받지 않은 기록이 너무 많아요.', 409);
      await fail(db, `tcr:${user.id}`, now, 3600e3);
      for (const r of records) { // 같은 내용을 다시 보내면(재전송) 그대로 두고, 바뀐 내용만 새 기록으로 받게 한다
        await db.prepare('INSERT INTO teacher_records(owner_id, teacher_id, link_id, teacher_name, dept, class_name, kind, rkey, body, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(link_id, rkey) DO UPDATE SET body=excluded.body, applied=0, rev=rev+1, updated_at=excluded.updated_at WHERE body<>excluded.body')
          .bind(l.owner_id, user.id, l.id, l.name, l.dept, l.class_name, r.kind, r.key, JSON.stringify(r.data), now).run();
      }
      await logAccess(l.id, 'send');
      return json({ ok: true, saved: records.length }, 201);
    }
  }
  return null;
}
