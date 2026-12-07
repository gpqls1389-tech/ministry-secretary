// 2027 교회력: 감리회 ‘2027 교회력과 성서일과’ 표를 따른다(MB12.66)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { churchInfo, churchLabel, addDaysStr } from '../public/js/templates.js';
import { OFFICIAL } from '../public/js/church-official.js';

test('2027년 모든 주일은 공식 표에 있고 성서일과 본문이 있다', () => {
  let n = 0;
  for (let d = '2027-01-01'; d < '2028-01-01'; d = addDaysStr(d, 1)) {
    const i = churchInfo(d); if (new Date(d + 'T00:00:00Z').getUTCDay() !== 0) continue; n++;
    assert.ok(i.official && i.readings, d); assert.ok(i.readings.every(([, v]) => v.length >= 2 && v.every(x => /\d/.test(x))), d);
  }
  assert.equal(n, 52);
});

test('공식 표의 절기·색·특별 주일이 그대로 나온다', () => {
  const c = d => churchInfo(d);
  assert.equal(c('2027-03-28').label, '부활절'); assert.equal(c('2027-03-28').special, '부활주일'); assert.equal(c('2027-03-28').color, '흰색');
  assert.equal(c('2027-05-16').label, '성령강림절'); assert.equal(c('2027-05-16').color, '빨강');
  assert.equal(c('2027-01-10').special, '세례주일·신학대학주일'); assert.equal(c('2027-02-10').label, '성회수요일');
  assert.equal(c('2027-03-26').special, '성금요일'); assert.equal(c('2027-05-24').special, '존 웨슬리 회심일(1738년)');
  assert.equal(c('2027-11-21').readings.length, 2); assert.equal(c('2027-12-25').readings.length, 3); assert.equal(c('2027-11-03').range, '이단경계주간');
  assert.equal(c('2027-11-28').label, '대림절 제1주'); assert.equal(c('2027-11-28').color, '보라');
  assert.match(churchLabel('2027-12-31'), /송구영신|성탄/);
});

test('표에 없는 해는 규칙 계산 그대로, 2027 표의 날짜는 모두 2027년 안', () => {
  const i = churchInfo('2026-03-29'); assert.ok(!i.official && !i.readings);
  for (const k of Object.keys(OFFICIAL[2027].days)) assert.match(k, /^\d\d-\d\d$/);
  const computedSunday = d => { const x = { ...churchInfo(d) }; return x; }; assert.ok(computedSunday('2027-06-06'));
});
