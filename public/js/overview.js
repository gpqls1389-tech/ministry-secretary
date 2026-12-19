// 전체 사역 현황의 집계(화면 없음, MB12.38~). 대시보드·통합 업무·통합 일정·출석 통계·통합 회계·주간 보고가 같은 계산을 쓴다.
// 계산 기준
//  · 재적: 예배를 기록할 때 남긴 명단(스냅샷). 스냅샷이 없는 예전 기록은 지금 명단으로 추정(estimated).
//  · 출석률 = 출석 ÷ 기록한 인원(출석+결석). 기록 완료율 = 기록한 인원 ÷ 재적. 기록이 없으면 null(0명 출석과 구분).
//  · 인원: 명단의 ‘재적(활동)’ 상태. 사용자가 같은 사람으로 연결한 기록(member_id)만 한 사람으로 센다.
//  · 업무: 취소하지 않은 행사의 끝나지 않은 준비 업무.
import { addDays, daysBetween, careContacts, missingPrep, hasStarted } from './dashboard.js';
import { afterLine, sermonDate } from './sermon.js';
import { retroLine } from './store.js';

// 같은 데이터(저장 번호)에서는 한 번만 계산한다. 저장하거나 데이터가 바뀌면 다시 계산한다.
const caches = new WeakMap();
function memo(store, key, make) {
  const S = store.get(); const rev = store.rev(); let c = caches.get(store);
  if (!c || c.S !== S || c.rev !== rev) caches.set(store, (c = { S, rev, map: new Map() }));
  if (!c.map.has(key)) c.map.set(key, make());
  return c.map.get(key);
}
const mondayOf = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
export const weekStart = mondayOf;

// 사람 번호 → 교인 번호(연결하지 않은 기록은 자기 번호)
export const identities = people => new Map(people.map(p => [p.id, p.member_id || p.id]));

export function headcount(people) {
  const active = people.filter(p => p.status === 'active'); const unique = new Set(identities(active).values()).size;
  return { registered: active.length, unique, duplicates: active.length - unique, away: people.filter(p => p.status === 'away').length };
}

// 같은 사람일 수 있는 기록(이름이 같고 생년·생일·연락처 중 하나가 같음). 자동으로 합치지 않고 사용자가 확인한다.
export function suspects(store) {
  const S = store.get(); const no = new Set(S.notSame || []); const keys = new Map();
  for (const p of S.people) {
    if (p.status !== 'active' && p.status !== 'away') continue;
    const name = String(p.name || '').replace(/\s+/g, ''); const i = p.info || {}; const phone = String(i.phone || '').replace(/\D/g, '');
    for (const [k, why] of [[p.birth_year && `y${p.birth_year}`, '출생연도'], [i.birth && `b${i.birth}`, '생일'], [phone.length >= 9 && `p${phone}`, '연락처']]) {
      if (!k) continue; const key = `${name}|${k}`; if (!keys.has(key)) keys.set(key, { why, list: [] }); keys.get(key).list.push(p);
    }
  }
  const out = new Map();
  for (const { why, list } of keys.values()) {
    const open = list.filter(a => list.some(b => a !== b && !(a.member_id && a.member_id === b.member_id) && !no.has(a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`)));
    if (open.length < 2) continue; const key = open.map(p => p.id).sort((a, b) => a - b).join('-');
    if (!out.has(key)) out.set(key, { people: open, why: [] }); out.get(key).why.push(why);
  }
  return [...out.values()];
}
export function linkedGroups(people) {
  const m = new Map(); for (const p of people) if (p.member_id) { if (!m.has(p.member_id)) m.set(p.member_id, []); m.get(p.member_id).push(p); }
  return [...m].filter(([, l]) => l.length > 1).map(([no, list]) => ({ no, list }));
}

const regulars = store => memo(store, 'regular', () => {
  const members = store.activeMembers();
  return store.get().services.filter(s => s.kind === 'regular' && !s.cancelled).sort(byDate).map(s => ({ s, ...store.serviceStat(s.id, members) }));
});

// 부서별 출석 회차(날짜 오름차순). 같은 날 예배가 여럿이면 사람을 한 번만 센다. all: 기록이 없는 지난 회차도 포함(완료율 계산용)
export function sessions(store, from = '0000-01-01', to = store.today(), { all = false } = {}) {
  const out = new Map();
  for (const x of regulars(store)) {
    const s = x.s; if (s.date < from || s.date > to || (!all && !x.recorded.size)) continue;
    let m = out.get(s.dept_id); if (!m) out.set(s.dept_id, (m = new Map()));
    let d = m.get(s.date); if (!d) m.set(s.date, (d = { date: s.date, serviceId: s.id, enrolled: new Set(), present: new Set(), recorded: new Set(), estimated: false }));
    for (const k of ['enrolled', 'present', 'recorded']) x[k].forEach(v => d[k].add(v)); d.estimated = d.estimated || x.estimated;
  }
  return new Map([...out].map(([d, m]) => [d, [...m.values()].sort(byDate)]));
}

// 한 주(월~일)의 부서별 정기예배 출석. 다른 주의 기록은 섞지 않는다.
// state: none 예배 없음 · upcoming 아직 예배 전 · unrecorded 기록 없음 · partial 일부 미기록 · done 기록 완료
export function weekAttendance(store, day, t = store.today()) {
  const from = mondayOf(day); const to = addDays(from, 6);
  return memo(store, `week:${from}:${t}`, () => {
    const list = regulars(store).filter(x => x.s.date >= from && x.s.date <= to);
    return new Map(store.depts().map(d => {
      const mine = list.filter(x => x.s.dept_id === d.id); const held = mine.filter(x => x.recorded.size || hasStarted(x.s, t)); // 시작 전 예배는 누락으로 보지 않는다
      const u = k => new Set(held.flatMap(x => [...x[k]])); const enrolled = u('enrolled'), recorded = u('recorded'), present = u('present');
      // 완료 여부·완료율은 예배마다 센다(MB12.92). 사람을 합쳐 세면 한 예배가 덜 끝나도 100%로 보인다
      const per = held.map(x => ({ id: x.s.id, title: x.s.title, date: x.s.date, time: x.s.time, enrolled: x.enrolled.size, recorded: [...x.enrolled].filter(v => x.recorded.has(v)).length }));
      const open = per.filter(p => p.recorded < p.enrolled); const slots = per.reduce((n, p) => n + p.enrolled, 0); const filled = per.reduce((n, p) => n + p.recorded, 0);
      const missing = new Set(held.flatMap(x => [...x.enrolled].filter(v => !x.recorded.has(v))));
      const state = !mine.length ? 'none' : !held.length ? 'upcoming' : !recorded.size ? 'unrecorded' : open.length ? 'partial' : 'done';
      return [d.id, { from, to, state, services: mine.length, enrolled: enrolled.size, recorded: recorded.size, present: present.size, absent: recorded.size - present.size, unrecorded: missing.size,
        rate: pct(present.size, recorded.size), ofEnrolled: recorded.size ? pct(present.size, enrolled.size) : null, completion: held.length && slots ? Math.min(open.length ? 99 : 100, pct(filled, slots)) : null, slots, filled, per, estimated: held.some(x => x.estimated), presentIds: present, openSvc: open[0]?.id || null }];
    }));
  });
}
// 대시보드가 보여 줄 주: 이번 주에 기록이 하나라도 있으면 이번 주, 아니면 지난주
export function dashWeek(store, pick = 'auto', t = store.today()) {
  const now = mondayOf(t); const last = addDays(now, -7);
  const kind = pick === 'this' || pick === 'last' ? pick : [...weekAttendance(store, now, t).values()].some(w => w.recorded) ? 'this' : 'last';
  const from = kind === 'this' ? now : last; return { kind, label: kind === 'this' ? '이번 주' : '지난주', from, to: addDays(from, 6), auto: pick === 'auto' };
}

export function openTasks(store, t = store.today()) {
  return memo(store, `tasks:${t}`, () => { const S = store.get(); const events = new Map(S.events.map(e => [e.id, e]));
  return S.tasks.filter(k => k.status !== 'done').map(k => ({ ...k, event: events.get(k.event_id) })).filter(k => k.event && k.event.status !== 'cancelled')
    .map(k => ({ ...k, dept_id: k.event.dept_id, overdue: !!k.due && k.due < t })); });
}
export const ongoingEvents = (store, t = store.today()) => store.get().events.filter(e => e.status === 'planned' && e.end_date >= t).sort((a, b) => a.start_date.localeCompare(b.start_date));
export { missingPrep };

export const WORK_CATS = [['overdue', '기한 지난 업무'], ['today', '오늘 마감'], ['service', '예배 준비 미완료'], ['event', '다가오는 행사'], ['away', '장기 부재'], ['newcomer', '새가족 후속'], ['care', '돌봄 연락'], ['attend', '출석 기록'], ['consent', '동의 확인'], ['schedule', '일정 미등록'], ['report', '사역 보고']];
// 확인이 필요한 일 목록. level 1 지남 · 2 오늘 · 3 곧 · 4 살펴보기
export function workItems(store, t = store.today()) {
  return memo(store, `work:${t}`, () => collectWork(store, t));
}
function collectWork(store, t) {
  const out = []; const S = store.get(); const week = addDays(t, 7);
  for (const k of openTasks(store, t)) if (k.due && k.due <= t) out.push({ cat: k.due < t ? 'overdue' : 'today', level: k.due < t ? 1 : 2, date: k.due, deptId: k.dept_id, title: k.title, detail: k.event.title + (k.assignee ? ' · ' + k.assignee : ''), href: `#event/${k.event_id}` });
  for (const s of S.services) { if (s.cancelled || s.date < t || s.date > week) continue; const miss = missingPrep(s); if (miss.length) out.push({ cat: 'service', level: s.date === t ? 2 : 3, date: s.date, deptId: s.dept_id, title: s.title, detail: `비어 있음: ${miss.join('·')}`, href: `#service/${s.id}` }); }
  const open = new Map(); for (const k of openTasks(store, t)) open.set(k.event_id, (open.get(k.event_id) || 0) + 1);
  for (const e of ongoingEvents(store, t)) { const n = daysBetween(t, e.start_date); if (n > 30) continue; out.push({ cat: 'event', level: n <= 7 ? 3 : 4, date: e.start_date, deptId: e.dept_id, title: e.title, detail: `${n < 0 ? '진행 중' : n === 0 ? '오늘 시작' : 'D-' + n}${open.get(e.id) ? ` · 남은 업무 ${open.get(e.id)}건` : ''}`, href: `#event/${e.id}` }); }
  const due = new Set(store.awayList(null, t).filter(a => a.due).map(a => a.person.id));
  for (const a of store.awayList(null, t)) { const p = a.person; out.push({ cat: 'away', level: due.has(p.id) ? 3 : 4, date: '', deptId: p.dept_id, title: p.name, detail: `${(p.away && p.away.reason) || '장기 부재'}${due.has(p.id) ? ' · 연락할 때' : ''}`, person: p.id, go: 'away' }); }
  for (const n of store.newcomers(null, t)) if (n.next) out.push({ cat: 'newcomer', level: n.days >= 14 ? 3 : 4, date: n.person.newcomer.reg, deptId: n.person.dept_id, title: n.person.name, detail: `${n.days}일째 · 다음: ${n.next[1]}`, person: n.person.id, go: 'newcomer' });
  for (const c of careContacts(store, null, t)) if (c.key[0] === 'v') out.push({ cat: 'care', level: c.over ? 1 : c.order === 0 ? 2 : 3, date: addDays(t, c.order), deptId: c.deptId, title: c.name, detail: c.reason, person: c.personId, go: 'visit' });
  // 빠지기 쉬운 일(MB12.93): 지난주·이번 주 출석 누락, 동의 기록, 정기예배 미등록, 지난주 사역 보고. 처리하면 저절로 사라진다
  const thisMon = mondayOf(t); const lastMon = addDays(thisMon, -7);
  for (const x of regulars(store)) { const s = x.s; if (s.date < lastMon || s.date > t || !x.enrolled.size || !hasStarted(s, t)) continue;
    const left = [...x.enrolled].filter(v => !x.recorded.has(v)).length; if (!left) continue;
    out.push({ cat: 'attend', level: s.date < thisMon ? 1 : 2, date: s.date, deptId: s.dept_id, title: s.title, detail: `${short(s.date)} 출석 ${x.recorded.size ? `미기록 ${left}명` : '기록 없음'}`, href: `#att/${s.id}` }); }
  const sunday = addDays(thisMon, 6); const lastReport = dept => { const r = store.report(lastMon, dept); return r ? r.status : ''; };
  for (const d of store.depts()) {
    const noConsent = S.people.filter(p => p.dept_id === d.id && p.status === 'active' && ['child', 'teen'].includes(p.kind) && p.info && !p.info.consent).length;
    if (noConsent) out.push({ cat: 'consent', level: 3, date: '', deptId: d.id, title: '개인정보 동의 확인', detail: `동의 기록이 없는 학생 ${noConsent}명`, href: '#people' });
    const mine = S.services.filter(s => s.dept_id === d.id && s.kind === 'regular');
    const weekly = mine.some(s => !s.cancelled && s.date >= addDays(sunday, -28) && s.date < sunday && new Date(s.date + 'T00:00:00Z').getUTCDay() === 0);
    if (weekly && !mine.some(s => s.date === sunday)) out.push({ cat: 'schedule', level: 3, date: sunday, deptId: d.id, title: '정기예배 미등록 가능성', detail: `${short(sunday)} 주일 예배가 아직 없어요`, href: '#services' });
    if (mine.some(s => !s.cancelled && s.date >= lastMon && s.date < thisMon) && lastReport(0) !== 'final' && lastReport(d.id) !== 'final')
      out.push({ cat: 'report', level: 3, date: lastMon, deptId: d.id, title: '지난주 사역 보고서', detail: lastReport(d.id) || lastReport(0) ? '작성 중 · 확정 전' : '작성 전', href: '#weekrep/last' });
  }
  return sortWork(out, 'level');
}
export function sortWork(list, by, deptOrder = []) {
  const level = (a, b) => a.level - b.level || String(a.date || '9999').localeCompare(String(b.date || '9999')) || a.title.localeCompare(b.title, 'ko');
  const f = by === 'date' ? (a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')) || level(a, b)
    : by === 'dept' ? (a, b) => deptOrder.indexOf(a.deptId) - deptOrder.indexOf(b.deptId) || level(a, b) : level;
  return [...list].sort(f);
}

// 부서별 현황 한 줄씩. 부서 목록에서 만들므로 부서를 더하거나 지우면 그대로 반영된다. 출석은 day가 속한 주 한 주만.
export function deptRows(store, t = store.today(), day = dashWeek(store, 'auto', t).from) {
  const S = store.get(); const week = weekAttendance(store, day, t); const before = weekAttendance(store, addDays(mondayOf(day), -7), t);
  const tasks = openTasks(store, t); const events = ongoingEvents(store, t); const work = workItems(store, t);
  const upcoming = S.services.filter(s => s.date >= t && !s.cancelled).sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)));
  return store.depts().map(dept => {
    const a = week.get(dept.id); const p = before.get(dept.id);
    const w = work.filter(x => x.deptId === dept.id && x.level <= 3);
    const next = upcoming.find(s => s.dept_id === dept.id && !(s.date === t && store.attendanceOf(s.id).size)) || null;
    return {
      dept, people: S.people.filter(x => x.dept_id === dept.id && x.status === 'active').length,
      att: a, delta: a.recorded && p.recorded ? a.present - p.present : null,
      next, events: events.filter(e => e.dept_id === dept.id).length, tasks: tasks.filter(k => k.dept_id === dept.id).length,
      check: w.length, checkNote: w[0] ? `${WORK_CATS.find(c => c[0] === w[0].cat)[1]} · ${w[0].title}` : '',
    };
  });
}

export function summary(store, t = store.today(), rows = deptRows(store, t)) {
  const S = store.get(); const rec = rows.filter(r => r.att.recorded); const present = sum(rec, r => r.att.present); const base = sum(rec, r => r.att.recorded);
  const held = rows.filter(r => r.att.completion !== null);
  return {
    depts: rows.length, ...headcount(S.people), suspects: suspects(store).length,
    attendance: rec.length ? { present, recorded: base, rate: pct(present, base), depts: rec.length } : null,
    completion: held.length ? Math.min(held.some(r => r.att.state !== 'done') ? 99 : 100, pct(sum(held, r => r.att.filled), sum(held, r => r.att.slots))) : null,
    pending: rows.filter(r => r.att.state === 'unrecorded' || r.att.state === 'partial').length,
    events: ongoingEvents(store, t).length, tasks: openTasks(store, t).length, check: workItems(store, t).filter(x => x.level <= 3).length,
  };
}

// ----- 통합 일정 -----
export const CAL_TYPES = [['service', '예배'], ['event', '행사'], ['schedule', '회의·일정'], ['task', '업무 마감'], ['birthday', '생일']];
export function calendarItems(store, from, to, { depts = null, types = null, t = store.today() } = {}) {
  const items = store.calendar(null, from, to, { services: true, lessons: false, birthdays: true });
  for (const k of openTasks(store, t)) if (k.due && k.due >= from && k.due <= to) items.push({ type: 'task', id: k.id, eventId: k.event_id, date: k.due, end: k.due, title: k.title, dept_id: k.dept_id });
  return items.filter(i => (!depts || !depts.size || depts.has(i.dept_id)) && (!types || !types.size || types.has(i.type)))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '99').localeCompare(String(b.time || '99')));
}
export const itemKey = i => `${i.type}:${i.id}`;
// 하루의 겹침. conflict: 동시에 진행하며 장소·담당자·준비 물품이 겹쳐 조정이 필요한 것(이유 포함). concurrent: 같은 때에 열리지만 겹치는 자원이 없는 것.
// 예배·일정은 시작 시각 차이가 60분 미만이면 동시 진행, 행사는 그날 종일로 본다.
const words = v => String(v || '').split(/[,·/]/).map(x => x.replace(/\s+/g, '').toLowerCase()).filter(Boolean);
const minutes = v => (/^\d\d?:\d\d/.test(v || '') ? Number(v.split(':')[0]) * 60 + Number(v.split(':')[1].slice(0, 2)) : null);
export function conflicts(dayItems, supplies = []) {
  const goods = new Map(); for (const x of supplies) { if (!goods.has(x.event_id)) goods.set(x.event_id, new Set()); goods.get(x.event_id).add(words(x.name).join('')); }
  const list = dayItems.filter(i => i.type !== 'task' && i.type !== 'birthday'); const conflict = new Map(); const concurrent = new Set(); const pairs = [];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const x = list[a], y = list[b]; const mx = minutes(x.time), my = minutes(y.time);
    const allDay = x.type === 'event' || y.type === 'event'; const together = allDay || (mx !== null && my !== null && Math.abs(mx - my) < 60);
    if (!together) continue; const why = [];
    const both = (u, v) => words(u).filter(w => words(v).includes(w));
    if (both(x.place, y.place).length) why.push(`장소 ${x.place}`);
    if (both(x.owner, y.owner).length) why.push(`담당 ${x.owner}`);
    if (x.type === 'event' && y.type === 'event') { const g = [...(goods.get(x.id) || [])].filter(n => (goods.get(y.id) || new Set()).has(n)); if (g.length) why.push(`물품 ${g.join(', ')}`); }
    if (why.length) { for (const i of [x, y]) { if (!conflict.has(itemKey(i))) conflict.set(itemKey(i), new Set()); why.forEach(w => conflict.get(itemKey(i)).add(w)); } pairs.push({ a: x, b: y, why }); }
    else if (!allDay || (x.type === 'event' && y.type === 'event')) { concurrent.add(itemKey(x)); concurrent.add(itemKey(y)); pairs.push({ a: x, b: y, why }); }
  }
  return { conflict, concurrent, pairs };
}

// ----- 출석 통계 -----
export function periodRange(kind, t, from = '', to = '') {
  if (kind === 'week') return [mondayOf(t), addDays(mondayOf(t), 6)];
  if (kind === 'year') return [`${t.slice(0, 4)}-01-01`, `${t.slice(0, 4)}-12-31`];
  if (kind === 'custom' && from && to) return from <= to ? [from, to] : [to, from];
  const [y, m] = t.split('-').map(Number); return [`${t.slice(0, 7)}-01`, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
}
// 추이의 한 칸: 16주 이하면 주(월~일), 더 길면 달. 주 값 = 그 주에 한 번이라도 출석한 사람 수, 달 값 = 그 달 주 값의 평균.
export function attendanceStats(store, from, to, { depts = null } = {}) {
  const S = store.get(); const t = store.today(); const end = to < t ? to : t; const mine = id => !depts || !depts.size || depts.has(id);
  const every = sessions(store, from, end, { all: true });
  const ses = new Map([...every].map(([d, l]) => [d, l.filter(x => x.recorded.size)]).filter(([d, l]) => l.length && mine(d)));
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
  const tally = list => { const done = list.filter(x => x.recorded.size); const present = sum(done, x => x.present.size), recorded = sum(done, x => x.recorded.size), enrolled = sum(list, x => x.enrolled.size);
    return { count: done.length, held: list.length, enrolled, present, absent: recorded - present, unrecorded: enrolled - recorded, avg: done.length ? Math.round((present / done.length) * 10) / 10 : null, rate: pct(present, recorded), completion: pct(recorded, enrolled), estimated: list.some(x => x.estimated) }; };
  const newOf = id => S.people.filter(p => p.dept_id === id && p.newcomer);
  const rows = store.depts().filter(d => mine(d.id)).map(dept => ({
    dept, ...tally(every.get(dept.id) || []), people: S.people.filter(p => p.dept_id === dept.id && p.status === 'active').length,
    newRegistered: newOf(dept.id).filter(p => p.newcomer.reg >= from && p.newcomer.reg <= to).length, newOpen: newOf(dept.id).filter(p => !p.newcomer.done && p.status === 'active').length,
  }));
  const all = tally(rows.flatMap(r => every.get(r.dept.id) || []));
  return { from, to, end, unit, rows, trend, head: headcount(S.people.filter(p => mine(p.dept_id))),
    total: { ...all, avg: avg(trend.map(x => x.total)), newRegistered: sum(rows, r => r.newRegistered), newOpen: sum(rows, r => r.newOpen) } };
}

// ----- 통합 회계 -----
// 예산은 연 단위. 지출(기간)은 m1~m2월, 누적 지출은 그해 1월~m2월.
// 잔액 = 예산 − 예산을 배정한 부서의 누적 지출, 집행률 = 그 지출 ÷ 예산. 예산 미배정 부서의 지출은 따로 보여 준다.
export function moneyStats(store, year, m1 = 1, m2 = 12, { depts = null } = {}) {
  const S = store.get(); const acc = new Map(store.depts().filter(d => !depts || !depts.size || depts.has(d.id)).map(d => [d.id, { dept: d, budget: null, income: 0, spent: 0, used: 0 }]));
  for (const b of S.budgets) if (b.year === year) { const a = acc.get(b.dept_id); if (a) a.budget = (a.budget || 0) + b.amount; }
  for (const x of store.transactions({ year })) {
    const a = acc.get(x.dept_id); if (!a) continue; const m = Number(x.date.slice(5, 7));
    if (x.kind === 'expense') { if (m <= m2) a.used += x.amount; if (m >= m1 && m <= m2) a.spent += x.amount; } else if (m >= m1 && m <= m2) a.income += x.amount;
  }
  const rows = [...acc.values()].map(a => ({ ...a, remain: a.budget === null ? null : a.budget - a.used, rate: a.budget ? pct(a.used, a.budget) : null }));
  const set = rows.filter(r => r.budget !== null); const unset = rows.filter(r => r.budget === null);
  const budget = set.length ? sum(set, r => r.budget) : null; const usedSet = sum(set, r => r.used);
  const total = { budget, income: sum(rows, r => r.income), spent: sum(rows, r => r.spent), used: sum(rows, r => r.used), usedSet, usedUnset: sum(unset, r => r.used), spentUnset: sum(unset, r => r.spent),
    remain: budget === null ? null : budget - usedSet, rate: budget ? pct(usedSet, budget) : null };
  return { year, m1, m2, rows, total, noBudget: unset.length };
}

// ----- 주간 사역 보고 -----
// 조회하는 주의 기록만 모은다. ‘확인할 일’은 그 주 끝(이번 주는 오늘)을 기준으로 하고, 지금의 돌봄·부재 목록을 지난 주에 섞지 않는다.
export function weekReport(store, day, t = store.today(), { depts = null } = {}) {
  const from = mondayOf(day); const to = addDays(from, 6); const asOf = to < t ? to : t; const started = from <= t; const S = store.get(); const events = new Map(S.events.map(e => [e.id, e]));
  const next = store.calendar(null, addDays(to, 1), addDays(to, 7), { services: true, lessons: false });
  const visits = S.visits || []; const members = store.activeMembers(); const mine = id => !depts || !depts.size || depts.has(id);
  const block = (id, name) => {
    const services = S.services.filter(s => s.dept_id === id && s.date >= from && s.date <= to).sort(byDate).map(s => { const x = store.serviceStat(s.id, members); const n = x.recorded.size;
      return { id: s.id, date: s.date, title: s.title, cancelled: !!s.cancelled, present: n ? x.present.size : null, absent: n - x.present.size, recorded: n, enrolled: x.enrolled.size, retro: s.retro || null }; });
    const spend = store.transactions({ deptId: id || -1 }).filter(x => x.kind === 'expense' && x.date >= from && x.date <= to);
    const held = started ? S.events.filter(e => e.dept_id === id && e.status !== 'cancelled' && e.start_date <= asOf && e.end_date >= from) : [];
    const check = [];
    if (started) {
      for (const s of services) { if (s.cancelled || s.date > asOf || (s.date === t && !s.recorded)) continue; if (!s.recorded) check.push(`${s.title} 출석 기록 없음`); else if (s.recorded < s.enrolled) check.push(`${s.title} 출석 미기록 ${s.enrolled - s.recorded}명`); }
      for (const k of S.tasks) { const e = events.get(k.event_id); if (!e || e.dept_id !== id || e.status === 'cancelled' || !k.due || k.due > asOf || (k.created_at && k.created_at > to)) continue;
        if (k.status === 'done' && !(k.done_at > asOf)) continue; check.push(`${k.title} (${e.title} · ${k.due < asOf ? '기한 지남' : '마감'} ${short(k.due)})`); }
      for (const v of visits) { if (!v.follow_up || v.follow_up < from || v.follow_up > asOf) continue; const p = S.people.find(x => x.id === v.person_id); if (!p || p.dept_id !== id) continue;
        if (!visits.some(w => w.person_id === v.person_id && w !== v && w.date >= v.follow_up && w.date <= asOf)) check.push(`${p.name} 돌봄 연락 (${short(v.follow_up)} 예정)`); }
    }
    return {
      id, name, services, events: held.map(e => e.title),
      spent: sum(spend, x => x.amount), spentCount: spend.length,
      done: S.tasks.filter(k => k.status === 'done' && k.done_at >= from && k.done_at <= to && (events.get(k.event_id) || {}).dept_id === id).map(k => k.title),
      retros: [...services.filter(s => s.retro).map(s => `${s.title} — ${retroLine(s.retro)}`), ...(S.sermons || []).filter(m => m.dept_id === id && m.after && sermonDate(m) >= from && sermonDate(m) <= to && afterLine(m)).map(m => `설교 ‘${m.title}’ — ${afterLine(m)}`), ...held.filter(e => e.retro && e.end_date <= to).map(e => `${e.title} — ${retroLine(e.retro)}`)],
      next: next.filter(i => i.dept_id === id).map(i => ({ date: i.date, title: i.title })), check,
    };
  };
  const blocks = store.depts().filter(d => mine(d.id)).map(d => block(d.id, d.name));
  const common = block(0, '교회 공통'); if (common.next.length && (!depts || !depts.size || depts.has(0))) blocks.push(common);
  return { from, to, asOf, blocks, spent: sum(blocks, b => b.spent) };
}

const short = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
// 보고서의 항목 줄(화면·복사·CSV가 같은 내용을 쓴다)
export function reportLines(b) {
  return [
    ['예배·출석', b.services.map(s => `${short(s.date)} ${s.title} ${s.cancelled ? '예배 취소' : s.present === null ? '기록 없음' : `출석 ${s.present}·결석 ${s.absent}·미기록 ${s.enrolled - s.recorded} (재적 ${s.enrolled})`}`)],
    ['진행한 행사', b.events],
    ['지출', b.spentCount ? [`${b.spent.toLocaleString('ko-KR')}원 (${b.spentCount}건)`] : []],
    ['완료한 업무', b.done],
    ['평가·회고', b.retros],
    ['다음 주 일정', b.next.map(n => `${short(n.date)} ${n.title}`)],
    ['확인할 일', b.check],
  ];
}
export function reportText(r) {
  return [`주간 사역 보고 (${short(r.from)}~${short(r.to)})`, ...r.blocks.flatMap(b => ['', `■ ${b.name}`, ...reportLines(b).map(([k, v]) => `- ${k}: ${v.length ? v.join(', ') : '없음'}`)]), '', `전체 지출: ${r.spent.toLocaleString('ko-KR')}원`].join('\n');
}
export const reportRows = r => [['부서', '구분', '내용'], ...r.blocks.flatMap(b => reportLines(b).flatMap(([k, v]) => (v.length ? v : ['없음']).map(x => [b.name, k, x])))];
export const REPORT_NOTES = [['eval', '사역 평가'], ['special', '특이사항'], ['plan', '다음 주 계획']];
export const fullReportText = (body, notes) => [body, ...REPORT_NOTES.filter(([k]) => String(notes[k] || '').trim()).map(([k, l]) => `\n■ ${l}\n${notes[k].trim()}`)].join('\n');
