import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { weekService, attendanceOf, students, birthdayIn, queue, flush, kstDay } from '../public/teacher/logic.js';
import { cleanRecord } from '../public/js/teachershare.js';

const packet = {
  students: [{ id: 1, name: '가', birthday: '' }, { id: 2, name: '나', birthday: '12-09' }, { id: 3, name: '다', birthday: '' }],
  services: [{ id: 10, date: '2026-11-22', attendance: { 1: false, 3: true } }, { id: 11, date: '2026-11-29', attendance: { 1: false, 3: false } }, { id: 12, date: '2026-12-06', attendance: {} }],
  notices: [],
};
const att = (sid, pid, present) => ({ kind: 'attendance', data: { service_id: sid, person_id: pid, present } });

test('이번 주 예배와 챙길 아이', () => {
  assert.equal(weekService(packet, '2026-12-05').id, 12); assert.equal(weekService(packet, '2026-12-20').id, 12); assert.equal(weekService({ services: [] }, '2026-12-05'), null);
  const list = students(packet, [], [], '2026-12-05');
  assert.deepEqual(list.map(s => [s.id, s.absent, !!s.birth]), [[1, 2, false], [2, 0, true], [3, 0, false]]);
  assert.equal(birthdayIn('01-02', '2026-12-30').date, '2027-01-02'); assert.equal(birthdayIn('06-01', '2026-12-05'), null);
  assert.equal(kstDay(Date.parse('2026-12-05T20:00:00Z')), '2026-12-06');
});

test('출석 겹쳐 보기: 받지 않은 내 기록과 보낼 기록이 위에 온다', () => {
  const sent = [{ ...att(11, 1, true), received: false }, { ...att(11, 3, true), received: true }];
  assert.deepEqual(attendanceOf(11, packet, sent, []), { 1: true, 3: false });
  assert.deepEqual(attendanceOf(11, packet, sent, [att(11, 1, false)]), { 1: false, 3: false });
});

test('보낼 기록함: 출석은 마지막 입력만, 실패하면 남고, 빠진 학생은 뺀다', async () => {
  const box = queue([], [att(12, 1, true), att(12, 1, false), att(12, 99, true), { kind: 'report', key: 'report-0001', data: { date: '2026-12-05', text: '보고' } }]);
  assert.equal(box.length, 3);
  const failed = await flush(box, packet, async () => { throw new Error('offline'); }); assert.equal(failed.left.length, 2); assert.equal(failed.dropped, 1); assert.ok(failed.error);
  const got = []; const ok = await flush(failed.left, packet, async r => got.push(...r)); assert.equal(ok.left.length, 0); assert.equal(ok.sent, 2);
  for (const r of got) cleanRecord(r, packet, m => { throw new Error(m); }); // 서버가 받는 모양
});

test('교사 화면: 인라인 스크립트가 없고, Pro의 첫 화면 저장본과 섞이지 않는다', () => {
  const read = f => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(read('teacher/index.html')));
  assert.ok(read('sw.js').includes("new Request('teacher/index.html')"));
  const list = JSON.parse(read('precache.json')); for (const f of ['teacher/index.html', 'teacher/teacher.js', 'teacher/logic.js', 'teacher/teacher.css']) assert.ok(list.includes(f), f);
});
