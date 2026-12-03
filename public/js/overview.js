// 전체 사역 현황의 집계(화면 없음, MB12.38). 대시보드·통합 업무·통합 일정·출석 통계·통합 회계·주간 보고가 같은 계산을 쓴다.
// 계산 기준
//  · 출석: 정기예배 중 출석 기록이 있는 회차만. 출석률 = 출석 ÷ 기록한 인원(출석+결석). 기록이 없으면 null(0과 구분).
//  · 인원: 명단의 ‘재적(활동)’ 상태. 이름과 생년(또는 생일·연락처)이 같은 기록이 두 부서 이상에 있으면 같은 사람으로 본다.
//  · 업무: 취소하지 않은 행사의 끝나지 않은 준비 업무.
import { addDays, daysBetween, careContacts } from './dashboard.js';

const mondayOf = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
export const weekStart = mondayOf;

// 여러 부서에 따로 등록된 같은 사람 묶기: 사람 번호 → 대표 번호
export function identities(people) {
  const parent = new Map(people.map(p => [p.id, p.id]));
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const seen = new Map();
  for (const p of people) {
    const name = String(p.name || '').replace(/\s+/g, ''); const i = p.info || {};
    const phone = String(i.phone || '').replace(/\D/g, '');
    for (const k of [p.birth_year && `y${p.birth_year}`, i.birth && `b${i.birth}`, phone.length >= 9 && `p${phone}`]) {
      if (!k) continue; const key = `${name}|${k}`; const other = seen.get(key);
      if (!other) seen.set(key, p);
      else if (other.dept_id !== p.dept_id) parent.set(find(p.id), find(other.id));
    }
  }
  return new Map(people.map(p => [p.id, find(p.id)]));
}

export function headcount(people) {
  const active = people.filter(p => p.status === 'active'); const ids = identities(active);
  const unique = new Set(ids.values()).size;
  return { registered: active.length, unique, duplicates: active.length - unique, away: people.filter(p => p.status === 'away').length };
}

// 부서별 출석 회차(날짜 오름차순). 같은 날 예배가 여럿이면 사람을 한 번만 센다.
export function sessions(store, from = '0000-01-01', to = store.today()) {
  const out = new Map();
  for (const s of store.get().services) {
    if (s.kind !== 'regular' || s.date < from || s.date > to) continue;
    const rows = store.attendanceOf(s.id); if (!rows.size) continue;
    let m = out.get(s.dept_id); if (!m) out.set(s.dept_id, (m = new Map()));
    let x = m.get(s.date); if (!x) m.set(s.date, (x = { date: s.date, serviceId: s.id, present: new Set(), recorded: new Set() }));
    for (const [pid, a] of rows) { x.recorded.add(pid); if (a.present) x.present.add(pid); }
  }
  return new Map([...out].map(([d, m]) => [d, [...m.values()].sort(byDate)]));
}

export function openTasks(store, t = store.today()) {
  const S = store.get(); const events = new Map(S.events.map(e => [e.id, e]));
  return S.tasks.filter(k => k.status !== 'done').map(k => ({ ...k, event: events.get(k.event_id) })).filter(k => k.event && k.event.status !== 'cancelled')
    .map(k => ({ ...k, dept_id: k.event.dept_id, overdue: !!k.due && k.due < t }));
}
export const ongoingEvents = (store, t = store.today()) => store.get().events.filter(e => e.status === 'planned' && e.end_date >= t).sort((a, b) => a.start_date.localeCompare(b.start_date));
export const missingPrep = s => [!s.scripture && '성경 본문', !s.sermon_title && '설교 제목', !String(s.order_text || '').trim() && !(s.order_items || []).length && '순서'].filter(Boolean);

export const WORK_CATS = [['overdue', '기한 지난 업무'], ['today', '오늘 마감'], ['service', '예배 준비 미완료'], ['event', '다가오는 행사'], ['away', '장기 부재'], ['newcomer', '새가족 후속'], ['care', '돌봄 연락']];
// 확인이 필요한 일 목록. level 1 지남 · 2 오늘 · 3 곧 · 4 살펴보기
export function workItems(store, t = store.today()) {
  const out = []; const S = store.get(); const week = addDays(t, 7);
  for (const k of openTasks(store, t)) if (k.due && k.due <= t) out.push({ cat: k.due < t ? 'overdue' : 'today', level: k.due < t ? 1 : 2, date: k.due, deptId: k.dept_id, title: k.title, detail: k.event.title + (k.assignee ? ' · ' + k.assignee : ''), href: `#event/${k.event_id}` });
  for (const s of S.services) { if (s.date < t || s.date > week) continue; const miss = missingPrep(s); if (miss.length) out.push({ cat: 'service', level: s.date === t ? 2 : 3, date: s.date, deptId: s.dept_id, title: s.title, detail: `비어 있음: ${miss.join('·')}`, href: `#service/${s.id}` }); }
  const open = new Map(); for (const k of openTasks(store, t)) open.set(k.event_id, (open.get(k.event_id) || 0) + 1);
  for (const e of ongoingEvents(store, t)) { const n = daysBetween(t, e.start_date); if (n > 30) continue; out.push({ cat: 'event', level: n <= 7 ? 3 : 4, date: e.start_date, deptId: e.dept_id, title: e.title, detail: `${n < 0 ? '진행 중' : n === 0 ? '오늘 시작' : 'D-' + n}${open.get(e.id) ? ` · 남은 업무 ${open.get(e.id)}건` : ''}`, href: `#event/${e.id}` }); }
  const due = new Set(store.awayList(null, t).filter(a => a.due).map(a => a.person.id));
  for (const a of store.awayList(null, t)) { const p = a.person; out.push({ cat: 'away', level: due.has(p.id) ? 3 : 4, date: '', deptId: p.dept_id, title: p.name, detail: `${(p.away && p.away.reason) || '장기 부재'}${due.has(p.id) ? ' · 연락할 때' : ''}`, person: p.id, go: 'away' }); }
  for (const n of store.newcomers(null, t)) if (n.next) out.push({ cat: 'newcomer', level: n.days >= 14 ? 3 : 4, date: n.person.newcomer.reg, deptId: n.person.dept_id, title: n.person.name, detail: `${n.days}일째 · 다음: ${n.next[1]}`, person: n.person.id, go: 'newcomer' });
  for (const c of careContacts(store, null, t)) if (c.key[0] === 'v') out.push({ cat: 'care', level: c.over ? 1 : c.order === 0 ? 2 : 3, date: addDays(t, c.order), deptId: c.deptId, title: c.name, detail: c.reason, person: c.personId, go: 'visit' });
  return sortWork(out, 'level');
}
export function sortWork(list, by, deptOrder = []) {
  const level = (a, b) => a.level - b.level || String(a.date || '9999').localeCompare(String(b.date || '9999')) || a.title.localeCompare(b.title, 'ko');
  const f = by === 'date' ? (a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || level(a, b)
    : by === 'dept' ? (a, b) => deptOrder.indexOf(a.deptId) - deptOrder.indexOf(b.deptId) || level(a, b) : level;
  return [...list].sort(f);
}

// 부서별 현황 한 줄씩. 부서 목록에서 만들므로 부서를 더하거나 지우면 그대로 반영된다.
export function deptRows(store, t = store.today()) {
  const S = store.get(); const ses = sessions(store, '0000-01-01', t); const tasks = openTasks(store, t); const events = ongoingEvents(store, t); const work = workItems(store, t);
  const upcoming = S.services.filter(s => s.date >= t).sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)));
  return store.depts().map(dept => {
    const mine = S.people.filter(p => p.dept_id === dept.id); const list = ses.get(dept.id) || []; const last = list[list.length - 1] || null; const prev = list[list.length - 2] || null;
    const w = work.filter(x => x.deptId === dept.id && x.level <= 3);
    const next = upcoming.find(s => s.dept_id === dept.id && !(s.date === t && store.attendanceOf(s.id).size)) || null;
    return {
      dept, people: mine.filter(p => p.status === 'active').length,
      last: last && { date: last.date, serviceId: last.serviceId, present: last.present.size, recorded: last.recorded.size, rate: pct(last.present.size, last.recorded.size) },
      delta: last && prev ? last.present.size - prev.present.size : null,
      next, events: events.filter(e => e.dept_id === dept.id).length, tasks: tasks.filter(k => k.dept_id === dept.id).length,
      check: w.length, checkNote: w[0] ? `${WORK_CATS.find(c => c[0] === w[0].cat)[1]} · ${w[0].title}` : '',
    };
  });
}

export function summary(store, t = store.today(), rows = deptRows(store, t)) {
  const S = store.get(); const recorded = rows.filter(r => r.last); const present = sum(recorded, r => r.last.present); const base = sum(recorded, r => r.last.recorded);
  const work = workItems(store, t);
  return {
    depts: rows.length, ...headcount(S.people),
    attendance: recorded.length ? { present, recorded: base, rate: pct(present, base), depts: recorded.length } : null,
    events: ongoingEvents(store, t).length, tasks: openTasks(store, t).length, check: work.filter(x => x.level <= 3).length,
  };
}

// ----- 통합 일정 -----
export const CAL_TYPES = [['service', '예배'], ['event', '행사'], ['schedule', '회의·일정'], ['task', '업무 마감']];
export function calendarItems(store, from, to, { depts = null, types = null, t = store.today() } = {}) {
  const items = store.calendar(null, from, to, { services: true, lessons: false });
  for (const k of openTasks(store, t)) if (k.due && k.due >= from && k.due <= to) items.push({ type: 'task', id: k.id, eventId: k.event_id, date: k.due, end: k.due, title: k.title, dept_id: k.dept_id });
  return items.filter(i => (!depts || !depts.size || depts.has(i.dept_id)) && (!types || !types.size || types.has(i.type)))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '99').localeCompare(String(b.time || '99')));
}
export const itemKey = i => `${i.type}:${i.id}`;
// 하루에서 겹치는 것: 같은 시각의 예배·일정, 또는 같은 날의 행사 둘 이상
export function conflicts(dayItems) {
  const out = new Set(); const times = new Map();
  for (const i of dayItems) if (i.time) { if (!times.has(i.time)) times.set(i.time, []); times.get(i.time).push(i); }
  for (const l of times.values()) if (l.length > 1) l.forEach(i => out.add(itemKey(i)));
  const ev = dayItems.filter(i => i.type === 'event'); if (ev.length > 1) ev.forEach(i => out.add(itemKey(i)));
  return out;
}

// ----- 출석 통계 -----
export function periodRange(kind, t, from = '', to = '') {
  if (kind === 'week') return [mondayOf(t), addDays(mondayOf(t), 6)];
  if (kind === 'year') return [`${t.slice(0, 4)}-01-01`, `${t.slice(0, 4)}-12-31`];
  if (kind === 'custom' && from && to) return from <= to ? [from, to] : [to, from];
  const [y, m] = t.split('-').map(Number); return [`${t.slice(0, 7)}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
}
// 추이의 한 칸: 16주 이하면 주(월~일), 더 길면 달. 주 값 = 그 주에 한 번이라도 출석한 사람 수, 달 값 = 그 달 주 값의 평균.
export function attendanceStats(store, from, to) {
  const S = store.get(); const t = store.today(); const end = to < t ? to : t; const ses = sessions(store, from, end);
  const ids = identities(S.people); const unit = daysBetween(from, to) > 16 * 7 ? 'month' : 'week';
  const bucket = d => (unit === 'month' ? d.slice(0, 7) : mondayOf(d));
  const weeks = new Map(); // bucket → 주 → 부서 → 출석한 사람
  for (const [deptId, list] of ses) for (const x of list) {
    const b = bucket(x.date); const w = mondayOf(x.date);
    if (!weeks.has(b)) weeks.set(b, new Map()); if (!weeks.get(b).has(w)) weeks.get(b).set(w, new Map());
    const m = weeks.get(b).get(w); if (!m.has(deptId)) m.set(deptId, new Set()); x.present.forEach(p => m.get(deptId).add(p));
  }
  const avg = a => (a.length ? Math.round((sum(a, v => v) / a.length) * 10) / 10 : null);
  const trend = [...weeks.keys()].sort().map(key => {
    const ws = [...weeks.get(key).values()]; const by = new Map();
    for (const d of store.depts()) by.set(d.id, avg(ws.filter(m => m.has(d.id)).map(m => m.get(d.id).size)));
    const total = avg(ws.map(m => { const all = new Set(); for (const set of m.values()) set.forEach(p => all.add(ids.get(p) ?? p)); return all.size; }));
    return { key, date: unit === 'month' ? `${key}-01` : key, total, by };
  });
  const newOf = id => S.people.filter(p => p.dept_id === id && p.newcomer);
  const rows = store.depts().map(dept => {
    const list = ses.get(dept.id) || []; const present = sum(list, x => x.present.size); const recorded = sum(list, x => x.recorded.size);
    return {
      dept, count: list.length, avg: list.length ? Math.round((present / list.length) * 10) / 10 : null, rate: pct(present, recorded),
      people: S.people.filter(p => p.dept_id === dept.id && p.status === 'active').length,
      newRegistered: newOf(dept.id).filter(p => p.newcomer.reg >= from && p.newcomer.reg <= to).length, newOpen: newOf(dept.id).filter(p => !p.newcomer.done && p.status === 'active').length,
    };
  });
  const present = sum([...ses.values()].flat(), x => x.present.size); const recorded = sum([...ses.values()].flat(), x => x.recorded.size);
  return { from, to, end, unit, rows, trend, total: { avg: avg(trend.map(x => x.total)), rate: pct(present, recorded), newRegistered: sum(rows, r => r.newRegistered), newOpen: sum(rows, r => r.newOpen) } };
}

// ----- 통합 회계 -----
// 예산은 연 단위. 지출(기간)은 m1~m2월, 잔여·집행률은 그해 1월부터 m2월까지의 누적 지출로 계산한다.
export function moneyStats(store, year, m1 = 1, m2 = 12) {
  const S = store.get(); const acc = new Map(store.depts().map(d => [d.id, { dept: d, budget: null, income: 0, spent: 0, used: 0 }]));
  for (const b of S.budgets) if (b.year === year) { const a = acc.get(b.dept_id); if (a) a.budget = (a.budget || 0) + b.amount; }
  for (const x of store.transactions({ year })) {
    const a = acc.get(x.dept_id); if (!a) continue; const m = Number(x.date.slice(5, 7));
    if (x.kind === 'expense') { if (m <= m2) a.used += x.amount; if (m >= m1 && m <= m2) a.spent += x.amount; } else if (m >= m1 && m <= m2) a.income += x.amount;
  }
  const finish = a => ({ ...a, remain: a.budget === null ? null : a.budget - a.used, rate: a.budget ? pct(a.used, a.budget) : null });
  const rows = [...acc.values()].map(finish); const set = rows.filter(r => r.budget !== null);
  const total = finish({ budget: set.length ? sum(set, r => r.budget) : null, income: sum(rows, r => r.income), spent: sum(rows, r => r.spent), used: sum(rows, r => r.used) });
  // 전체 집행률은 예산을 세운 부서의 지출만으로 계산한다
  if (set.length) { const used = sum(set, r => r.used); total.remain = total.budget - used; total.rate = pct(used, total.budget); }
  return { year, m1, m2, rows, total, noBudget: rows.length - set.length };
}

// ----- 주간 사역 보고 -----
export function weekReport(store, day, t = store.today()) {
  const from = mondayOf(day); const to = addDays(from, 6); const S = store.get(); const work = workItems(store, t); const events = new Map(S.events.map(e => [e.id, e]));
  const next = store.calendar(null, addDays(to, 1), addDays(to, 7), { services: true, lessons: false });
  const block = (id, name) => {
    const services = S.services.filter(s => s.dept_id === id && s.date >= from && s.date <= to).sort(byDate).map(s => { const c = store.attendanceCount(s.id); return { id: s.id, date: s.date, title: s.title, present: c.recorded ? c.present : null, recorded: c.recorded }; });
    const spend = store.transactions({ deptId: id || -1 }).filter(x => x.kind === 'expense' && x.date >= from && x.date <= to);
    return {
      id, name, services,
      events: S.events.filter(e => e.dept_id === id && e.status !== 'cancelled' && e.start_date <= (to < t ? to : t) && e.end_date >= from).map(e => e.title),
      spent: sum(spend, x => x.amount), spentCount: spend.length,
      done: S.tasks.filter(k => k.status === 'done' && k.done_at >= from && k.done_at <= to && (events.get(k.event_id) || {}).dept_id === id).map(k => k.title),
      next: next.filter(i => i.dept_id === id).map(i => ({ date: i.date, title: i.title })),
      check: [...services.filter(s => !s.recorded && s.date < t).map(s => `${s.title} 출석 기록 없음`), ...work.filter(w => w.deptId === id && w.level <= 2).map(w => `${w.title} (${w.detail})`)],
    };
  };
  const blocks = store.depts().map(d => block(d.id, d.name));
  const common = block(0, '교회 공통'); if (common.next.length) blocks.push(common);
  return { from, to, blocks, spent: sum(blocks, b => b.spent) };
}

const short = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
// 보고서의 항목 줄(화면·복사·CSV가 같은 내용을 쓴다)
export function reportLines(b) {
  return [
    ['예배·출석', b.services.map(s => `${short(s.date)} ${s.title} ${s.present === null ? '기록 없음' : `${s.present}/${s.recorded}명`}`)],
    ['진행한 행사', b.events],
    ['지출', b.spentCount ? [`${b.spent.toLocaleString('ko-KR')}원 (${b.spentCount}건)`] : []],
    ['완료한 업무', b.done],
    ['다음 주 일정', b.next.map(n => `${short(n.date)} ${n.title}`)],
    ['확인할 일', b.check],
  ];
}
export function reportText(r) {
  return [`주간 사역 보고 (${short(r.from)}~${short(r.to)})`, ...r.blocks.flatMap(b => ['', `■ ${b.name}`, ...reportLines(b).map(([k, v]) => `- ${k}: ${v.length ? v.join(', ') : '없음'}`)]), '', `전체 지출: ${r.spent.toLocaleString('ko-KR')}원`].join('\n');
}
export const reportRows = r => [['부서', '구분', '내용'], ...r.blocks.flatMap(b => reportLines(b).flatMap(([k, v]) => (v.length ? v : ['없음']).map(x => [b.name, k, x])))];
