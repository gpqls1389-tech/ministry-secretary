import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ADMIN_FORMS, formByKey, blankValues, docValues, cleanValues, formBlocks, blocksText, docHtml, amountCheck, columnSum, fmtWon, CONSENT_NOTE } from '../public/js/admin.js';
import { sectionXml } from '../public/js/hwpx.js';
import { cleanShare } from '../public/js/churchshare.js';

const tables = B => B.filter(b => b.t === 'table');
const cellText = x => [...x.matchAll(/<hp:t>([^<]*)<\/hp:t>/g)].map(m => m[1]);

test('서식 15종: 빈 양식·빈 작성본이 모두 글·HTML·한글 XML로 바뀐다', () => {
  assert.equal(ADMIN_FORMS.length, 15);
  for (const f of ADMIN_FORMS) {
    for (const blank of [true, false]) {
      const B = formBlocks(f, blankValues(f), { blank, sub: '초등부' });
      assert.equal(B[0].text, f.name); assert.ok(blocksText(B)); assert.ok(docHtml(B).includes('doctitle')); assert.ok(sectionXml(B).includes(f.name.replace('·', '·')));
      for (const t of tables(B)) { assert.equal(t.head.length, t.widths.length, f.key); for (const r of t.rows) assert.equal(r.length, t.head.length, f.key); }
    }
    for (const x of f.fields.filter(y => y.type === 'table')) assert.equal(x.cols.length, x.widths.length, `${f.key}.${x.k}`);
  }
});

test('작성본은 끝의 빈 줄·빈 서술란을 접고, 0·중간 빈 줄·12개월·선택지는 남긴다', () => {
  const f = formByKey('eventPlan'); const v = { ...blankValues(f), title: '겨울 성경학교', expected: '0', schedule: [['10:00', '모임', ''], ['', '', ''], ['11:00', '예배', ''], ['', '', '']], budget: [['식비', '간식', '0']] };
  const B = formBlocks(f, v, { title: '바꾼 제목' }); assert.equal(B[0].text, '바꾼 제목');
  const s = tables(B).find(t => t.head[0] === '시간'); assert.equal(s.rows.length, 3, '중간 빈 줄은 남고 끝만 접힌다');
  const text = blocksText(B); assert.ok(!text.includes('기대 효과')); assert.ok(text.includes('예상 인원: 0')); assert.ok(text.includes('총예산(원): 0'));
  assert.ok(!B.some(b => b.t === 'p' && b.box), '작성본의 서술에는 빈 네모가 없다');
  const blank = formBlocks(f, v, { blank: true }); assert.equal(blank[0].text, f.name); assert.equal(tables(blank).find(t => t.head[0] === '시간').rows.length, 8); assert.ok(blank.some(b => b.t === 'p' && b.box)); assert.ok(!blocksText(blank).includes('겨울'));
  const a = formByKey('annual'); assert.equal(tables(formBlocks(a, {}))[0].rows[11][0], '12월', '빈 작성본에도 12개월은 남는다');
  assert.deepEqual(tables(formBlocks(a, {}, { blank: true }))[0].rows.map(r => r[0]), Array.from({ length: 12 }, (_, i) => `${i + 1}월`));
  assert.equal(tables(formBlocks(a, { months: [['1월', '', '', '', ''], ...Array.from({ length: 11 }, () => ['', '', '', '', ''])] }))[0].rows.length, 12);
});

test('금액: 천 단위·오른쪽 정렬·합계, 읽지 못하는 줄이 있으면 합계를 내지 않는다', () => {
  assert.equal(fmtWon('1234567000원'), '1,234,567,000'); assert.equal(fmtWon('약 3만'), '약 3만'); assert.equal(fmtWon('0'), '0');
  assert.equal(columnSum([['a', '1,000'], ['', ''], ['b', '2000']], 1), 3000); assert.equal(columnSum([['a', '1000'], ['b', '']], 1), null);
  const f = formByKey('expense'); const B = formBlocks(f, { total: '1500000000', rows: [['3/1', '버스', '1500000000', '']] });
  const t = tables(B)[0]; assert.equal(t.rows[0][2], '1,500,000,000'); assert.equal(t.align[2], 'r'); assert.deepEqual(t.foot, ['합계', '', '1,500,000,000', '']);
  assert.match(docHtml(B), /class="num">1,500,000,000/); assert.ok(cellText(sectionXml(B)).includes('1,500,000,000'));
});

test('지출결의서: 사전·사후에 따라 칸이 바뀌고 합계가 다르면 알린다', () => {
  const f = formByKey('expense'); const rows = [['3/1', '간식', '30,000', '영수증']];
  const pre = blocksText(formBlocks(f, { mode: '사전 신청', total: '30000', spent: '99', rows })); assert.match(pre, /■ 사전 신청 +□ 사후 정산/); assert.match(pre, /신청액\(원\): 30,000/); assert.doesNotMatch(pre, /실제 지출액/); assert.match(pre, /견적·참고/);
  const post = blocksText(formBlocks(f, { mode: '사후 정산', total: '40000', spent: '30000', rows })); assert.match(post, /실제 지출액\(원\): 30,000/); assert.match(post, /영수증/);
  const old = blocksText(formBlocks(f, { total: '30000', rows })); assert.match(old, /청구 금액\(원\): 30,000/); assert.doesNotMatch(old, /실제 지출액/);
  const blank = blocksText(formBlocks(f, {}, { blank: true })); assert.match(blank, /□ 사전 신청/); assert.match(blank, /신청액/); assert.match(blank, /실제 지출액/);
  assert.equal(amountCheck(f, { mode: '사전 신청', total: '30000', rows }), null);
  assert.match(amountCheck(f, { mode: '사전 신청', total: '31000', rows }), /달라요/);
  assert.match(amountCheck(f, { mode: '사후 정산', total: '30000', spent: '', rows }), /실제 지출액 칸이 비어/);
  assert.match(amountCheck(f, { total: '30000', rows: [...rows, ['', '추가', '', '']] }), /확인할 수 없어요/);
  assert.equal(amountCheck(f, { total: '30000', rows: [] }), null); assert.equal(amountCheck(formByKey('eventPlan'), {}), null);
});

test('예전 저장 문서: 새 칸이 없어도 읽고, 예전 회의록·동의서·점검표 내용이 그대로 나온다', () => {
  const m = formByKey('meeting'); const old = { date: '2026-03-01 14:00', agenda: '부활절 준비', talk: '역할을 나눔', decide: '달걀 100개', todo: [['달걀 주문', '김교사', '3/20']] };
  const t = blocksText(formBlocks(m, old)); for (const w of ['부활절 준비', '역할을 나눔', '달걀 100개', '달걀 주문']) assert.ok(t.includes(w), w); assert.ok(!t.includes('안건별 결정 사항'));
  assert.deepEqual(cleanValues(m, old).todo, old.todo);
  const c = formByKey('consentEvent'); const ct = blocksText(formBlocks(c, { title: '수련회', agree: [0, 2] }));
  assert.ok(ct.includes(CONSENT_NOTE)); assert.ok(ct.includes('■ 위 행사에 자녀가 참가')); assert.ok(ct.includes('□ 행사 중 응급')); assert.ok(!ct.includes('건강정보(민감정보) 수집·이용'), '예전 동의 문서에 새 선택지를 섞지 않는다');
  const s = formByKey('safety'); const st = blocksText(formBlocks(s, { items: [0] })); assert.match(st, /완료 1 · 미완료 0 · 해당 없음 0 · 미점검 9/);
  const s2 = blocksText(formBlocks(s, cleanValues(s, { items: [0], items_no: [1], items_na: [2, 99] }))); assert.match(s2, /완료 1 · 미완료 1 · 해당 없음 1 · 미점검 7/);
  assert.equal(docValues(c, {}).pi.length, 3, '예전 문서에도 개인정보 안내 기본값');
});

test('보호자 동의: 선택값은 미리 채우지 않고 항목별로 따로, 행사 정보가 먼저', () => {
  const c = formByKey('consentEvent');
  for (const blank of [true, false]) { const B = formBlocks(c, { title: '여름 캠프', fee: '0' }, { blank }); const ch = B.find(b => b.t === 'choices'); assert.equal(ch.rows.length, 5); assert.ok(ch.rows.every(r => !r.value)); assert.deepEqual(B[1].rows[0][0], '행사명'); assert.ok(blocksText(B).includes('보호자 연락처')); assert.equal(B[B.length - 1].t, 'sign'); }
  assert.equal(cleanValues(c, { c_join: '아무값' }).c_join, ''); assert.equal(cleanValues(c, { c_photo: '동의하지 않음' }).c_photo, '동의하지 않음');
  assert.equal(cleanShare('doc', { form: 'safety', title: 'x', values: { items: [1], items_no: [2] } }).values.items_no[0], 2);
});

test('한글 파일: 행정 문서 모양(넓은 칸 합치기·열 너비·긴 표는 나뉘고 머리 줄 반복)', () => {
  const f = formByKey('eventPlan'); const x = sectionXml(formBlocks(f, { title: '긴 행사', schedule: Array.from({ length: 40 }, (_, i) => [`${i}`, '내용', '담당']) }, { title: '문서 이름' }));
  assert.ok(x.includes('문서 이름')); assert.ok(x.includes('colSpan="3"')); assert.ok(x.includes('treatAsChar="0"')); assert.ok(x.includes('repeatHeader="1"')); assert.ok(x.includes('left="5102"'));
  const head = fs.readFileSync(new URL('../public/vendor/hwpx/header.xml', import.meta.url), 'utf8');
  for (const [, id] of x.matchAll(/charPrIDRef="(\d+)"/g)) assert.ok(head.includes(`<hh:charPr id="${id}"`), `charPr ${id}`);
  for (const [, id] of x.matchAll(/paraPrIDRef="(\d+)"/g)) assert.ok(head.includes(`<hh:paraPr id="${id}"`), `paraPr ${id}`);
  const plain = sectionXml([{ t: 'title', text: '설교' }, { t: 'p', text: '본문' }]); assert.ok(plain.includes('left="8504"'), '다른 문서의 모양은 그대로');
});
