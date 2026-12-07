import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, packAttendance, unpackAttendance, validateState, KEY } from '../public/js/store.js';

const mk = (init) => { const m = new Map(init ? [[KEY, init]] : []); const st = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; return { m, st, store: createStore(st, () => '2026-12-05') }; };

test('출석 압축: 저장은 배열, 메모리는 객체, 다시 열어도 같다', () => {
  const { m, store } = mk();
  const dept = store.depts()[0]; const kids = [1, 2, 3].map(i => store.addPerson({ name: '학생' + i, kind: 'child', dept_id: dept.id, class_name: '1반' }));
  store.saveService({ dept_id: dept.id, date: '2026-12-06', title: '주일', time: '09:00' });
  const sid = store.services(dept.id).find(s => s.date === '2026-12-06').id;
  store.setAttendanceBulk(sid, kids, true); store.setAttendance(sid, kids[1], false);
  const raw = JSON.parse(m.get(KEY)); assert.ok(raw.attendance.every(Array.isArray));
  const mem = store.get().attendance; assert.ok(mem.every(a => !Array.isArray(a) && typeof a.present === 'boolean'));
  const again = mk(m.get(KEY)).store.get(); assert.deepEqual(again.attendance, mem);
  assert.deepEqual(JSON.parse(store.exportJson()).attendance, mem); // 내보내기는 풀어서
});

test('출석 압축: 교사 표시·낯선 모양·잘못된 줄', () => {
  const rows = [{ service_id: 1, person_id: 2, present: true, class_at: '2반', dept_at: 3, t: 1 }, { service_id: 1, person_id: 3, present: false, class_at: '', dept_at: 3 }, { service_id: 1, person_id: 4, present: true, extra: 'x' }];
  const p = packAttendance(rows); assert.deepEqual(p[0], [1, 2, 3, '2반', 3]); assert.deepEqual(p[1], [1, 3, 0, '', 3]); assert.equal(p[2], rows[2]);
  const j = { attendance: structuredClone(p) }; unpackAttendance(j); assert.deepEqual(j.attendance, rows);
  unpackAttendance(j); assert.deepEqual(j.attendance, rows); // 두 번 풀어도 같다
  const bad = { attendance: [[1, 2, 9, 'x', 3], [1, 2]] }; unpackAttendance(bad); assert.ok(bad.attendance.every(Array.isArray));
});

test('출석 압축: 서버 검사(validateState)는 압축본과 풀린 본 모두 받고, 깨진 줄은 거부', () => {
  const { m, store } = mk(); const j = JSON.parse(m.get(KEY));
  const exp = JSON.parse(store.exportJson()); validateState(exp); validateState(j);
  j.attendance.push([999999, 1, 1, '', 1]); assert.throws(() => validateState(j), /출석/);
  const j2 = JSON.parse(m.get(KEY)); j2.attendance.push([1, 2]); assert.throws(() => validateState(j2), /출석/);
});

test('출석 압축: 100명 3년이 한도의 1/3 아래', () => {
  const { m, store } = mk(); const dept = store.depts()[0];
  const kids = Array.from({ length: 100 }, (_, i) => store.addPerson({ name: '학생' + String(i).padStart(3, '0'), kind: 'child', dept_id: dept.id, class_name: `${1 + i % 6}반` }));
  let d = new Date('2026-01-04T00:00:00Z');
  for (let w = 0; w < 156; w++) { const date = d.toISOString().slice(0, 10); d = new Date(d.getTime() + 7 * 864e5); store.saveService({ dept_id: dept.id, date, title: '주일예배', time: '09:00' }); store.setAttendanceBulk(store.services(dept.id).find(s => s.date === date).id, kids, true); }
  assert.ok(m.get(KEY).length < 500_000, String(m.get(KEY).length));
  assert.equal(mk(m.get(KEY)).store.get().attendance.length, store.get().attendance.length);
});
