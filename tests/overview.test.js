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
  assert.deepEqual([rows[0].last.present, rows[0].last.rate, rows[0].delta, rows[0].people], [1, 50, -1, 2]);
  assert.equal(rows[1].last, null); assert.equal(rows[1].delta, null);
  const q = person(s, '다', b, 2001); s.setAttendance(z, q, false);
  rows = OV.deptRows(s, T); assert.equal(rows[1].last.present, 0); assert.equal(rows[1].last.rate, 0);
  const n = rows.length; s.addDept('새부서', 'adult'); assert.equal(OV.deptRows(s, T).length, n + 1);
});

test('여러 부서에 등록한 같은 사람은 한 번만 센다(이름+생년), 생년이 다르면 따로', () => {
  const s = fresh(); const [a, b] = ids(s); const x = person(s, '김하늘', a, 2001), y = person(s, '김하늘', b, 2001); person(s, '김하늘', b, 1980); person(s, '이름만', a); person(s, '이름만', b);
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
  s.setTaskStatus(k, 'todo'); assert.equal(s.get().tasks.find(x => x.id === k).done_at, undefined);
});

test('교회 공통 일정: 모든 부서 달력에 보이고 저장 검사를 통과, 겹침 표시, 부서 필터', () => {
  const s = fresh(); const [a, b] = ids(s);
  s.saveSchedule({ dept_id: 0, title: '전체 교역자 회의', date: '2026-12-06', time: '11:00' }); service(s, a, '2026-12-06');
  assert.equal(s.calendar(b, '2026-12-06', '2026-12-06').length, 1); assert.equal(s.schedules(b).length, 1);
  validateState(JSON.parse(s.exportJson()));
  const items = OV.calendarItems(s, '2026-12-01', '2026-12-31'); assert.equal(OV.conflicts(items).size, 2);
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
