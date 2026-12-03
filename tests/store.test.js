import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, ValidationError, KEY } from '../public/js/store.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const TODAY = '2026-11-10'; // 화요일
const mk = () => createStore(mem(), () => TODAY);

test('가상 데이터: 첫 실행에 이번 주 일정·준비 업무·예산이 보인다', () => {
  const s = mk(); const h = s.home(null, TODAY);
  assert.equal(h.from, '2026-11-09'); assert.equal(h.to, '2026-11-15');
  assert.ok(h.week.some(i => i.type === 'service'), '이번 주 예배'); assert.ok(h.week.some(i => i.type === 'event'), '이번 주 행사');
  assert.ok(h.tasks.length > 0 && h.tasks.some(t => t.overdue)); assert.equal(h.budget.length, 3, '아동부·중고등부·청년부');
  assert.ok(s.get().demo);
});

test('부서 필터', () => {
  const s = mk(); const kid = s.home(1, TODAY), yth = s.home(2, TODAY);
  assert.ok(kid.week.every(i => i.dept_id === 1)); assert.ok(yth.week.every(i => i.dept_id === 2)); assert.equal(kid.budget.length, 1);
});

test('회계: 행사 지출은 행사·부서 양쪽에 조회되고 부서 합계에 한 번만 포함, 예산 잔액과 수입·지출 차액은 별개', () => {
  const s = mk(); s.startEmpty(); s.saveBudget(1, 2026, '행사', 1_000_000);
  const e = s.saveEvent({ dept_id: 1, title: 'VBS', start_date: '2026-07-24', end_date: '2026-07-24', expected_budget: 1_000_000 });
  s.addTransaction({ dept_id: 1, date: '2026-07-24', kind: 'income', amount: 600_000, category: '행사', event_id: e });
  const t = s.addTransaction({ dept_id: 1, date: '2026-07-24', kind: 'expense', amount: 400_000, category: '행사', event_id: e });
  s.addTransaction({ dept_id: 1, date: '2026-03-01', kind: 'expense', amount: 50_000, category: '행사' });
  let d = s.deptSummary(1, 2026); assert.equal(d.expense, 450_000); assert.equal(d.budget_remaining, 550_000); assert.equal(d.net, 150_000); assert.equal(d.event_expense, 400_000);
  assert.equal(s.eventSummary(e).expense, 400_000); assert.equal(s.eventSummary(e).net, 200_000); assert.equal(s.eventSummary(e).budget_remaining, 600_000);
  s.voidTransaction(t); d = s.deptSummary(1, 2026); assert.equal(d.expense, 50_000); assert.equal(s.eventSummary(e).expense, 0);
});

test('검증: 금액·날짜·부서', () => {
  const s = mk();
  for (const bad of [0, -1, 1.5, NaN, 'x', 2 ** 60]) assert.throws(() => s.addTransaction({ dept_id: 1, date: '2026-01-01', kind: 'expense', amount: bad }), ValidationError);
  assert.throws(() => s.addTransaction({ dept_id: 1, date: '2026-02-30', kind: 'expense', amount: 10 }), ValidationError);
  assert.throws(() => s.addTransaction({ dept_id: 1, date: '2026-01-01', kind: 'x', amount: 10 }), ValidationError);
  assert.throws(() => s.saveEvent({ dept_id: 1, title: 'a', start_date: '2026-05-02', end_date: '2026-05-01' }), ValidationError);
  assert.throws(() => s.addTransaction({ dept_id: 2, date: '2026-01-01', kind: 'expense', amount: 10, event_id: 1 }), ValidationError); // 행사(아동부)와 부서 불일치
});

test('출석: 같은 회차 중복 집계 없음, 부서 이동·명단 제외 후에도 과거 기록 유지', () => {
  const s = mk(); s.startEmpty();
  const p = s.addPerson({ name: '민준', dept_id: 1, class_name: '별님반' }); const q = s.addPerson({ name: '서연', dept_id: 1, class_name: '별님반' });
  const a = s.saveService({ dept_id: 1, title: '주일', date: '2026-11-01' }); const b = s.cloneService(a, '2026-11-08');
  s.setAttendance(a, p, true); s.setAttendance(a, p, true); s.setAttendance(a, q, true); s.setAttendance(b, p, true); s.setAttendance(b, q, false);
  assert.deepEqual(s.attendanceCount(a), { present: 2, recorded: 2 }); assert.deepEqual(s.attendanceCount(b), { present: 1, recorded: 2 });
  assert.equal(s.attendanceCount(s.cloneService(b, '2026-11-15')).recorded, 0); // 복제는 출석 미포함
  s.movePerson(p, 2, '1조'); s.setPersonStatus(q, 'graduated');
  assert.equal(s.people({ deptId: 1 }).length, 0);
  const m = s.attendanceMatrix(1); const mp = m.rows.find(r => r.person.id === p);
  assert.ok(mp && mp.former && mp.present === 2); assert.deepEqual(m.totals.slice(0, 2), [2, 1]);
  assert.throws(() => s.deletePerson(p), ValidationError);
});

test('행사 참가 집계: 신청(취소 제외)과 실제 참석을 따로 집계, 한 사람 한 행', () => {
  const s = mk(); s.startEmpty(); const e = s.saveEvent({ dept_id: 1, title: 'E', start_date: '2026-08-01', end_date: '2026-08-01' });
  const [a, b, c] = ['가', '나', '다'].map(n => s.addPerson({ name: n, dept_id: 1 }));
  s.setParticipant(e, a, 'attended'); s.setParticipant(e, a, 'attended'); s.setParticipant(e, b, 'applied'); s.setParticipant(e, c, 'cancelled'); s.addNewcomer(e, '새친구');
  assert.deepEqual(s.eventSummary(e), { registered: 3, attended: 2, cancelled: 1, first_time: 1, income: 0, expense: 0, budget_remaining: 0, net: 0 });
  assert.equal(s.participants(e).length, 4);
});

test('저장·복원: 새로고침(재로드)해도 유지, 내보내기→빈 환경 가져오기, 잘못된 파일 거부', () => {
  const st = mem(); const s1 = createStore(st, () => TODAY); s1.startEmpty(); s1.addPerson({ name: '가', dept_id: 1 });
  const s2 = createStore(st, () => TODAY); assert.equal(s2.people().length, 1); assert.equal(s2.get().demo, false);
  const json = s2.exportJson(); const s3 = createStore(mem(), () => TODAY); s3.importJson(json); assert.equal(s3.people()[0].name, '가');
  assert.throws(() => s3.importJson('{"a":1}'), ValidationError); assert.throws(() => s3.importJson('not json'), ValidationError);
  const bad = mem(); bad.setItem(KEY, '{broken'); assert.ok(createStore(bad, () => TODAY).get().demo); // 손상된 저장값은 새로 시작
});

test('동명이인 구분 표시, 사람 삭제는 기록 없을 때만', () => {
  const s = mk(); const names = s.people({ deptId: 1 }).filter(p => p.name === '하늬'); assert.equal(names.length, 2); assert.notEqual(names[0].display, names[1].display);
  const x = s.addPerson({ name: '임시', dept_id: 1 }); s.deletePerson(x); assert.ok(!s.person(x));
});

test('작업 중인 데이터에는 보호자 연락처·알레르기 필드가 없다(웹앱 v1은 수집하지 않음)', () => {
  const s = mk(); for (const p of s.get().people) { assert.ok(!('guardian_phone' in p) && !('allergy_note' in p)); }
});

test('연말 보고서: 출석 평균은 기록한 회차만, 올해 처음 출석·행사·심방·결산·내년 초안을 모은다', () => {
  const s = mk(); s.startEmpty();
  const a = s.addPerson({ name: '가람', kind: 'child', dept_id: 1, class_name: '1반' }), b = s.addPerson({ name: '나래', kind: 'child', dept_id: 1, class_name: '1반' });
  s.addPerson({ name: '다솜', kind: 'teacher', dept_id: 1 });
  const old = s.saveService({ dept_id: 1, title: '주일예배', date: '2025-12-28' }); s.setAttendance(old, a, true); // 지난해 출석 → 올해 처음 출석에서 빠짐
  const s1 = s.saveService({ dept_id: 1, title: '주일예배', date: '2026-03-01' }), s2 = s.saveService({ dept_id: 1, title: '주일예배', date: '2026-03-08' });
  s.saveService({ dept_id: 1, title: '주일예배', date: '2026-03-15' }); // 출석 미기록 → 평균에서 제외
  s.setAttendance(s1, a, true); s.setAttendance(s1, b, true); s.setAttendance(s2, a, true); s.setAttendance(s2, b, false);
  s.saveService({ dept_id: 1, title: '성탄 축하 예배', date: '2026-12-24', kind: 'special' });
  s.saveBudget(1, 2026, '간식', 100_000);
  const e = s.saveEvent({ dept_id: 1, title: '2026 성탄 발표회', start_date: '2026-12-20', end_date: '2026-12-20', expected_budget: 200_000 });
  s.addTransaction({ dept_id: 1, date: '2026-12-20', kind: 'expense', amount: 123_400, category: '행사', event_id: e });
  s.addTransaction({ dept_id: 1, date: '2026-05-03', kind: 'expense', amount: 80_000, category: '간식' });
  s.saveRetro(e, { good: '모두 참여', change: '연습 시간을 늘리기' });
  s.addVisit({ person_id: b, date: '2026-03-10', type: '전화', note: '결석 안부' });
  const R = s.annualReport(1, 2026, '2026-11-10');
  assert.equal(R.attendance.held, 3); assert.equal(R.attendance.recorded, 2); assert.equal(R.attendance.avg, 1.5); assert.equal(R.attendance.special, 1);
  assert.equal(R.attendance.top.present, 2); assert.equal(R.attendance.months[2].count, 2);
  assert.equal(R.people.active, 3); assert.equal(R.people.teacher, 1); assert.equal(R.people.newcomers, 1, '나래만 올해 처음');
  assert.equal(R.events.length, 1); assert.equal(R.visits.count, 1); assert.equal(R.visits.byType['전화'], 1);
  assert.equal(R.money.expense, 203_400); assert.ok(R.partial);
  assert.equal(R.draft.events[0].title, '2027 성탄 발표회'); assert.equal(R.draft.events[0].date, '2027-12-19'); assert.equal(R.draft.events[0].change, '연습 시간을 늘리기');
  const snack = R.draft.budget.find(x => x.category === '간식'), ev = R.draft.budget.find(x => x.category === '행사');
  assert.equal(snack.suggest, 100_000, '예산이 지출보다 크면 예산'); assert.equal(ev.suggest, 130_000, '지출을 만 원 단위로 올림');
  // 총평 저장이 목표·주제를 지우지 않고, 목표 저장도 총평을 지우지 않는다
  s.savePlan(1, 2026, '말씀 안에서 자라는 아이들', { 1: '창조' }); s.saveReview(1, 2026, '감사한 한 해');
  s.savePlan(1, 2026, '말씀 안에서 자라는 아이들', { 1: '창조', 2: '사랑' });
  const p = s.plan(1, 2026); assert.equal(p.review, '감사한 한 해'); assert.equal(p.themes[2], '사랑'); assert.equal(s.annualReport(1, 2026, '2026-11-10').review, '감사한 한 해');
  assert.throws(() => s.annualReport(99, 2026), ValidationError);
});

test('교재: 틀로 만들고 목차를 붙여 넣어 한 해만 골라 주일마다 배치, 특별예배·공과 쉼은 밀기, 당기기, 주마다 필요한 항목만', async () => {
  const { parseLessonText, CURRICULUM_PRESETS } = await import('../public/js/curriculum.js');
  const s = mk(); s.startEmpty();
  assert.ok(CURRICULUM_PRESETS.every(p => p.key === 'custom' || p.source), '틀에는 출처가 있다');
  const cid = s.curriculumFromPreset('pck-gpls', { dept_id: 1, perYear: 4 }); let c = s.curriculum(cid);
  assert.equal(c.years, 3); assert.equal(c.lessons.length, 12);
  const rows = parseLessonText('1과\t천지창조\t창 1:1-5\t창 1:1\n2|노아의 방주|창 6:9-22\n3. | 아브라함 | 창 12:1-4\n바벨탑|창 11:1-9');
  assert.deepEqual(rows.map(r => r.no), [1, 2, 3, 4]); assert.equal(rows[0].memory, '창 1:1'); assert.equal(rows[3].title, '바벨탑');
  s.setCurriculumYear(cid, 2, rows); c = s.curriculum(cid); assert.equal(c.lessons.filter(l => l.year === 2)[0].title, '천지창조');
  // 2027-01-03(주일)부터: 1/10은 특별예배만 있어 넘어가고, 1/17엔 정기예배가 이미 있다
  s.saveService({ dept_id: 1, title: '신년 특별예배', date: '2027-01-10', kind: 'special' });
  const keep = s.saveService({ dept_id: 1, title: '어린이 주일예배', date: '2027-01-17', scripture: '요 3:16' });
  const r = s.applyCurriculum({ cid, dept_id: 1, year: 2, start: '2027-01-01', until: '2027-03-31', pick: 'verse', create: 'yes', fill: 'yes' });
  assert.equal(r.assigned, 4); assert.equal(r.special, 1); assert.equal(r.leftover, 0); assert.equal(r.first, '2027-01-03'); assert.equal(r.last, '2027-01-31');
  const at = d => s.services(1).find(x => x.date === d && x.kind === 'regular');
  assert.equal(at('2027-01-03').lesson.title, '천지창조'); assert.equal(at('2027-01-03').sermon_title, '천지창조', '빈 설교 제목은 공과로 채움');
  assert.equal(at('2027-01-17').lesson.title, '노아의 방주'); assert.equal(at('2027-01-17').scripture, '요 3:16', '이미 적은 본문은 그대로');
  assert.deepEqual(at('2027-01-03').lesson.pick, ['title', 'scripture', 'memory']);
  // 1/17에 다른 예배가 들어와 공과를 쉰다 → 노아(1/17)·아브라함(1/24)·바벨탑(1/31)이 한 주씩 밀리고 2/7 예배가 새로 생긴다
  const m = s.shiftLesson(at('2027-01-17').id); assert.equal(m.until, '2027-02-07');
  assert.equal(at('2027-01-17').lesson, null); assert.ok(at('2027-01-17').lesson_hold);
  assert.equal(at('2027-01-24').lesson.title, '노아의 방주'); assert.equal(at('2027-01-24').sermon_title, '노아의 방주');
  assert.equal(at('2027-02-07').lesson.title, '바벨탑'); assert.equal(at('2027-01-31').sermon_title, '아브라함');
  assert.equal(s.get().services.filter(x => x.date === '2027-01-17').length, 1, '교체가 아니라 밀기: 1/17 예배는 그대로');
  // 당기기: 1/17 공과 쉼을 풀면 원래대로
  s.pullLesson(at('2027-01-17').id); assert.equal(at('2027-01-17').lesson.title, '노아의 방주'); assert.equal(at('2027-02-07').lesson, null); assert.equal(at('2027-02-07').sermon_title, '');
  // 주마다 필요한 항목만 고르기
  s.setServiceLesson(at('2027-01-03').id, { ...at('2027-01-03').lesson, activity: '만들기: 빛과 어둠 카드' }, ['title', 'activity']);
  assert.deepEqual(at('2027-01-03').lesson.pick, ['title', 'activity']); assert.equal(at('2027-01-03').lesson.activity, '만들기: 빛과 어둠 카드');
  assert.throws(() => s.applyCurriculum({ cid, dept_id: 1, year: 4, start: '2027-01-01', until: '2027-02-01' }), ValidationError, '없는 해');
});

test('MB12 부서: 예전 데이터에 중고등부(teen)가 아동부 다음에 생기고, 지운 뒤에는 다시 생기지 않는다', async () => {
  const { emptyState, normalizeState, validateState } = await import('../public/js/store.js');
  const old = emptyState('2026-11-13'); delete old.curricula; old.depts = [{ id: 1, name: '아동부' }, { id: 2, name: '청년부' }];
  const m = mem(); m.setItem(KEY, JSON.stringify(old)); const s = createStore(m, () => TODAY);
  assert.deepEqual(s.depts().map(d => `${d.name}:${d.kind}`), ['아동부:kid', '중고등부:teen', '청년부:youth']);
  assert.equal(s.deptKind(3), 'teen');
  const j = JSON.parse(JSON.stringify(s.get())); j.depts = j.depts.filter(d => d.kind !== 'teen'); validateState(j); assert.equal(normalizeState(j).depts.length, 2, '사용자가 지운 중고등부는 다시 만들지 않음');
});

test('MB12 주간 체크·달란트: 부서 종류별 기본 항목, 사람별 합계(가나다·반 순), 항목 저장 검사', () => {
  const s = mk(); s.startEmpty();
  assert.deepEqual(s.checks(1).map(c => c.key), ['memory', 'bible', 'home', 'bring']); assert.ok(s.checks(3).some(c => c.key === 'qt'));
  const a = s.addPerson({ name: '나무', kind: 'child', dept_id: 1, class_name: '1반' }), b = s.addPerson({ name: '가람', kind: 'child', dept_id: 1, class_name: '1반' });
  const v1 = s.saveService({ dept_id: 1, title: '주일예배', date: '2026-11-01' }), v2 = s.saveService({ dept_id: 1, title: '주일예배', date: '2026-11-08' });
  s.setGrowth(v1, a, 'memory', true); s.setGrowth(v1, a, 'bible', true); s.setGrowth(v2, a, 'memory', true); s.setGrowth(v2, b, 'home', true); s.setGrowth(v2, b, 'home', false);
  const T = s.growthTotals(1, '2026-01-01', '2026-12-31'); assert.equal(T.services, 2);
  assert.deepEqual(T.rows.map(r => r.person.name), ['가람', '나무'], '순위가 아니라 이름 순'); assert.equal(T.rows[1].points, 5); assert.equal(T.rows[1].counts.memory, 2); assert.equal(T.rows[0].points, 0);
  assert.throws(() => s.setGrowth(v1, a, 'qt', true), ValidationError, '아동부에 없는 항목');
  s.saveChecks(1, [{ key: 'memory', label: '암송', points: 3 }, { key: 'memory', label: '중복', points: 1 }]); assert.equal(s.checks(1).length, 1);
  assert.throws(() => s.saveChecks(1, Array.from({ length: 7 }, (_, i) => ({ key: 'k' + i, label: 'x' + i }))), ValidationError);
  s.deleteService(v1); assert.ok(!s.get().growth.some(g => g.service_id === v1), '예배를 지우면 체크도 지움');
});

test('MB12 시험 기간·장기 부재·새가족: 행사 겹침 알림, 연락 주기, 다음 단계가 브리핑에 나온다', () => {
  const s = mk(); s.startEmpty();
  s.saveSchedule({ dept_id: 3, title: '기말고사', type: '시험 기간', date: '2026-12-07', end: '2026-12-11' });
  assert.throws(() => s.saveSchedule({ dept_id: 3, title: 'x', type: '시험 기간', date: '2026-12-07', end: '2026-12-01' }), ValidationError);
  const e = s.saveEvent({ dept_id: 3, title: '겨울 수련회', start_date: '2026-12-10', end_date: '2026-12-12' });
  assert.equal(s.examOverlap(3, '2026-12-10', '2026-12-12').length, 1); assert.equal(s.examOverlap(1, '2026-12-10', '2026-12-12').length, 0, '다른 부서 시험은 무관');
  assert.ok(s.calendar(3, '2026-12-09', '2026-12-09').some(i => i.kind === '시험 기간'), '여러 날 일정은 중간 날짜에도 보인다');
  // 장기 부재: 출석부에서 빠지고, 연락 주기가 지나면 브리핑
  const p = s.addPerson({ name: '청년 갑', kind: 'youth', dept_id: 2 });
  s.setAway(p, { reason: '군 복무', start: '2026-09-01', until: '2027-12-01' }); assert.equal(s.person(p).away.every, 30);
  assert.ok(!s.people({ deptId: 2 }).some(x => x.id === p)); let A = s.awayList(2, TODAY); assert.ok(A[0].due);
  s.addVisit({ person_id: p, date: '2026-11-05', type: '전화', note: '안부' }); A = s.awayList(2, TODAY); assert.equal(A[0].last, '2026-11-05'); assert.equal(A[0].next, '2026-12-05'); assert.ok(!A[0].due);
  s.returnFromAway(p); assert.equal(s.person(p).status, 'active');
  // 새가족
  const n = s.addPerson({ name: '새가족 을', kind: 'youth', dept_id: 2 }); s.startNewcomer(n, '2026-10-30');
  s.setNewcomerStep(n, 'welcome', true); let N = s.newcomers(2, TODAY); assert.equal(N[0].next[0], 'class'); assert.equal(N[0].days, 11);
  const B = s.briefing(null, TODAY); assert.ok(B.some(c => c.title === '새가족 정착')); assert.ok(B.some(c => c.id === e && /시험/.test(c.reason)));
  s.endNewcomer(n); assert.equal(s.newcomers(2, TODAY).length, 0);
});

test('MB12 교재 파일 가져오기·내보내기, 매달 다섯째 주일 비우기', () => {
  const s = mk(); s.startEmpty();
  assert.throws(() => s.importCurriculum({ name: 'x' }), ValidationError);
  const lessons = Array.from({ length: 8 }, (_, i) => ({ year: 1, no: i + 1, title: `과 ${i + 1}`, scripture: '창 1:1' }));
  const id = s.importCurriculum({ type: 'mokhoe-curriculum', version: 1, name: '시험 교재', publisher: '히즈쇼', years: 1, lessons });
  const ex = s.exportCurriculum(id); assert.equal(ex.type, 'mokhoe-curriculum'); assert.equal(ex.lessons.length, 8);
  // 2026-11-01(일)부터: 11/29는 다섯째 주일이라 비운다
  const r = s.applyCurriculum({ cid: id, dept_id: 1, year: 1, start: '2026-11-01', until: '2026-12-31', create: 'yes', skip5: 'yes' });
  assert.equal(r.fifth, 1); const d = s.services(1).filter(x => x.lesson).map(x => x.date).sort();
  assert.ok(!d.includes('2026-11-29')); assert.equal(d[4], '2026-12-06');
});

test('MB12.1 교재 통째로 넣기: 여러 교재를 부서마다 한 번에 배치, 같은 교재는 바꾸기, 실패하면 그대로', () => {
  const s = mk(); s.startEmpty();
  const file = (name, years, per) => ({ type: 'mokhoe-curriculum', version: 1, name, publisher: '히즈쇼', years, lessons: Array.from({ length: years * per }, (_, i) => ({ year: Math.floor(i / per) + 1, no: (i % per) + 1, title: `${name} ${i + 1}` })) });
  const items = [file('유치 교재', 2, 6), file('청년 교재', 1, 6)];
  const r = s.installCurricula(items, { start: '2026-11-01', until: '2026-12-31', plan: [{ dept_id: 1, year: 2, skip5: 'yes' }, { dept_id: 2, year: 1 }] });
  assert.equal(r.length, 2); assert.equal(r[0].assigned, 6); assert.equal(r[0].fifth, 1); assert.equal(s.curricula().length, 2);
  const kid = s.services(1).filter(x => x.lesson).sort((a, b) => a.date.localeCompare(b.date)); assert.equal(kid[0].lesson.year, 2); assert.equal(kid[0].lesson.no, 1);
  assert.equal(s.curriculum(r[0].id).dept_id, 1);
  // 같은 부서 두 번 → 오류, 아무것도 바뀌지 않음
  assert.throws(() => s.installCurricula(items, { start: '2026-11-01', until: '2026-12-31', plan: [{ dept_id: 1, year: 1 }, { dept_id: 1, year: 1 }] }), ValidationError);
  // 중간 실패(없는 날짜) → 되돌림
  const before = JSON.stringify(s.get().services);
  assert.throws(() => s.installCurricula([file('새 교재', 1, 3)], { start: 'x', until: '2026-12-31', plan: [{ dept_id: 1, year: 1 }] }), ValidationError);
  assert.equal(JSON.stringify(s.get().services), before); assert.equal(s.curricula().length, 2);
  // 다시 넣으면 같은 교재를 새 내용으로 바꾸고, 부서 0이면 교재만
  const again = file('유치 교재', 1, 4); const r2 = s.installCurricula([again], { plan: [{ dept_id: 0 }] });
  assert.equal(r2[0].replaced, true); assert.equal(s.curricula().length, 2); assert.equal(s.curriculum(r[0].id).lessons.length, 4);
});

test('MB12.2 일정 달력의 공과: 예배를 숨기면 공과만, 함께 보면 예배에 공과 이름', () => {
  const s = mk(); s.startEmpty();
  const id = s.importCurriculum({ type: 'mokhoe-curriculum', version: 1, name: '달력 교재', publisher: '', years: 1, lessons: [{ year: 1, no: 1, title: '첫 과' }, { year: 1, no: 2, title: '둘째 과' }] });
  s.applyCurriculum({ cid: id, dept_id: 1, year: 1, start: '2026-11-01', until: '2026-11-30', create: 'yes' });
  const only = s.calendar(1, '2026-11-01', '2026-11-30', { services: false });
  assert.deepEqual(only.filter(i => i.type === 'lesson').map(i => [i.date, i.title]), [['2026-11-01', '1과 · 첫 과'], ['2026-11-08', '2과 · 둘째 과']]);
  const both = s.calendar(1, '2026-11-01', '2026-11-30', { services: true });
  assert.ok(!both.some(i => i.type === 'lesson')); assert.equal(both.find(i => i.date === '2026-11-01').lesson, '1과 · 첫 과');
  assert.equal(s.calendar(1, '2026-11-01', '2026-11-30', { services: false, lessons: false }).length, 0);
});

test('MB12.3 인수인계: 칸 저장(길이 제한·날짜 검사), 기록에서 초안', () => {
  const s = mk();
  const h = s.saveHandover(1, { meta: { from: '김가상', to: '이예시', date: '2026-12-20', evil: 'x' }, fields: { overview: '가'.repeat(3000), pending: '당부', hack: 'x' } });
  assert.equal(h.fields.overview.length, 2000); assert.equal(h.fields.pending, '당부'); assert.ok(!('hack' in h.fields)); assert.ok(!('evil' in h.meta));
  assert.deepEqual(s.handover(1).meta.to, '이예시'); assert.throws(() => s.saveHandover(1, { meta: { date: '2026-13-40' } }), ValidationError);
  assert.equal(s.handover(2).fields.overview, undefined, '부서마다 따로');
  const out = s.handoverDraft(1, TODAY); assert.match(out.overview[0], /학생 \d+명, 교사·봉사자 \d+명/);
  assert.ok(out.schedule.length > 0, '앞으로 3달 행사'); assert.ok(out.money.length > 0);
  // 내보내기·가져오기 후에도 유지
  const j = s.exportJson(); const s2 = mk(); s2.importJson(j); assert.equal(s2.handover(1).meta.from, '김가상');
});

test('MB12.4 사람 상세 정보: 형식 검사, 빈 칸 삭제, 인수인계 초안에 교사 연락처·건강 주의, 내보내기 유지', () => {
  const s = mk(); const id = s.addPerson({ name: '시험 학생', kind: 'child', dept_id: 1 });
  assert.throws(() => s.setPersonInfo(id, { phone: '공일공' }), ValidationError); assert.throws(() => s.setPersonInfo(id, { birth: '2018/03/01' }), ValidationError); assert.throws(() => s.setPersonInfo(id, { email: 'x' }), ValidationError);
  const v = s.setPersonInfo(id, { phone: ' 010-0000-0009 ', guardian_phone: '010-0000-0010', health: '우유 알레르기', unknown: 'x', address: '가'.repeat(300) });
  assert.equal(v.phone, '010-0000-0009'); assert.ok(!('unknown' in v)); assert.equal(v.address.length, 120);
  const out = s.handoverDraft(1, TODAY); assert.ok(out.people.some(x => /김교사\(가상\).*010-0000-0001/.test(x)), '교사 연락처');
  assert.ok(out.care.some(x => /시험 학생: 우유 알레르기/.test(x))); assert.ok(out.pending.some(x => /동의가 기록되지 않은 사람 1명/.test(x)));
  const s2 = mk(); s2.importJson(s.exportJson()); assert.equal(s2.person(id).info.guardian_phone, '010-0000-0010');
  s.setPersonInfo(id, {}); assert.equal(s.person(id).info, undefined, '모두 비우면 정보 삭제');
  assert.throws(() => s.importJson(JSON.stringify({ ...JSON.parse(s.exportJson()), people: [{ id: 1, name: 'x', dept_id: 1, info: [1] }] })), ValidationError);
});

test('MB12.5 주간 자료: 가정 메시지·교사 브리핑(공과·준비할 일·생일·건강 주의·받는 사람), 미래 예배는 출석부에서 제외', async () => {
  const { familyMessage, briefingText } = await import('../public/js/weekly.js');
  const s = mk(); const sv = s.upcomingService(1, TODAY); assert.ok(sv && sv.date >= TODAY);
  const id = s.importCurriculum({ type: 'mokhoe-curriculum', version: 1, name: '주간 교재', publisher: '', years: 1, lessons: [{ year: 1, no: 1, title: '첫 과', scripture: '요 1:14', memory: '말씀이 육신이 되어', supplies: '색연필' }, { year: 1, no: 2, title: '둘째 과', scripture: '눅 2:1-7' }] });
  s.applyCurriculum({ cid: id, dept_id: 1, year: 1, start: sv.date, until: '2027-01-31', pick: 'all', create: 'yes' });
  const W = s.weeklyData(sv.id, TODAY); assert.equal(W.kind, 'kid'); assert.equal(W.next.lesson.title, '둘째 과');
  assert.ok(W.health.some(h => /땅콩/.test(h.health)), '가상 데이터의 건강 주의'); assert.ok(W.recipients.some(r => r.phone === '010-0000-0002'));
  assert.ok(W.tasks.length > 0 && W.tasks.every(k => k.event));
  const msg = familyMessage(W, { mode: 'before', season: '대림절 제1주' });
  for (const x of ['아동부 가정 안내', '· 공과: 첫 과', '· 성경 본문: 요 1:14', '· 암송 말씀: 말씀이 육신이 되어', '· 준비물: 색연필', '가정에서 이렇게 물어봐 주세요', '다음 주', '둘째 과', '개역개정']) assert.ok(msg.includes(x), x);
  assert.ok(!familyMessage(W, { mode: 'after' }).includes('준비물'), '예배 후에는 준비물 빼기');
  assert.ok(familyMessage(W, { name: '가온' }).includes('가온 보호자님, 이번 주일에'));
  const br = briefingText(W); for (const x of ['교사 브리핑', '■ 공과', '준비물: 색연필', '■ 준비할 일', '건강 주의']) assert.ok(br.includes(x), x);
  // 공과 배치로 만든 앞날 예배는 출석부(최근 8회)에 나오지 않는다
  assert.ok(s.attendanceMatrix(1).services.every(x => x.date <= TODAY));
  // 생일: 그 주(월~주일)에 있으면
  const p = s.addPerson({ name: '생일 학생', kind: 'child', dept_id: 1 }); s.setPersonInfo(p, { birth: `2018-${sv.date.slice(5)}` });
  assert.ok(s.weeklyData(sv.id, TODAY).birthdays.some(b => b.name === '생일 학생'));
});

test('MB12.6 예배 순서 칸: 시간 계산·글 순서 동기화·복제 유지', async () => {
  const { orderTimes, orderTotal, presetItems, parseOrderText } = await import('../public/js/order.js');
  const s = mk(); const sv = s.upcomingService(1, TODAY);
  const items = presetItems('kid'); items[0].who = '김교사(가상)'; items[0].prep = '촛불';
  const v = s.setServiceOrder(sv.id, [...items, { title: '', min: 3 }]); assert.equal(v.length, 9, '빈 제목 줄은 빠짐');
  assert.equal(orderTotal(v), 45); assert.deepEqual(orderTimes(v, '11:00').slice(0, 3), ['11:00', '11:02', '11:12']);
  const x = s.service(sv.id); assert.match(x.order_text, /^1\. 입례·묵상 기도 — 김교사\(가상\) \(2분, 11:00\) · 준비: 촛불/);
  const c = s.cloneService(sv.id, '2027-01-03'); assert.equal(s.service(c).order_items.length, 9);
  assert.equal(parseOrderText('1. 찬양\n2) 기도\n\n말씀').map(y => y.title).join(','), '찬양,기도,말씀');
  s.setServiceOrder(sv.id, []); assert.equal(s.service(sv.id).order_items, undefined);
});

test('MB12.6 행정 문서: 기록으로 초안(연간 계획서·행사·결산·월간), 저장 검사, 추천', async () => {
  const { ADMIN_FORMS, formBlocks, blocksText } = await import('../public/js/admin.js');
  const s = mk();
  const A = s.formDraft('annual', 1, { year: 2027 }, TODAY); assert.equal(A.year, '2027년'); assert.equal(A.months.length, 12);
  assert.match(A.months[11][1], /대림절|성탄/); assert.ok(A.months.some(r => r[3]), '지난해 행사로 월별 행사 초안'); assert.ok(A.org.some(r => r[0] === '해님반' && /김교사/.test(r[1])));
  assert.ok(A.budget.some(r => r[0]), '예산 초안');
  const ev = s.get().events.find(e => e.dept_id === 1 && /성탄/.test(e.title));
  const P = s.formDraft('eventPlan', 1, { event_id: ev.id }, TODAY); assert.equal(P.title, ev.title); assert.match(P.roles, /담당 교사/);
  const st = s.formDraft('settle', 1, { year: 2026 }, TODAY); assert.equal(st.summary[0][0], '예산'); assert.ok(st.cats.length > 0);
  const mo = s.formDraft('monthly', 1, { month: '2026-11' }, TODAY); assert.equal(mo.month, '2026년 11월'); assert.ok(mo.att.some(r => r[2]));
  assert.equal(s.formDraft('privacy', 1).table[0][0], '수집·이용 목적');
  // 저장: 모르는 칸 버림, 표 칸 수 맞춤, 체크 범위
  const id = s.saveDoc({ form: 'eventPlan', dept_id: 1, ctx: { event_id: ev.id }, values: { ...P, schedule: [['10:00', '모임', '부장', '넘침']], hack: 'x' } });
  const d = s.doc(id); assert.deepEqual(d.values.schedule[0], ['10:00', '모임', '부장']); assert.ok(!('hack' in d.values));
  assert.throws(() => s.saveDoc({ form: 'nope', values: {} }), ValidationError);
  const sid = s.saveDoc({ form: 'safety', dept_id: 1, values: { items: [0, 99, 2] } }); assert.deepEqual(s.doc(sid).values.items, [0, 2]);
  // 추천: 연말이면 내년 계획서, 다가오는 행사는 계획서(이미 쓴 것은 빼기)
  const R = s.recommendForms(1, TODAY); assert.ok(R.some(r => r.key === 'annual' && r.ctx.year === 2027)); assert.ok(!R.some(r => r.key === 'eventPlan' && r.ctx.event_id === ev.id));
  // 모든 서식이 블록·글로 바뀐다
  for (const f of ADMIN_FORMS) { const B = formBlocks(f, s.formDraft(f.key, 1, {}, TODAY)); assert.equal(B[0].t, 'title'); assert.ok(blocksText(B).includes(f.name)); }
  const j = s.exportJson(); const s2 = mk(); s2.importJson(j); assert.equal(s2.docs(1).length, 2);
});

test('MB12.6 한글(HWPX): 파일 구조(mimetype 먼저·무압축), XML 이스케이프, 표', async () => {
  const fs = await import('node:fs'); const { buildHwpx, sectionXml, crc32, xmlEsc, HWPX_BASE_FILES } = await import('../public/js/hwpx.js'); const { formByKey, formBlocks, blankValues } = await import('../public/js/admin.js');
  const base = Object.fromEntries(HWPX_BASE_FILES.map(f => [f, fs.readFileSync(new URL('../public/vendor/hwpx/' + f, import.meta.url), 'utf8')]));
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  assert.equal(xmlEsc('a<b>&"c"\u0001'), 'a&lt;b&gt;&amp;&quot;c&quot;');
  const f = formByKey('eventPlan'); const v = blankValues(f); v.title = '성탄 <발표회> & 잔치';
  const B = formBlocks(f, v); const x = sectionXml(B); assert.ok(x.includes('성탄 &lt;발표회&gt; &amp; 잔치')); assert.ok(x.includes('<hp:tbl ')); assert.ok(x.includes('borderFillIDRef="4"'));
  const z = buildHwpx(B, { title: f.name, base }); const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50); assert.equal(dv.getUint16(8, true), 0, '무압축'); assert.equal(new TextDecoder().decode(z.slice(30, 38)), 'mimetype'); assert.equal(new TextDecoder().decode(z.slice(38, 57)), 'application/hwp+zip');
  assert.equal(dv.getUint32(z.length - 22, true), 0x06054b50); assert.equal(dv.getUint16(z.length - 12, true), 10, '파일 10개');
  assert.throws(() => buildHwpx(B, { base: {} }));
  // 바탕 header.xml에 표 테두리·굵은 글자·가운데 정렬 모양이 있다
  for (const t of ['<hh:borderFill id="3"', '<hh:borderFill id="4"', '<hh:charPr id="8"', '<hh:paraPr id="20"']) assert.ok(base['header.xml'].includes(t), t);
});

test('MB12.7 가정 메시지 받는 사람: 같은 번호(형제)는 한 곳으로, 번호 없는 사람은 따로', () => {
  const s = mk(); const a = s.addPerson({ name: '형', kind: 'child', dept_id: 1 }), b = s.addPerson({ name: '동생', kind: 'child', dept_id: 1 }), c = s.addPerson({ name: '다른집', kind: 'child', dept_id: 1 }), d = s.addPerson({ name: '번호없음', kind: 'child', dept_id: 1 });
  s.setPersonInfo(a, { guardian: '어머니', guardian_phone: '010-1111-2222' }); s.setPersonInfo(b, { guardian_phone: '010 1111 2222, 02-000-0000' }); s.setPersonInfo(c, { guardian_phone: '010-3333-4444' });
  const sv = s.upcomingService(1, TODAY); const R = s.weeklyData(sv.id, TODAY).recipients;
  const sib = R.find(r => r.ids.includes(a)); assert.deepEqual(sib.ids.sort(), [a, b].sort()); assert.equal(sib.name, '형·동생'); assert.equal(R.filter(r => /1111/.test(r.phone.replace(/\D/g, ''))).length, 1);
  assert.equal(R.find(r => r.ids.includes(c)).ids.length, 1); const none = R.find(r => r.ids.includes(d)); assert.equal(none.phone, ''); assert.equal(none.ids.length, 1);
});

test('인원 등록과 함께 보호자·교회 등록·비고를 저장하고, 틀린 연락처면 아무도 추가하지 않는다', () => {
  const s = mk(); const before = s.get().people.length;
  const id = s.addPerson({ name: '새친구', kind: 'child', dept_id: 1, info: { guardian: '보호자', guardian_phone: '010-1111-2222', church_reg: 'on', memo: '비고 글' } });
  assert.deepEqual(s.person(id).info, { church_reg: '등록', guardian: '보호자', guardian_phone: '010-1111-2222', memo: '비고 글' });
  const plain = s.addPerson({ name: '다른친구', info: { guardian: '', guardian_phone: '', church_reg: '', memo: '' } }); assert.ok(!('info' in s.person(plain)));
  assert.throws(() => s.addPerson({ name: '오류', info: { guardian_phone: '전화없음' } })); assert.equal(s.get().people.length, before + 2);
});
