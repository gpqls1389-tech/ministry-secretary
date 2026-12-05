import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, validateState } from '../public/js/store.js';
import { buildPacket, syncTeacher, classNames } from '../public/js/teacherlink.js';
import { call, envOf, signup } from './_community_util.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const TODAY = '2026-12-05';
function world() {
  const store = createStore(mem(), () => TODAY);
  const dept = store.depts()[0];
  const kid = store.addPerson({ name: '시험아이', kind: 'child', dept_id: dept.id, class_name: '시험반', info: { birth: '2017-03-02', guardian_phone: '010-1234-5678' } });
  store.saveService({ dept_id: dept.id, date: '2026-12-06', title: '시험예배', time: '09:00' });
  const sid = store.services(dept.id).find(s => s.title === '시험예배').id;
  return { store, dept, kid, sid };
}
const rec = (w, present, extra = {}) => ({ id: 1, rev: 1, teacher: '이 교사', dept: w.dept.name, className: '시험반', kind: 'attendance', at: 1, data: { service_id: w.sid, date: '2026-12-06', person_id: w.kid, name: '시험아이', present }, ...extra });

test('반 자료: 이름·생일 월일만 담고 연락처는 빠진다', () => {
  const w = world(); const p = buildPacket(w.store, { dept: w.dept.name, className: '시험반' }, TODAY);
  assert.deepEqual(p.students, [{ id: w.kid, name: '시험아이', birthday: '03-02' }]);
  assert.ok(p.services.some(s => s.id === w.sid)); assert.ok(!JSON.stringify(p).includes('010-1234'));
  assert.ok(classNames(w.store, w.dept.id).includes('시험반'));
  assert.equal(buildPacket(w.store, { dept: '없는부서', className: '시험반' }, TODAY), null);
});

test('출석 반영: 교역자 값은 덮어쓰지 않고, 명단이 어긋나면 보류한다', () => {
  const w = world(); const present = () => w.store.attendanceOf(w.sid).get(w.kid).present;
  assert.equal(w.store.applyTeacherRecords([rec(w, true)]).attendance, 1); assert.equal(w.store.attendanceOf(w.sid).get(w.kid).by, '이 교사');
  assert.equal(w.store.applyTeacherRecords([rec(w, false, { rev: 2 })]).attendance, 1); assert.equal(present(), false);
  w.store.setAttendance(w.sid, w.kid, true);
  assert.equal(w.store.applyTeacherRecords([rec(w, false, { rev: 3 })]).held, 1); assert.equal(present(), true);
  assert.equal(w.store.applyTeacherRecords([rec(w, false, { rev: 3 })]).held, 0, '같은 기록은 다시 쌓지 않는다');
  w.store.resolveTeacherRecord(w.store.teacherBox()[0].id, 'use'); assert.equal(present(), false); assert.equal(w.store.teacherBox().length, 0);
  w.store.applyTeacherRecords([rec(w, true, { id: 2, data: { ...rec(w, true).data, name: '다른이름' } })]); assert.equal(w.store.teacherBox()[0].status, 'mismatch'); assert.equal(present(), false);
  validateState(w.store.get());
});

test('새 친구는 확인 뒤에만 명단에 들어간다', () => {
  const w = world(); const n = w.store.people({ deptId: w.dept.id }).length;
  w.store.applyTeacherRecords([rec(w, true, { id: 5, kind: 'newfriend', data: { name: '새친구', memo: '' } })]); assert.equal(w.store.people({ deptId: w.dept.id }).length, n);
  const id = w.store.teacherBox()[0].id; w.store.resolveTeacherRecord(id, 'add'); assert.equal(w.store.people({ deptId: w.dept.id }).length, n + 1);
  assert.throws(() => w.store.resolveTeacherRecord(id, 'add'));
});

test('동기화: 서버 저장이 확인돼야 받음을 알리고, 바뀐 반 자료만 올린다', async () => {
  const w = world(); const env = envOf({ TEACHER_ENABLED: '1' });
  const pastor = await signup(env, 'pastor@church.kr'); const teacher = await signup(env, 'teacher@church.kr');
  const T = async (method, path, cookie, body) => { const r = await call(env, method, '/api/teacher' + path, { cookie, body }); if (r.status >= 400) throw new Error(r.json.error); return r.json; };
  const api = { links: () => T('GET', '/links', pastor), inbox: () => T('GET', '/inbox', pastor), ack: items => T('POST', '/inbox/ack', pastor, { items }), packet: (id, p) => T('PUT', `/links/${id}/packet`, pastor, p) };
  assert.equal((await call(env, 'GET', '/api/me', { cookie: pastor })).json.teacher, true);
  const { code } = await T('POST', '/invites', pastor, { name: '이 교사', dept: w.dept.name, className: '시험반' }); await T('POST', '/accept', teacher, { code });
  const id = (await api.links()).items[0].id; await T('POST', `/links/${id}/approve`, pastor, {});
  const sent = new Map(); const run = ok => syncTeacher({ api, store: w.store, saved: async () => ok, sent, today: TODAY });
  assert.equal((await run(true)).shared, 1); assert.equal((await run(true)).shared, 0);
  await T('POST', `/classes/${id}/records`, teacher, { records: [{ kind: 'attendance', data: { service_id: w.sid, person_id: w.kid, present: true } }] });
  assert.equal((await run(false)).unsaved, true); assert.equal((await api.inbox()).items.length, 1);
  assert.equal((await run(true)).shared, 1); assert.equal((await api.inbox()).items.length, 0);
});
