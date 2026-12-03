// MB12.44: 명단의 생일이 해마다 달력에 표시된다
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../public/js/store.js';
import { birthdayDate, parseBirth } from '../public/js/people.js';
import { calendarItems, conflicts } from '../public/js/overview.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('[생일] 그 해 날짜와 파일 표기', () => {
  assert.equal(birthdayDate('2016-02-29', 2027), '2027-02-28'); assert.equal(birthdayDate('2016-02-29', 2028), '2028-02-29'); assert.equal(birthdayDate('', 2027), '');
  assert.equal(parseBirth('2018.3.5.'), '2018-03-05'); assert.equal(parseBirth('20180305'), '2018-03-05'); assert.equal(parseBirth(' '), ''); assert.equal(parseBirth('2018-02-30'), null); assert.equal(parseBirth('3월 5일'), null);
});
test('[생일] 명단에 넣은 생일은 해마다 달력에 나오고, 명단에서 빠지면 사라진다', () => {
  const s = createStore(mem()); const d = s.depts()[0].id;
  const id = s.addPerson({ name: '생일이', kind: 'child', dept_id: d, info: { birth: '2018-12-09' } });
  assert.equal(s.person(id).birth_year, 2018);
  const on = (y, o = { birthdays: true }) => s.calendar(d, `${y}-12-01`, `${y}-12-31`, o).filter(i => i.type === 'birthday' && i.id === id);
  assert.deepEqual(on(2026).map(i => [i.date, i.title]), [['2026-12-09', '생일이 생일']]); assert.equal(on(2027)[0].date, '2027-12-09'); assert.equal(on(2017).length, 0, '태어나기 전');
  assert.equal(on(2026, {}).length, 0, '요청한 화면에서만');
  const other = s.depts()[1].id; assert.ok(!s.calendar(other, '2026-12-01', '2026-12-31', { birthdays: true }).some(i => i.type === 'birthday' && i.id === id));
  const items = calendarItems(s, '2026-12-09', '2026-12-09'); assert.ok(items.some(i => i.type === 'birthday' && i.id === id));
  assert.ok(conflicts(items).pairs.every(p => p.a.type !== 'birthday' && p.b.type !== 'birthday'));
  s.setPersonStatus(id, 'graduated'); assert.equal(on(2026).length, 0);
});
test('[생일] 명단 한꺼번에 등록에서 생일 칸을 읽는다', () => {
  const s = createStore(mem()); const d = s.depts()[0].id;
  const plan = s.planPeopleImport([{ line: 2, name: '가', birth: '2017/1/2' }, { line: 3, name: '나', birth: '어제' }], d);
  assert.equal(plan.ok.length, 1); assert.equal(plan.errors.length, 1); assert.equal(plan.ok[0].birth_year, 2017);
  s.addPeopleBulk(plan.ok); assert.equal(s.people({ deptId: d }).find(p => p.name === '가').info.birth, '2017-01-02');
});
