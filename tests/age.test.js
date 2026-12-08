import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../public/js/store.js';
import { ageFromYear, yearFromAge } from '../public/js/people.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };

test('나이와 출생연도를 오간다', () => {
  assert.equal(yearFromAge('9', '2026-12-08'), 2017);
  assert.equal(yearFromAge('9세', '2026-12-08'), 2017);
  assert.equal(yearFromAge(0, '2026-12-08'), 2026);
  assert.equal(yearFromAge('2016', '2026-12-08'), 2016); // 예전 양식
  assert.equal(yearFromAge('', '2026-12-08'), null);
  assert.ok(Number.isNaN(yearFromAge('아홉', '2026-12-08')));
  assert.equal(ageFromYear(2017, '2027-01-01'), 10);
  assert.equal(ageFromYear(null, '2027-01-01'), '');
});

test('한꺼번에 등록할 때 나이를 출생연도로 저장한다', () => {
  const s = createStore(mem(), () => '2026-12-08');
  const plan = s.planPeopleImport([{ name: '새나이', birth_year: '8' }], 1);
  assert.equal(plan.errors.length, 0); assert.equal(plan.ok[0].birth_year, 2018);
});
