import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../public/js/store.js';
import { MAX_CURRICULA, MAX_LESSONS, FIELD_MAX } from '../public/js/curriculum.js';
import { GOSPEL_DATA } from '../public/js/gospel-data.js';
import { GOSPEL_LINES, GOSPEL_VOLUMES, buildGospel, gospelDept, gospelSources } from '../public/js/gospel.js';

const mk = () => { const m = new Map(); const s = createStore({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }); s.startEmpty(); return s; };
const ALL = GOSPEL_VOLUMES.map(v => v.code); const LINES = GOSPEL_LINES.map(l => l.key);

test('가스펠 목차 자료: 12권 × 5개 연령이 모두 있고 권마다 11~13과, 제목이 잘리지 않는다', () => {
  for (const v of ALL) for (const k of LINES) {
    const titles = GOSPEL_DATA[v][k].units.flatMap(u => u[1]);
    assert.ok(titles.length >= 11 && titles.length <= 13, `${v}${k} ${titles.length}`);
    for (const t of titles) assert.ok(t && t.length <= FIELD_MAX.title && !/_ ?\d+$|DVD|부록/.test(t), `${v}${k} ${t}`);
    for (const [u] of GOSPEL_DATA[v][k].units) assert.ok(u, `${v}${k} 단원 이름`);
  }
});

test('교재 만들기: 12권은 3년, 과 번호는 해마다 1부터, 성경 본문은 지어내지 않고 비운다', () => {
  for (const k of LINES) {
    const c = buildGospel(k, ALL); assert.equal(c.years, 3); assert.ok(c.lessons.length <= MAX_LESSONS && c.note.length <= 400 && c.source.length <= 400);
    for (let y = 1; y <= 3; y++) { const r = c.lessons.filter(l => l.year === y); assert.deepEqual(r.map(l => l.no), r.map((_, i) => i + 1)); }
    assert.ok(c.lessons.every(l => l.scripture === '' && l.note.length <= FIELD_MAX.note));
    assert.equal(gospelSources(c).length, 12); assert.ok(gospelSources(c).every(s => s.url.startsWith('https://')));
  }
  const one = buildGospel('CH', ['OT01']); assert.equal(one.years, 1); assert.equal(one.lessons[0].title, '하나님이 세상을 창조하셨어요'); assert.match(one.name, /유치부 \(구약1\)/);
  assert.match(buildGospel('ST', ['OT01', 'OT03']).name, /구약1~구약3 중 2권/);
  assert.equal(buildGospel('CH', []), null); assert.deepEqual(gospelSources({ source: '', lessons: [] }), []);
});

test('넣기: 유치부 부서를 새로 만들고, 있던 교재·부서·기록은 그대로 둔다', () => {
  const s = mk(); const mine = s.saveCurriculum({ name: '우리 교회 교재', years: 1, lessons: [{ year: 1, no: 1, title: '내 과' }] });
  const before = JSON.stringify(s.curriculum(mine)); const depts = s.depts().map(d => d.id);
  const picks = LINES.map(line => ({ line, dept_id: gospelDept(line, s.depts()) })); assert.equal(picks[0].dept_id, 'new');
  const res = s.addGospel(picks, ALL); assert.equal(res.length, 5); assert.equal(JSON.stringify(s.curriculum(mine)), before);
  const t = s.depts().find(d => d.name === '유치부'); assert.equal(t.kind, 'toddler'); assert.equal(res[0].dept_id, t.id); assert.ok(depts.every(id => s.depts().some(d => d.id === id)));
  assert.deepEqual(res.map(r => s.dept(r.dept_id).name), ['유치부', '아동부', '아동부', '중고등부', '청년부']);
  const again = s.addGospel([{ line: 'CH', dept_id: 'new' }], ALL); assert.equal(again[0].dept_id, t.id); assert.match(again[0].name, / 2$/);
  const r = s.applyCurriculum({ cid: res[0].id, dept_id: t.id, year: 1, start: '2027-01-03', until: '2027-12-31', create: 'yes', fill: 'yes' }); assert.ok(r.assigned > 40 && r.leftover === 0);
});

test('넣기 실패: 교재 수 한도를 넘으면 부서도 교재도 늘지 않는다', () => {
  const s = mk(); for (let i = 0; i < MAX_CURRICULA - 1; i++) s.saveCurriculum({ name: `교재${i}`, years: 1, lessons: [] });
  const n = s.depts().length;
  assert.throws(() => s.addGospel([{ line: 'CH', dept_id: 'new' }, { line: 'ST', dept_id: 0 }], ['OT01']), /30개까지/);
  assert.throws(() => s.addGospel([{ line: 'CH', dept_id: 'new' }, { line: 'ST', dept_id: 999999 }], ['OT01']), /30개까지/);
  assert.equal(s.depts().length, n); assert.equal(s.curricula().length, MAX_CURRICULA - 1);
  s.deleteCurriculum(s.curricula()[0].id);
  assert.throws(() => s.addGospel([{ line: 'CH', dept_id: 'new' }, { line: 'ST', dept_id: 999999 }], ['OT01']), /30개까지|부서/);
  assert.equal(s.depts().length, n); assert.equal(s.curricula().length, MAX_CURRICULA - 2);
});

test('교재 과 편집: 입력 칸을 모두 모아 저장한다(하나만 고르는 함수를 쓰지 않는다)', async () => {
  const app = (await import('node:fs')).readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("$$('[data-lf]').forEach"));
});

test('공과 배치 현황: 고른 주일의 공과·공과 쉼만 한꺼번에 빼고, 예배와 다른 주일은 그대로 둔다', () => {
  const s = mk(); const d = s.depts()[0].id; const c = s.saveCurriculum({ name: '시험 교재', dept_id: d, years: 1, lessons: Array.from({ length: 6 }, (_, i) => ({ year: 1, no: i + 1, title: `과${i + 1}` })) });
  s.applyCurriculum({ cid: c, dept_id: d, year: 1, start: '2027-01-03', until: '2027-02-07', create: 'yes', fill: 'yes' });
  const plan = s.lessonPlan(d, '2027-01-01', '2027-03-01'); assert.equal(plan.length, 6);
  const ids = plan.slice(0, 3).map(x => x.id); assert.equal(s.clearServiceLessons([...ids, ...ids, 999999]), 3);
  const after = s.lessonPlan(d, '2027-01-01', '2027-03-01'); assert.equal(after.length, 3); assert.ok(ids.every(id => s.service(id)));
  assert.equal(s.clearServiceLessons(ids), 0); assert.equal(s.clearServiceLessons([]), 0);
});
