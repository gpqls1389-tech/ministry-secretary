// 홈 대시보드와 출석 진입에서 쓰는 계산(화면 없음, MB12.37). 여러 화면이 같은 규칙을 쓰도록 한곳에 둔다.
const DAY = 864e5;
export const addDays = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY);

const byTime = (a, b) => String(a.time || '99:99').localeCompare(String(b.time || '99:99')) || a.id - b.id;
export const servicesOn = (services, date) => services.filter(s => s.date === date && !s.cancelled).sort(byTime);

// 모든 ‘출석 체크’ 진입 경로의 공통 규칙: 그날 예배가 하나면 바로 출석부, 여럿이면 고르기, 없으면 날짜 선택·예배 등록
export function attendanceTarget(services, date) {
  const list = servicesOn(services, date);
  if (list.length === 1) return { type: 'one', service: list[0], list };
  return { type: list.length ? 'many' : 'none', list };
}

// 예배 한 회차의 출석 현황. people: 그 부서의 현재 명단, rows: 출석 기록 전체(또는 그 예배 것)
export function attendanceSummary(service, people, rows, t = '') {
  const mine = new Map(); for (const a of rows) if (a.service_id === service.id) mine.set(a.person_id, !!a.present);
  // 재적: 그 예배에 남긴 명단(roster)이 있으면 그것, 오늘·앞날이거나 예전 기록이면 지금 명단을 함께 본다
  const roster = new Set(service.roster || []); const live = !service.roster || (t && service.date >= t);
  const members = people.filter(p => roster.has(p.id) || (live && p.dept_id === service.dept_id && p.status === 'active'));
  const present = [...mine.values()].filter(Boolean).length; const markedAbsent = mine.size - present;
  const unrecorded = members.filter(p => !mine.has(p.id));
  const absent = members.filter(p => mine.get(p.id) === false);
  const newcomers = members.filter(p => p.newcomer && !p.newcomer.done);
  return { total: members.length, present, absent: markedAbsent, recorded: mine.size, unrecorded, absentees: absent, newTotal: newcomers.length, newPresent: newcomers.filter(p => mine.get(p.id) === true).length };
}

// 브리핑 카드를 ‘지금 급한 것’과 ‘확인이 필요한 사역’으로 나눈다. 돌봄·연락은 사람별 목록(careContacts)에서 따로 보여 준다.
export function splitBriefing(cards) {
  const work = cards.filter(c => c.kind !== 'care');
  return { urgent: work.filter(c => c.pri <= 2), check: work.filter(c => c.pri > 2) };
}

// 돌봄·연락이 필요한 사람(사람마다 한 줄): 예정한 연락, 장기 부재 연락, 새가족 다음 단계
export function careContacts(store, deptId, t) {
  const out = []; const S = store.get(); const people = new Map(S.people.map(p => [p.id, p]));
  const inDept = p => p && (!deptId || p.dept_id === deptId);
  const lastVisit = new Map(); for (const v of (S.visits || [])) if (!lastVisit.has(v.person_id) || v.date > lastVisit.get(v.person_id)) lastVisit.set(v.person_id, v.date);
  const next = new Map(); // 사람마다 가장 이른 연락 예정일(그 뒤에 남긴 기록이 있으면 끝난 것으로 본다)
  for (const v of (S.visits || [])) if (v.follow_up && v.follow_up <= addDays(t, 7) && v.follow_up >= addDays(t, -30)) {
    const p = people.get(v.person_id); if (!inDept(p) || p.status === 'graduated') continue;
    if (lastVisit.get(v.person_id) >= v.follow_up) continue;
    if (!next.has(p.id) || v.follow_up < next.get(p.id)) next.set(p.id, v.follow_up);
  }
  for (const [id, date] of next) { const p = people.get(id); const n = daysBetween(t, date); out.push({ key: 'v' + id, personId: id, name: p.name, deptId: p.dept_id, over: n < 0, reason: n < 0 ? `연락 예정일 ${-n}일 지남` : n === 0 ? '오늘 연락 예정' : `${n}일 뒤 연락 예정`, go: 'visit', order: n }); }
  for (const a of store.awayList(deptId, t)) if (a.due && !next.has(a.person.id)) out.push({ key: 'a' + a.person.id, personId: a.person.id, name: a.person.name, deptId: a.person.dept_id, over: true, reason: `장기 부재(${a.person.away.reason}) 연락할 때`, go: 'away', order: -0.5 });
  for (const n of store.newcomers(deptId, t)) if (n.next && n.days >= 7) out.push({ key: 'n' + n.person.id, personId: n.person.id, name: n.person.name, deptId: n.person.dept_id, over: false, reason: `새가족 ${n.days}일째 · 다음 단계: ${n.next[1]}`, go: 'newcomer', order: 8 });
  return out.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ko'));
}

export function dueLabel(due, t) {
  if (!due) return ['', '기한 없음']; const n = daysBetween(t, due);
  return n < 0 ? ['bad', `${-n}일 지남`] : n === 0 ? ['bad', '오늘'] : n <= 3 ? ['warn', `D-${n}`] : ['', `D-${n}`];
}

// 같은 날짜에 이름이 비슷하거나 시간이 같은 예배(중복 등록 안내용)
export function similarServices(services, { date, title = '', time = '' }, selfId) {
  const norm = v => String(v || '').replace(/\s+/g, '').replace(/예배$/, '');
  const mine = norm(title);
  return services.filter(s => s.id !== selfId && s.date === date && ((time && s.time === time) || (mine.length >= 2 && (norm(s.title).includes(mine) || (norm(s.title).length >= 2 && mine.includes(norm(s.title)))))));
}

// ----- 예배 상태(MB12.93) -----
export const missingPrep = s => [!s.scripture && '성경 본문', !s.sermon_title && '설교 제목', !String(s.order_text || '').trim() && !(s.order_items || []).length && '순서'].filter(Boolean);
// 한국 시각. t가 실제 오늘이 아니면(지난 날 기준 계산) 그날은 모두 시작한 것으로 본다
export const kstClock = t => { const d = new Date(Date.now() + 9 * 36e5).toISOString(); return d.slice(0, 10) === t ? d.slice(11, 16) : '23:59'; };
export const hasStarted = (s, t, now = kstClock(t)) => s.date < t || (s.date === t && (!s.time || s.time <= now));
// [색, 글자]. a: attendanceSummary 결과
export function serviceStatus(s, a, t, now) {
  if (s.cancelled) return ['', '예배 취소'];
  if (!a.recorded && !hasStarted(s, t, now)) { const n = missingPrep(s).length; return !n ? ['ok', '준비 완료'] : n === 3 && daysBetween(t, s.date) > 7 ? ['plan', '진행 예정'] : ['warn', '준비 중']; }
  if (!a.recorded) return ['warn', '출석 기록 필요'];
  return a.unrecorded.length ? ['warn', '출석 기록 중'] : ['ok', '기록 완료'];
}
