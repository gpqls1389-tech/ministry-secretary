import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, validateState } from '../public/js/store.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const mk = () => createStore(mem(), () => '2026-11-10');
const byName = (st, n) => st.depts().find(d => d.name === n);

function setup() {
  const st = mk(); st.get();
  const teen = byName(st, '중고등부').id, youth = byName(st, '청년부').id;
  const a = st.addPerson({ name: '가', kind: 'teen', dept_id: teen }); const b = st.addPerson({ name: '나', kind: 'youth', dept_id: youth });
  const both = st.addPerson({ name: '다', kind: 'teen', dept_id: teen }); const both2 = st.addMembership(both, youth);
  const sv = st.saveService({ dept_id: teen, title: '지난 예배', date: '2026-11-01' }); st.setAttendance(sv, a, true);
  st.saveBudget(teen, 2026, '합침시험', 1000); st.saveBudget(youth, 2026, '합침시험', 500);
  st.savePlan(teen, 2026, '목표1', { 1: '새해' }); st.savePlan(youth, 2026, '목표2', { 1: '비전', 2: '쉼' });
  st.saveEvent({ dept_id: youth, title: '수련회', start_date: '2026-12-01', end_date: '2026-12-02' });
  return { st, teen, youth, a, b, both, both2, sv };
}

test('두 부서를 새 이름으로 합치면 기록이 옮겨지고 데이터 검사를 통과한다', () => {
  const { st, teen, youth, both, both2, sv } = setup(); const count = st.get().depts.length; const people = st.get().people.length;
  const plain = st.saveService({ dept_id: teen, title: '기록 없는 지난 예배', date: '2026-10-25' }); const was = [st.serviceStat(sv).enrolled.size, st.serviceStat(plain).enrolled.size];
  const r = st.mergeDepts(teen, youth, '청소년청년부', 'youth'); const S = st.get();
  validateState(S); assert.equal(r.id, teen); assert.equal(r.joined, 1); assert.equal(S.depts.length, count - 1);
  assert.equal(st.dept(teen).name, '청소년청년부'); assert.equal(st.dept(teen).kind, 'youth'); assert.ok(!st.dept(youth));
  assert.equal(S.people.length, people - 1); assert.ok(S.people.some(p => p.id === both) && !S.people.some(p => p.id === both2));
  assert.ok(S.events.some(e => e.title === '수련회' && e.dept_id === teen) && S.events.every(e => e.dept_id !== youth));
  assert.equal(S.budgets.filter(x => x.category === '합침시험').length, 1); assert.equal(S.budgets.find(x => x.category === '합침시험').amount, 1500);
  const p = st.plan(teen, 2026); assert.match(p.goal, /목표1[\s\S]*목표2/); assert.equal(p.themes[1], '새해 / 비전'); assert.equal(p.themes[2], '쉼');
  assert.deepEqual([st.serviceStat(sv).enrolled.size, st.serviceStat(plain).enrolled.size], was, '지난 예배 재적은 옮겨 온 사람이 더해지지 않는다');
});

test('잘못 고르면 아무것도 바뀌지 않는다', () => {
  const { st, teen, youth } = setup(); const before = JSON.stringify(st.get());
  for (const args of [[teen, teen, '새'], [teen, 9999, '새'], [teen, youth, ''], [teen, youth, '아동부'], [teen, youth, '새', 'nope']]) assert.throws(() => st.mergeDepts(...args));
  assert.equal(JSON.stringify(st.get()), before);
});
