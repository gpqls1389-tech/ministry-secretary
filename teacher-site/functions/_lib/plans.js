// 개인 공과 준비실: 교사가 자기 계정에 저장하는 수업 준비 노트. 교회 연결과 무관하고, 학생 정보는 담지 않는다.
export const PLAN_LIMIT = 200;
const MAX = { title: 80, scripture: 80, age: 20, goal: 300, intro: 800, body: 1200, closing: 800, questions: 800, activity: 800, supplies: 300, memo: 800 };
export const AGES = ['유아', '유치', '유년', '초등', '중고등', '청년', '혼합'];
const clip = (v, n) => String(v == null ? '' : v).replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);

export function cleanPlan(d = {}) {
  const o = {}; for (const [k, n] of Object.entries(MAX)) o[k] = k === 'title' || k === 'scripture' || k === 'age' ? clip(d[k], n).replace(/\s+/g, ' ') : clip(d[k], n);
  if (!AGES.includes(o.age)) o.age = '';
  const m = Math.trunc(Number(d.minutes)); o.minutes = Number.isFinite(m) && m >= 5 && m <= 180 ? m : 0;
  if (!o.title) return null;
  return o;
}

// 목록·상세·저장·삭제. 모두 로그인한 본인 것만 다룬다.
export async function handlePlans({ db, account, request, path, method, now, json, readJson }) {
  const sub = account.sub; let m;
  if (path === '/api/plans' && method === 'GET') {
    const r = await db.prepare('SELECT id, title, body, updated_at FROM lesson_plans WHERE sub=? ORDER BY updated_at DESC, id DESC LIMIT ?').bind(sub, PLAN_LIMIT).all();
    return json({ ok: true, items: r.results.map(x => { const b = JSON.parse(x.body); return { id: x.id, title: x.title, scripture: b.scripture || '', age: b.age || '', updated: x.updated_at }; }) });
  }
  if (path === '/api/plans' && method === 'POST') {
    const plan = cleanPlan(await readJson(request)); if (!plan) return json({ ok: false, error: '공과 제목을 적어 주세요.' }, 400);
    const n = await db.prepare('SELECT COUNT(*) AS c FROM lesson_plans WHERE sub=?').bind(sub).first();
    if (n.c >= PLAN_LIMIT) return json({ ok: false, error: `공과 노트는 ${PLAN_LIMIT}개까지 저장할 수 있어요.` }, 409);
    const r = await db.prepare('INSERT INTO lesson_plans(sub, title, body, created_at, updated_at) VALUES(?,?,?,?,?) RETURNING id').bind(sub, plan.title, JSON.stringify(plan), now, now).first();
    return json({ ok: true, id: r.id }, 201);
  }
  if ((m = path.match(/^\/api\/plans\/(\d{1,12})$/))) {
    const id = Number(m[1]); const row = await db.prepare('SELECT id, body, updated_at FROM lesson_plans WHERE id=? AND sub=?').bind(id, sub).first();
    if (!row) return json({ ok: false, error: '공과 노트를 찾을 수 없어요.' }, 404);
    if (method === 'GET') return json({ ok: true, id, updated: row.updated_at, plan: JSON.parse(row.body) });
    if (method === 'PUT') {
      const plan = cleanPlan(await readJson(request)); if (!plan) return json({ ok: false, error: '공과 제목을 적어 주세요.' }, 400);
      await db.prepare('UPDATE lesson_plans SET title=?, body=?, updated_at=? WHERE id=? AND sub=?').bind(plan.title, JSON.stringify(plan), now, id, sub).run();
      return json({ ok: true, id });
    }
    if (method === 'DELETE') { await db.prepare('DELETE FROM lesson_plans WHERE id=? AND sub=?').bind(id, sub).run(); return json({ ok: true }); }
  }
  return null;
}
