// 업무 흐름(MB12.37): 출석 진입 규칙·현황, 홈 분류, 돌봄 목록, 저장 상태 문구, 메뉴 묶음, 시작 화면
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createStore } from '../public/js/store.js';
import { attendanceTarget, attendanceSummary, splitBriefing, careContacts, dueLabel } from '../public/js/dashboard.js';
import { saveLabel, isBusy } from '../public/js/savestate.js';
import { NAV_GROUPS, NAV_LABEL, TABS, baseOf, tabOf } from '../public/js/nav.js';
import { IC } from '../public/js/icons.js';

const text = p => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const T = '2026-11-10';
const mk = () => { const m = new Map(); let writes = 0; const st = createStore({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { writes++; m.set(k, v); } }, () => T); st.startEmpty(); return Object.assign(st, { writes: () => writes }); };

test('출석 진입: 오늘 예배가 하나면 바로, 여럿이면 고르기, 없으면 날짜 선택', () => {
  const sv = [{ id: 2, date: T, time: '14:00' }, { id: 1, date: T, time: '09:00' }, { id: 3, date: '2026-11-03', time: '09:00' }];
  assert.equal(attendanceTarget(sv, '2026-11-03').type, 'one'); assert.equal(attendanceTarget(sv, '2026-11-03').service.id, 3);
  const many = attendanceTarget(sv, T); assert.equal(many.type, 'many'); assert.deepEqual(many.list.map(s => s.id), [1, 2], '시간 순서');
  assert.equal(attendanceTarget(sv, '2026-11-17').type, 'none');
});

test('출석 현황과 한꺼번에 기록: 한 번만 저장하고, 마감은 이미 기록한 사람을 바꾸지 않는다', () => {
  const s = mk(); const a = s.addPerson({ name: '가', kind: 'child', dept_id: 1 }); const b = s.addPerson({ name: '나', kind: 'child', dept_id: 1 }); const c = s.addPerson({ name: '다', kind: 'child', dept_id: 1 });
  s.startNewcomer(c, T); const id = s.saveService({ dept_id: 1, title: '주일예배', date: T, time: '09:00' });
  s.setAttendance(id, a, true); assert.deepEqual(s.attendanceCount(id), { present: 1, recorded: 1 });
  let sum = attendanceSummary(s.service(id), s.get().people, s.get().attendance); assert.equal(sum.total, 3); assert.equal(sum.unrecorded.length, 2); assert.equal(sum.newTotal, 1);
  const before = s.writes(); assert.equal(s.setAttendanceBulk(id, [a, b, c], false, { onlyUnrecorded: true }), 2); assert.equal(s.writes(), before + 1, '여러 명이어도 한 번 저장');
  assert.deepEqual(s.attendanceCount(id), { present: 1, recorded: 3 }, '색인이 저장 뒤 새로 만들어진다');
  assert.equal(s.setAttendanceBulk(id, [a, b, c], true), 2); assert.deepEqual(s.attendanceCount(id), { present: 3, recorded: 3 });
  sum = attendanceSummary(s.service(id), s.get().people, s.get().attendance); assert.equal(sum.newPresent, 1); assert.equal(sum.absentees.length, 0);
  assert.throws(() => s.setAttendanceBulk(id, [999999], true)); assert.deepEqual(s.attendanceCount(id), { present: 3, recorded: 3 });
  assert.equal(s.attendanceMatrix(1).rows.find(r => r.person.id === a).present, 1);
});

test('홈 분류: 급한 일과 확인할 사역을 나누고, 돌봄은 사람마다 한 줄', () => {
  const r = splitBriefing([{ pri: 1, kind: 'event' }, { pri: 2, kind: 'event' }, { pri: 3, kind: 'service' }, { pri: 4, kind: 'care' }]);
  assert.equal(r.urgent.length, 2); assert.equal(r.check.length, 1);
  const s = mk(); const p = s.addPerson({ name: '라', kind: 'child', dept_id: 1 }); const n = s.addPerson({ name: '마', kind: 'child', dept_id: 2 });
  s.addVisit({ person_id: p, date: '2026-11-01', type: '전화', note: '연락', follow_up: '2026-11-09' });
  s.startNewcomer(n, '2026-10-20');
  const care = careContacts(s, null, T); assert.deepEqual(care.map(x => x.name).sort(), ['라', '마']); assert.equal(care[0].name, '라'); assert.ok(care[0].over && care[0].reason.includes('1일 지남'));
  assert.deepEqual(careContacts(s, 2, T).map(x => x.name), ['마'], '부서 선택을 따른다');
  s.addVisit({ person_id: p, date: '2026-11-09', type: '전화', note: '통화함' }); assert.ok(!careContacts(s, 1, T).some(x => x.name === '라'), '연락을 남기면 목록에서 빠진다');
  assert.deepEqual(dueLabel('2026-11-08', T), ['bad', '2일 지남']); assert.deepEqual(dueLabel(null, T), ['', '기한 없음']);
});

test('저장 상태 문구', () => {
  const t = (status, more = {}) => saveLabel({ mode: 'account', status, ...more }).text;
  assert.equal(t('saving'), '변경 사항 저장 중'); assert.equal(t('saved'), '저장 완료'); assert.equal(t('pending'), '기기에 임시 저장됨'); assert.equal(t('syncing'), '서버와 동기화 중'); assert.equal(t('offline'), '오프라인 · 기기에 저장됨'); assert.equal(t('failed'), '동기화 실패 · 다시 시도');
  assert.ok(saveLabel({ status: 'failed' }).retry && !saveLabel({ status: 'saved' }).retry); assert.ok(isBusy('pending') && isBusy('syncing') && !isBusy('saved'));
  const au = text('js/auth.js'); for (const k of ["set(pendingWrite(v) ? 'pending' : 'saving')", "set('syncing')", 'AUTH.retryNow', 'AUTH.settle']) assert.ok(au.includes(k), k);
});

test('메뉴 묶음과 아래 탭: 모든 화면이 한 번씩, 출석 탭은 출석 시작 화면', () => {
  assert.deepEqual(NAV_GROUPS.map(g => g[0]), ['사역 관리', '교인 관리', '교회 운영', '자료 및 소통', '환경 설정']);
  const all = NAV_GROUPS.flatMap(g => g[1]); assert.equal(new Set(all).size, all.length); assert.deepEqual([...all].sort(), Object.keys(NAV_LABEL).sort());
  assert.deepEqual(TABS.map(x => x[0]), ['home', 'plan', 'checkin', 'services']); for (const [k] of TABS) assert.ok(IC[{ plan: 'calendar', services: 'service' }[k] || k], k);
  assert.equal(tabOf('att'), 'checkin'); assert.equal(baseOf('att'), 'services');
});

test('모든 출석 체크 진입은 #checkin 또는 해당 예배의 출석부', () => {
  const app = text('js/app.js'); const home = text('js/home-view.js');
  assert.ok(app.includes('checkin: vCheckin') && home.includes('data-go="#checkin"') && home.includes('location.replace(`#att/${target.service.id}`)'));
  assert.ok(!/data-go="#services">출석/.test(app + home), '출석 버튼이 예배 목록으로 가지 않는다');
  assert.ok(app.includes('id="attfoot"') && app.includes('attFinish'));
  for (const k of ['오늘의 예배와 출석', '오늘 일정과 급한 일', '내가 적은 할 일', '돌봄·연락이 필요한 사람', '확인이 필요한 사역', '행사 준비 업무', '건 보기', 'data-act="homeMore"']) assert.ok(home.includes(k), k);
});

test('시작 화면: 약 2초 안에 걷고, 늦으면 진행 상황과 다시 시도, 모듈은 미리 받는다', () => {
  const html = text('index.html'); const sp = text('js/splash.js'); const app = text('js/app.js'); const css = text('style.css');
  assert.ok(html.includes('사역의 목소리를 잇는 중입니다.') && sp.includes('사역 공간을 준비하고 있습니다.') && sp.includes('2000') && text('js/auth.js').includes("boot('사역 데이터를 불러오는 중')"));
  assert.ok(app.includes('(still ? 300 : 1300) - performance.now()') && css.includes('#splash .lp8 { animation-delay:.69s; }'));
  const seen = []; const walk = f => { for (const m of text('js/' + f).matchAll(/^import [^;]*?from '\.\/([\w-]+\.js)';/gm)) if (!seen.includes(m[1])) { seen.push(m[1]); walk(m[1]); } }; walk('app.js');
  for (const m of seen) assert.ok(html.includes(`<link rel="modulepreload" href="js/${m}">`), `modulepreload 누락: ${m}`);
});
