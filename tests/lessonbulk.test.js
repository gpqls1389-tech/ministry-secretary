import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../public/js/store.js';

const mk = (today = '2027-01-01') => { const m = new Map(); const s = createStore({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }, () => today); s.startEmpty(); return s; };
const setup = (s, n = 20) => {
  const dept = s.depts()[0].id;
  const cid = s.saveCurriculum({ name: '시험 교재', dept_id: dept, years: 1, lessons: Array.from({ length: n }, (_, i) => ({ year: 1, no: i + 1, title: `제${i + 1}과 제목` })) });
  return { dept, cid, lessons: s.curriculum(cid).lessons };
};
const svc = (s, dept, date, extra = {}) => s.saveService({ dept_id: dept, title: '주일예배', date, kind: 'regular', ...extra });
const lessonOn = (s, dept, date) => { const x = s.get().services.find(v => v.dept_id === dept && v.date === date && v.kind === 'regular'); return x && x.lesson ? x.lesson.no : x && x.lesson_hold ? 'hold' : null; };
const base = (cid, dept, over) => ({ dept_id: dept, cid, year: 1, pick: 'basic', fill: 'yes', ...over });

test('3/7·3/14에 3·4과, 3/21 연합예배 제외, 3/28 특별 공과 고정 → 4/4에 5과', () => {
  const s = mk(); const { dept, cid, lessons } = setup(s);
  svc(s, dept, '2027-03-21', { kind: 'special', title: '연합예배' });
  const dates = ['2027-03-07', '2027-03-14', '2027-03-21', '2027-03-28', '2027-04-04'];
  const o = base(cid, dept, { dates, lessons: lessons.filter(l => l.no >= 3 && l.no <= 16), pins: { '2027-03-28': { custom: '부활절 특별 공과' } } });
  const p = s.bulkLessonPreview(o);
  assert.deepEqual(p.rows.map(r => r.status), ['new', 'new', 'event', 'special', 'new']);
  assert.deepEqual(p.rows.map(r => r.text), ['3과 · 제3과 제목', '4과 · 제4과 제목', '', '부활절 특별 공과', '5과 · 제5과 제목']);
  assert.equal(p.unusedLessons.length, 11); // 6~16과
  const r = s.applyBulkLessons(o, p.sig); assert.equal(r.assigned, 4);
  assert.deepEqual(dates.map(d => lessonOn(s, dept, d)), [3, 4, null, 0, 5]);
  assert.equal(s.get().services.find(x => x.date === '2027-03-28').lesson.cname, '특별 공과');
});

test('날짜 3개와 개별 회차 3·5·8과: 고른 회차만 순서대로', () => {
  const s = mk(); const { dept, cid, lessons } = setup(s);
  const o = base(cid, dept, { dates: ['2027-03-07', '2027-03-14', '2027-03-21'], lessons: lessons.filter(l => [3, 5, 8].includes(l.no)) });
  const p = s.bulkLessonPreview(o); s.applyBulkLessons(o, p.sig);
  assert.deepEqual(['2027-03-07', '2027-03-14', '2027-03-21'].map(d => lessonOn(s, dept, d)), [3, 5, 8]);
});

test('회차를 고정하면 자동 목록에서 빠져 중복되지 않는다', () => {
  const s = mk(); const { dept, cid, lessons } = setup(s);
  const o = base(cid, dept, { dates: ['2027-03-07', '2027-03-14', '2027-03-21'], lessons: lessons.filter(l => l.no >= 3 && l.no <= 6), pins: { '2027-03-14': { no: 3 } } });
  const p = s.bulkLessonPreview(o);
  assert.deepEqual(p.rows.map(r => [r.status, r.text.split(' ')[0]]), [['new', '4과'], ['pin', '3과'], ['new', '5과']]);
  assert.deepEqual(p.unusedLessons.map(l => l.no), [6]);
});

test('날짜와 공과 개수가 달라도 배치 가능한 것만 적용하고 남은 쪽을 알려 준다', () => {
  const s = mk(); const { dept, cid, lessons } = setup(s);
  const more = base(cid, dept, { dates: ['2027-03-07', '2027-03-14', '2027-03-21', '2027-03-28'], lessons: lessons.slice(0, 2) });
  const p1 = s.bulkLessonPreview(more); assert.deepEqual(p1.noLessonDates, ['2027-03-21', '2027-03-28']); assert.equal(p1.rows[2].status, 'none');
  assert.equal(s.applyBulkLessons(more, p1.sig).assigned, 2);
  const s2 = mk(); const x = setup(s2);
  const fewer = base(x.cid, x.dept, { dates: ['2027-03-07'], lessons: x.lessons.slice(0, 3) }); const p2 = s2.bulkLessonPreview(fewer);
  assert.deepEqual(p2.unusedLessons.map(l => l.no), [2, 3]);
});

test('기존 공과는 유지하고 건너뛴 날짜는 진도를 넘기지 않는다. 고르면 교체, 진행한 공과는 보호', () => {
  const s = mk('2027-03-10'); const { dept, cid, lessons } = setup(s);
  const old = base(cid, dept, { dates: ['2027-03-07', '2027-03-14'], lessons: lessons.slice(9, 11) }); // 10·11과를 먼저 넣는다(3/7은 이미 지난 날)
  const s0 = mk('2027-01-01'); const y = setup(s0); s0.applyBulkLessons({ ...old, cid: y.cid, dept_id: y.dept }, s0.bulkLessonPreview({ ...old, cid: y.cid, dept_id: y.dept }).sig);
  // 오늘이 3/10인 저장소에서 같은 상황을 만든다
  svc(s, dept, '2027-03-07'); svc(s, dept, '2027-03-14');
  const first = base(cid, dept, { dates: ['2027-03-07', '2027-03-14'], lessons: lessons.slice(9, 11) }); s.applyBulkLessons(first, s.bulkLessonPreview(first).sig);
  const o = base(cid, dept, { dates: ['2027-03-07', '2027-03-14', '2027-03-21'], lessons: lessons.slice(0, 3) });
  const p = s.bulkLessonPreview(o);
  assert.deepEqual(p.rows.map(r => r.status), ['done', 'keep', 'new']); assert.equal(p.rows[2].text.split(' ')[0], '1과');
  const q = s.bulkLessonPreview({ ...o, replace: ['2027-03-07', '2027-03-14'] });
  assert.deepEqual(q.rows.map(r => r.status), ['done', 'replace', 'new']); assert.equal(q.rows[1].existing.split(' ')[0], '11과'); assert.equal(q.rows[1].text.split(' ')[0], '1과');
  s.applyBulkLessons({ ...o, replace: ['2027-03-07', '2027-03-14'] }, q.sig);
  assert.deepEqual(['2027-03-07', '2027-03-14', '2027-03-21'].map(d => lessonOn(s, dept, d)), [10, 1, 2]);
});

test('쉬는 날은 기본 제외, 직접 고르면 포함. 행사 일정도 이름과 함께 제외', () => {
  const s = mk(); const { dept, cid, lessons } = setup(s);
  svc(s, dept, '2027-03-14'); s.get().services.find(x => x.date === '2027-03-14').lesson_hold = true;
  s.saveEvent({ dept_id: dept, title: '봄 수련회', start_date: '2027-03-19', end_date: '2027-03-21' });
  const o = base(cid, dept, { dates: ['2027-03-07', '2027-03-14', '2027-03-21'], lessons });
  const p = s.bulkLessonPreview(o);
  assert.deepEqual(p.rows.map(r => r.status), ['new', 'hold', 'event']); assert.deepEqual(p.rows[2].names, ['봄 수련회']);
  const q = s.bulkLessonPreview({ ...o, included: ['2027-03-14', '2027-03-21'] });
  assert.deepEqual(q.rows.map(r => r.status), ['new', 'new', 'new']);
  const r = s.bulkLessonPreview({ ...o, excluded: ['2027-03-07'] }); assert.equal(r.rows[0].status, 'off'); assert.equal(r.rows[1].status, 'hold');
});

test('미리본 뒤에 다른 사람이 계획을 고치면 적용을 막는다. 같은 미리보기로 두 번 적용해도 중복되지 않는다', () => {
  const s = mk(); const { dept, cid, lessons } = setup(s);
  const o = base(cid, dept, { dates: ['2027-03-07', '2027-03-14'], lessons }); const p = s.bulkLessonPreview(o);
  svc(s, dept, '2027-03-14', { title: '다른 사람이 만든 예배' }); // 계획이 바뀜
  assert.throws(() => s.applyBulkLessons(o, p.sig), /다시 확인/);
  assert.equal(s.get().services.filter(x => x.date === '2027-03-07').length, 0); // 아무것도 반영되지 않음
  const p2 = s.bulkLessonPreview(o); s.applyBulkLessons(o, p2.sig);
  assert.throws(() => s.applyBulkLessons(o, p2.sig), /다시 확인/);
  assert.equal(s.get().services.filter(x => x.date === '2027-03-07').length, 1);
});

const planned = () => { // 3/7~4/11 주일마다 1~6과, 3/21은 쉼, 3/28은 특별 공과
  const s = mk(); const { dept, cid, lessons } = setup(s);
  const dates = ['2027-03-07', '2027-03-14', '2027-03-21', '2027-03-28', '2027-04-04', '2027-04-11', '2027-04-18'];
  svc(s, dept, '2027-03-21'); s.get().services.find(x => x.date === '2027-03-21').lesson_hold = true;
  const o = base(cid, dept, { dates: dates.filter(d => d !== '2027-03-21'), lessons: lessons.slice(0, 5), pins: { '2027-03-28': { custom: '특별 공과' } } });
  s.applyBulkLessons(o, s.bulkLessonPreview(o).sig); return { s, dept, dates };
};

test('이번 회차 건너뛰기: 그 날만 비고 뒤는 그대로', () => {
  const { s, dept, dates } = planned();
  assert.deepEqual(dates.map(d => lessonOn(s, dept, d)), [1, 2, 'hold', 0, 3, 4, 5]);
  s.skipLesson(s.get().services.find(x => x.date === '2027-03-14').id);
  assert.deepEqual(dates.map(d => lessonOn(s, dept, d)), [1, null, 'hold', 0, 3, 4, 5]);
});

test('다음 예배로 미루기: 쉬는 날·특별 공과 날을 건너뛰며 뒤의 공과가 한 칸씩 밀린다', () => {
  const { s, dept, dates } = planned(); const id = s.get().services.find(x => x.date === '2027-03-14').id;
  const p = s.postponePreview(id);
  assert.deepEqual(p.changes.map(c => [c.from, c.to]), [['2027-03-14', '2027-04-04'], ['2027-04-04', '2027-04-11'], ['2027-04-11', '2027-04-18'], ['2027-04-18', '2027-04-25']]);
  assert.deepEqual(p.created, ['2027-04-25']); assert.equal(p.lastChange.text.split(' ')[0], '5과');
  const r = s.postponeLesson(id, p.sig); assert.equal(r.moved, 4);
  assert.deepEqual([...dates, '2027-04-25'].map(d => lessonOn(s, dept, d)), [1, 'hold', 'hold', 0, 2, 3, 4, 5]);
});

test('진행한 공과는 건너뛰기·미루기로 바꿀 수 없다', () => {
  const s = mk('2027-03-10'); const { dept, cid, lessons } = setup(s);
  svc(s, dept, '2027-03-07'); const o = base(cid, dept, { dates: ['2027-03-07'], lessons }); s.applyBulkLessons(o, s.bulkLessonPreview(o).sig);
  const id = s.get().services.find(x => x.date === '2027-03-07').id;
  assert.throws(() => s.skipLesson(id), /진행한/); assert.throws(() => s.postponePreview(id), /진행한/);
});
