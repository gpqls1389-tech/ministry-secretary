// 통합 검색의 계산(화면 없음, MB12.39). 이름 검색과 같은 규칙(띄어쓰기·대소문자 무시)으로 교인·예배·설교·행사·업무·일정·공과·문서를 찾는다.
// 연락처·메모 같은 상세 정보는 검색하지 않는다.
import { norm } from './attsearch.js';

export const SEARCH_TYPES = [['person', '교인'], ['service', '예배'], ['sermon', '설교'], ['event', '행사'], ['task', '업무'], ['schedule', '일정'], ['lesson', '공과'], ['doc', '문서']];
export const SEARCH_MAX = 30; // 유형마다 보여 주는 최대 개수

export function searchAll(store, query, { depts = null } = {}) {
  const q = norm(query); if (!q) return [];
  const S = store.get(); const found = new Map(SEARCH_TYPES.map(([k]) => [k, []]));
  const hit = (...v) => v.some(x => x && norm(x).includes(q));
  const mine = id => !depts || !depts.size || !id || depts.has(id);
  const add = (type, deptId, title, sub, href, extra = {}) => { if (mine(deptId)) found.get(type).push({ type, deptId: deptId || 0, title, sub, href, ...extra }); };
  for (const p of S.people) if (hit(p.name, p.class_name)) add('person', p.dept_id, p.name, [p.class_name, p.status === 'active' ? '' : '명단 제외·부재'].filter(Boolean).join(' · '), '', { personId: p.id });
  for (const s of S.services) if (hit(s.title, s.sermon_title, s.scripture, s.leader)) add('service', s.dept_id, s.title, [s.date, s.sermon_title, s.scripture].filter(Boolean).join(' · '), `#service/${s.id}`, { date: s.date });
  for (const o of S.sermons || []) if (hit(o.title, o.scripture)) add('sermon', o.dept_id, o.title, o.scripture || '', `#sermon/${o.id}`, { date: o.updated });
  const events = new Map(S.events.map(e => [e.id, e]));
  for (const e of S.events) if (hit(e.title, e.type, e.place, e.owner)) add('event', e.dept_id, e.title, [e.start_date, e.place].filter(Boolean).join(' · '), `#event/${e.id}`, { date: e.start_date });
  for (const k of S.tasks) { const e = events.get(k.event_id); if (e && hit(k.title, k.assignee)) add('task', e.dept_id, k.title, [e.title, k.due, k.status === 'done' ? '완료' : ''].filter(Boolean).join(' · '), `#event/${e.id}`, { date: k.due }); }
  for (const s of S.schedules || []) if (hit(s.title, s.type, s.place, s.owner)) add('schedule', s.dept_id, s.title, [s.date, s.type, s.place].filter(Boolean).join(' · '), `#schedule/${s.id}`, { date: s.date });
  for (const c of S.curricula || []) { const l = c.lessons.filter(x => hit(x.title, x.scripture)); if (hit(c.name) || l.length) add('lesson', c.dept_id, c.name, l.slice(0, 3).map(x => `${x.no}과 ${x.title || x.scripture}`).join(', '), `#curriculum/${c.id}`); }
  for (const d of S.docs || []) if (hit(d.title, ...Object.values(d.values).filter(v => typeof v === 'string'))) add('doc', d.dept_id, d.title || '문서', d.updated || '', `#doc/${d.id}`, { date: d.updated });
  return SEARCH_TYPES.map(([type, label]) => { const all = found.get(type).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || a.title.localeCompare(b.title, 'ko'));
    return { type, label, total: all.length, items: all.slice(0, SEARCH_MAX).sort((a, b) => a.deptId - b.deptId) }; }).filter(g => g.total);
}
