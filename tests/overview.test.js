// 전체 사역 현황의 집계(MB12.38): 부서별 현황, 중복 인원, 기록 없음과 0, 업무 목록, 겹침, 회계, 주간 보고, 교회 공통 일정
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, validateState, ValidationError } from '../public/js/store.js';
import * as OV from '../public/js/overview.js';

const T = '2026-12-03'; // 목요일
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const fresh = () => { const s = createStore(mem(), () => T); s.startEmpty(); return s; };
const ids = s => s.depts().map(d => d.id);
const person = (s, name, dept, birth) => { s.addPerson({ name, kind: 'child', dept_id: dept, class_name: '', birth_year: birth }); return s.get().people.at(-1).id; };
const service = (s, dept, date, extra = {}) => s.saveService({ dept_id: dept, title: '주일예배', date, kind: 'regular', time: '11:00', ...extra });

test('부서별 현황: 기록 없음은 null, 0명 출석은 0, 지난 대비 증감, 부서 추가 자동 반영', () => {
  const s = fresh(); const [a, b] = ids(s); const p1 = person(s, '가', a, 2018), p2 = person(s, '나', a, 2018);
  const s1 = service(s, a, '2026-11-22'), s2 = service(s, a, '2026-11-29'); const z = service(s, b, '2026-11-29');
  s.setAttendance(s1, p1, true); s.setAttendance(s1, p2, true); s.setAttendance(s2, p1, true); s.setAttendance(s2, p2, false);
  let rows = OV.deptRows(s, T);
  assert.deepEqual([rows[0].att.present, rows[0].att.rate, rows[0].delta, rows[0].people], [1, 50, -1, 2]);
  assert.equal(rows[1].att.recorded, 0); assert.equal(rows[1].att.rate, null); assert.equal(rows[1].att.state, 'unrecorded'); assert.equal(rows[1].delta, null);
  const q = person(s, '다', b, 2001); s.setAttendance(z, q, false);
  rows = OV.deptRows(s, T); assert.equal(rows[1].att.present, 0); assert.equal(rows[1].att.rate, 0); assert.equal(rows[1].att.state, 'done');
  const n = rows.length; s.addDept('새부서', 'adult'); assert.equal(OV.deptRows(s, T).length, n + 1);
});

test('같은 사람 후보는 자동으로 합치지 않고, 연결한 뒤에만 한 번 센다', () => {
  const s = fresh(); const [a, b] = ids(s); const x = person(s, '김하늘', a, 2001), y = person(s, '김하늘', b, 2001); person(s, '김하늘', b, 1980); person(s, '이름만', a); person(s, '이름만', b);
  assert.equal(OV.headcount(s.get().people).unique, 5); assert.deepEqual(OV.suspects(s).map(g => g.people.map(p => p.id)), [[x, y]]);
  s.linkPeople([x, y]); assert.equal(OV.suspects(s).length, 0);
  const h = OV.headcount(s.get().people); assert.deepEqual([h.registered, h.unique, h.duplicates], [5, 4, 1]);
  const v1 = service(s, a, '2026-12-01'), v2 = service(s, b, '2026-12-02'); s.setAttendance(v1, x, true); s.setAttendance(v2, y, true);
  const R = OV.attendanceStats(s, '2026-12-01', '2026-12-31'); assert.equal(R.trend[0].total, 1); assert.equal(R.rows[0].avg, 1); assert.equal(R.rows[1].avg, 1);
});

test('통합 업무: 지난·오늘 마감, 덜 준비된 예배, 부서 정렬, 완료 업무는 주간 보고로', () => {
  const s = fresh(); const [a, b] = ids(s);
  const e = s.saveEvent({ dept_id: b, title: '수련회', start_date: '2026-12-20' }); s.addTask(e, '지난 일', '2026-12-01'); const k = s.addTask(e, '오늘 일', T); service(s, a, '2026-12-06');
  const w = OV.workItems(s, T); assert.deepEqual(w.slice(0, 2).map(x => x.cat), ['overdue', 'today']);
  assert.ok(w.some(x => x.cat === 'service' && x.deptId === a)); assert.ok(w.some(x => x.cat === 'event' && x.deptId === b));
  assert.equal(OV.sortWork(w, 'dept', [a, b])[0].deptId, a);
  s.setTaskStatus(k, 'done'); const r = OV.weekReport(s, T, T); assert.deepEqual(r.blocks.find(x => x.id === b).done, ['오늘 일']);
  assert.ok(OV.reportText(r).includes('주간 사역 보고 (11/30~12/6)'));
  assert.ok(!OV.weekReport(s, '2026-11-18', T).blocks.some(x => x.check.some(c => c.includes('지난 일'))), '지난 보고서에 그 뒤의 업무를 섞지 않는다');
  s.setTaskStatus(k, 'todo'); assert.equal(s.get().tasks.find(x => x.id === k).done_at, undefined);
});

test('교회 공통 일정: 모든 부서 달력에 보이고 저장 검사를 통과, 겹침 표시, 부서 필터', () => {
  const s = fresh(); const [a, b] = ids(s);
  s.saveSchedule({ dept_id: 0, title: '전체 교역자 회의', date: '2026-12-06', time: '11:00' }); service(s, a, '2026-12-06');
  assert.equal(s.calendar(b, '2026-12-06', '2026-12-06').length, 1); assert.equal(s.schedules(b).length, 1);
  validateState(JSON.parse(s.exportJson()));
  const items = OV.calendarItems(s, '2026-12-01', '2026-12-31'); assert.equal(OV.conflicts(items).conflict.size, 0, '시각만 같으면 충돌이 아니다'); assert.equal(OV.conflicts(items).concurrent.size, 2);
  assert.deepEqual(OV.calendarItems(s, '2026-12-01', '2026-12-31', { depts: new Set([0]) }).map(i => i.title), ['전체 교역자 회의']);
  assert.throws(() => s.saveSchedule({ dept_id: 999, title: 'x', date: T }), ValidationError);
  assert.throws(() => s.saveService({ dept_id: 0, title: 'x', date: T }), ValidationError);
});

test('통합 회계: 예산 미설정은 null, 기간 지출과 누적 지출, 연도별 집계', () => {
  const s = fresh(); const [a, b] = ids(s); s.saveBudget(a, 2026, '교육', 1000);
  const tx = (d, date, amount) => s.addTransaction({ dept_id: d, date, kind: 'expense', amount, category: '교육' });
  tx(a, '2026-02-01', 100); tx(a, '2026-05-01', 200); tx(b, '2026-05-02', 50); tx(a, '2025-05-01', 999);
  const R = OV.moneyStats(s, 2026, 4, 6); const [x, y] = R.rows;
  assert.deepEqual([x.budget, x.spent, x.used, x.remain, x.rate], [1000, 200, 300, 700, 30]);
  assert.deepEqual([y.budget, y.spent, y.remain, y.rate], [null, 50, null, null]);
  assert.deepEqual([R.total.spent, R.total.used, R.total.remain, R.total.rate], [250, 350, 700, 30]);
  assert.equal(OV.moneyStats(s, 2024).total.budget, null);
});

test('조회 기간', () => {
  assert.deepEqual(OV.periodRange('week', T), ['2026-11-30', '2026-12-06']);
  assert.deepEqual(OV.periodRange('month', T), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(OV.periodRange('year', T), ['2026-01-01', '2026-12-31']);
  assert.deepEqual(OV.periodRange('custom', T, '2026-10-05', '2026-10-01'), ['2026-10-01', '2026-10-05']);
});

test('재적 스냅샷: 뒤에 명단이 바뀌어도 지난 예배의 통계는 그대로, 출석률과 기록 완료율은 따로', () => {
  let day = '2026-11-29'; const s = createStore(mem(), () => day); s.startEmpty(); const [a] = ids(s);
  const p1 = person(s, '가', a), p2 = person(s, '나', a); person(s, '다', a); const v = service(s, a, day);
  s.setAttendance(v, p1, true); s.setAttendance(v, p2, false);
  day = T; person(s, '새사람', a); s.setPeopleStatus([p2], 'inactive');
  const x = s.serviceStat(v); assert.deepEqual([x.enrolled.size, x.recorded.size, x.present.size, x.estimated], [3, 2, 1, false]);
  const w = OV.weekAttendance(s, '2026-11-29', T).get(a); assert.deepEqual([w.rate, w.completion, w.unrecorded, w.state], [50, 67, 1, 'partial']);
  s.setAttendance(v, p1, false); assert.equal(s.serviceStat(v).enrolled.size, 3, '지난 예배를 고쳐도 새 사람은 재적에 넣지 않는다');
  const old = service(s, a, '2026-11-22'); assert.equal(s.serviceStat(old).estimated, true);
  validateState(JSON.parse(s.exportJson()));
});

test('이번 주와 지난주를 섞지 않는다', () => {
  const s = fresh(); const [a, b] = ids(s); const p = person(s, '가', a), q = person(s, '나', b);
  s.setAttendance(service(s, a, '2026-11-29'), p, true); s.setAttendance(service(s, b, '2026-12-02'), q, true);
  assert.equal(OV.dashWeek(s, 'auto', T).kind, 'this');
  const now = OV.deptRows(s, T, '2026-11-30'); assert.deepEqual(now.map(r => r.att.present).slice(0, 2), [0, 1]); assert.equal(OV.summary(s, T, now).attendance.present, 1);
  assert.deepEqual(OV.deptRows(s, T, '2026-11-23').map(r => r.att.present).slice(0, 2), [1, 0]);
});

test('교인 연결·부서 소속 추가·연결 풀기', () => {
  const s = fresh(); const [a, b] = ids(s); const p = person(s, '가', a, 2000); const q = s.addMembership(p, b);
  assert.equal(OV.headcount(s.get().people).unique, 1); assert.throws(() => s.addMembership(p, b), ValidationError);
  s.unlinkPerson(q); assert.equal(OV.headcount(s.get().people).unique, 2); assert.equal(OV.suspects(s).length, 0, '풀면 다시 묻지 않는다');
});

test('일정 충돌: 장소·담당자·물품이 겹칠 때만', () => {
  const it = (id, type, extra) => ({ id, type, title: String(id), dept_id: 1, ...extra });
  const r = OV.conflicts([it(1, 'service', { time: '11:00', place: '본당' }), it(2, 'schedule', { time: '11:30', place: '본당' }), it(3, 'schedule', { time: '14:00', place: '본당' }), it(4, 'event', {}), it(5, 'event', {})], [{ event_id: 4, name: '앰프' }, { event_id: 5, name: '앰프' }]);
  assert.deepEqual([...r.conflict.keys()].sort(), ['event:4', 'event:5', 'schedule:2', 'service:1']);
});

test('주간 보고 임시 저장·확정', () => {
  const s = fresh(); const base = { week: '2026-11-30', dept_id: 0, body: '본문', eval: '좋음', special: '', plan: '' };
  s.saveReport({ ...base, status: 'final' }); assert.throws(() => s.saveReport({ ...base, status: 'final', body: '바꿈' }), ValidationError);
  s.saveReport({ ...base, status: 'draft', body: '바꿈' }); assert.equal(s.report('2026-11-30', 0).body, '바꿈'); assert.equal(s.reports().length, 1);
  validateState(JSON.parse(s.exportJson()));
});

test('통합 검색과 지난 평가 참고', async () => {
  const { searchAll } = await import('../public/js/search.js');
  const s = fresh(); const [a, b] = ids(s); person(s, '김하늘', a); const v1 = service(s, a, '2026-11-22'), v2 = service(s, a, '2026-11-29');
  s.saveServiceRetro(v1, { voice: '마이크 확인' }); assert.equal(s.previousRetro('service', v2).id, v1);
  const e = s.saveEvent({ dept_id: b, title: '하늘 수련회', start_date: '2026-12-20' }); s.addTask(e, '하늘 현수막', null);
  assert.deepEqual(searchAll(s, '하늘').map(g => g.type), ['person', 'event', 'task']);
  assert.deepEqual(searchAll(s, '하늘', { depts: new Set([a]) }).map(g => g.type), ['person']);
});

test('집계 성능: 부서 12 · 인원 2천 · 예배 1천 회차', () => {
  const s = fresh(); while (s.depts().length < 12) s.addDept('부서' + s.depts().length, 'adult');
  const j = JSON.parse(s.exportJson()); const d = j.depts.map(x => x.id); let id = 1000;
  for (let i = 0; i < 2000; i++) j.people.push({ id: id++, name: 'p' + i, kind: 'adult', dept_id: d[i % 12], class_name: '', status: 'active' });
  for (let i = 0; i < 1000; i++) { const dept = d[i % 12]; const sv = id++; j.services.push({ id: sv, dept_id: dept, title: '예배', date: `2026-${String(1 + Math.floor(i / 100)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, kind: 'regular' }); for (let k = 0; k < 100; k++) j.attendance.push({ service_id: sv, person_id: 1000 + (i % 12) + k * 12, present: k % 4 > 0 }); }
  j.nextId = id; s.importJson(JSON.stringify(j));
  const t0 = performance.now(); OV.summary(s, T, OV.deptRows(s, T)); OV.attendanceStats(s, '2026-01-01', '2026-12-31'); const first = performance.now() - t0;
  const t1 = performance.now(); OV.summary(s, T, OV.deptRows(s, T)); const again = performance.now() - t1;
  assert.ok(first < 4000, `첫 집계 ${Math.round(first)}ms`); assert.ok(again < 300, `다시 그리기 ${Math.round(again)}ms`);
  console.log(`집계 ${Math.round(first)}ms, 재집계 ${Math.round(again)}ms`);
});

test('MB12.39: 예배 화면은 결석·미기록·재적을 보여 주고, 명단 검색어는 다시 그려도 적용', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.match(app, /<h2 id="att-sec">출석 체크 [^\n]*?\$\{attTags\(id\)\}<\/h2>/);
  const people = app.slice(app.indexOf('function vPeople('));
  assert.match(people.slice(0, people.search(/\r?\n\}/)), /if \(UI\.pq\) filterRoster\(\);/);
});

test('일부 미기록이면 이어서 기록할 예배(openSvc)를 알려 주고, 모두 기록하면 없다', () => {
  const s = fresh(); const [a] = ids(s); const p1 = person(s, '가', a, 2018), p2 = person(s, '나', a, 2018);
  const s1 = service(s, a, '2026-11-29'); s.setAttendance(s1, p1, true);
  let w = OV.weekAttendance(s, '2026-11-29', T).get(a);
  assert.deepEqual([w.state, w.present, w.enrolled, w.unrecorded, w.rate, w.openSvc], ['partial', 1, 2, 1, 100, s1]);
  s.setAttendance(s1, p2, false); w = OV.weekAttendance(s, '2026-11-29', T).get(a);
  assert.deepEqual([w.state, w.openSvc], ['done', null]);
});

test('같은 주에 예배가 둘이고 하나만 덜 기록했으면 완료율은 100%가 아니고 잠정 상태다', () => {
  const s = fresh(); const [a] = ids(s); const p1 = person(s, '가', a, 2018), p2 = person(s, '나', a, 2018);
  const s1 = service(s, a, '2026-11-29'), s2 = service(s, a, '2026-11-29', { title: '저녁예배', time: '19:00' });
  s.setAttendance(s1, p1, true); s.setAttendance(s1, p2, true); s.setAttendance(s2, p1, true);
  const w = OV.weekAttendance(s, '2026-11-29', T).get(a);
  assert.deepEqual([w.state, w.completion, w.unrecorded, w.openSvc, w.per.length, w.ofEnrolled], ['partial', 75, 1, s2, 2, 100]);
});

test('같은 날짜의 비슷한 예배를 알려 준다', async () => {
  const { similarServices } = await import('../public/js/dashboard.js');
  const list = [{ id: 1, date: '2026-12-20', title: '어린이 주일예배', time: '11:00' }];
  assert.equal(similarServices(list, { date: '2026-12-20', title: '어린이주일 예배' }).length, 1);
  assert.equal(similarServices(list, { date: '2026-12-20', title: '새벽기도', time: '11:00' }).length, 1);
  assert.equal(similarServices(list, { date: '2026-12-27', title: '어린이 주일예배' }).length, 0);
  assert.equal(similarServices(list, { date: '2026-12-20', title: '어린이 주일예배' }, 1).length, 0);
});

test('취소한 예배는 출석 집계·할 일에서 빠지고, 누락 업무는 처리하면 사라진다', async () => {
  const s = fresh(); const [a] = ids(s); const p1 = person(s, '가', a, 2018);
  const s1 = service(s, a, '2026-11-29'), s2 = service(s, a, '2026-11-29', { title: '저녁예배', time: '19:00' });
  s.setAttendance(s1, p1, true);
  const cats = () => OV.workItems(s, T).filter(w => w.deptId === a).map(w => w.cat);
  assert.ok(cats().includes('attend')); assert.ok(cats().includes('schedule')); assert.ok(cats().includes('report'));
  s.setServiceCancelled(s2, true);
  assert.equal(OV.weekAttendance(s, '2026-11-29', T).get(a).state, 'done');
  assert.ok(!cats().includes('attend'));
  service(s, a, '2026-12-06'); assert.ok(!cats().includes('schedule'));
  s.saveReport({ week: '2026-11-23', dept_id: a, status: 'final', body: '' }); assert.ok(!cats().includes('report'));
});

test('예배 상태: 시작 전에는 준비 상태, 시작 후에는 출석 기록 상태', async () => {
  const { serviceStatus } = await import('../public/js/dashboard.js');
  const sv = { date: '2026-12-06', time: '11:00', scripture: '요 3:16', sermon_title: '사랑', order_text: '찬양' };
  const none = { recorded: 0, unrecorded: [1, 2] };
  assert.equal(serviceStatus(sv, none, T)[1], '준비 완료');
  assert.equal(serviceStatus({ ...sv, sermon_title: '' }, none, T)[1], '준비 중');
  assert.equal(serviceStatus({ date: '2026-12-27' }, none, T)[1], '진행 예정');
  assert.equal(serviceStatus({ ...sv, date: '2026-11-29' }, none, T)[1], '출석 기록 필요');
  assert.equal(serviceStatus({ ...sv, date: '2026-11-29' }, { recorded: 1, unrecorded: [2] }, T)[1], '출석 기록 중');
  assert.equal(serviceStatus({ ...sv, date: '2026-11-29' }, { recorded: 2, unrecorded: [] }, T)[1], '기록 완료');
  assert.equal(serviceStatus({ ...sv, cancelled: true }, none, T)[1], '예배 취소');
});
