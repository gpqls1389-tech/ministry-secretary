import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import * as SC from '../public/js/scripture.js';
import * as L from '../public/js/libindex.js';
import { zipStore } from '../public/js/hwpx.js';
import { createStore, validateState } from '../public/js/store.js';

const show = s => SC.parseRefs(s).refs.map(SC.rangeText);
test('본문 표기: 단일·연속·여러 장·복수·약어·장 전체, 모르는 표기는 확인 요청', () => {
  assert.deepEqual(show('눅 19:1-10'), ['누가복음 19:1-10']); assert.deepEqual(show('창 1:1-2:3'), ['창세기 1:1-2:3']); assert.deepEqual(show('시 23'), ['시편 23편']);
  assert.deepEqual(show('마 5-7장'), ['마태복음 5-7장']); assert.deepEqual(show('롬 8:1; 요 3:16'), ['로마서 8:1', '요한복음 3:16']); assert.deepEqual(show('눅 19:1-10, 15'), ['누가복음 19:1-10', '누가복음 19:15']);
  assert.deepEqual(show('누가복음 19장 1절-10절'), ['누가복음 19:1-10']); assert.deepEqual(show('유 3'), ['유다서 1:3']); assert.deepEqual(show('Luke 19:1–10'), ['누가복음 19:1-10']);
  for (const bad of ['엉뚱 1:2', '눅 30:1', '눅', '눅 19:10-1', '19:1']) { const r = SC.parseRefs(bad); assert.equal(r.refs.length, 0, bad); assert.equal(r.errors.length, 1, bad); }
  assert.deepEqual(SC.detectBooks('Luke NIGTC Marshall'), [42]); assert.deepEqual(SC.detectBooks('1 John WBC'), [62]); assert.deepEqual(SC.detectBooks('NICNT Romans John Murray'), [45]); assert.deepEqual(SC.detectBooks('Bible Dictionary'), []); assert.deepEqual(SC.detectBooks('요한 복음 주석'), [43], '띄어 쓴 책 이름');
  assert.equal(SC.CHAPTERS.length, 66); assert.equal(SC.CHAPTERS.reduce((a, n) => a + n, 0), 1189);
});

test('주석 색인: 제목·목차·본문 언급, 넓은 범위도 찾고, 불확실하면 표시', () => {
  const segs = L.txtSegments(['차례\n삭개오 이야기 19:1-10 ........ 3\n므나 비유 19:11-27 ........ 4', '서론\n여기서는 눅 19:10 을 미리 말한다.', '19:1-10 삭개오를 부르시다\n본문 설명 ζητέω', '19:11-27 므나 비유\n설명'].join('\f'));
  segs[2].printed = '3'; segs[3].printed = '4';
  const idx = L.buildIndex(segs, [42]);
  const heads = idx.filter(e => e.kind === 'head'); assert.deepEqual(heads.map(e => e.seg), [3, 4]); assert.ok(heads.every(e => e.guess));
  assert.deepEqual(idx.filter(e => e.kind === 'toc').map(e => e.target), [3, 4]);
  const [r] = L.searchIndex([{ id: 'a', entries: idx }], SC.parseRefs('눅 19:5').refs); assert.equal(r.hits[0].seg, 3); assert.ok(!L.certain(r.hits[0]));
  assert.equal(L.searchIndex([{ id: 'a', entries: idx }], SC.parseRefs('눅 2:1').refs).length, 0);
  assert.equal(L.searchText(segs, 'ζητεω')[0].seg, 3, '악센트 없이 헬라어 검색');
  assert.equal(L.findRefs('오후 3:30 모임').length, 0); assert.equal(L.findRefs('1.5:1 비율', 42).length, 0);
  assert.deepEqual(L.guessPrinted([['11', '글'], ['12', '글'], ['13', '글'], ['글', '14']]), ['11', '12', '13', '14']); assert.deepEqual(L.guessPrinted([['글'], ['글']]), ['', '']);
});

test('파일 읽기: EPUB(쪽 표시·DRM 거부)·DOCX·HWPX(압축 해제)', async () => {
  const zip = files => zipStore(files);
  const epub = enc => zip([['META-INF/container.xml', '<container><rootfiles><rootfile full-path="O/c.opf"/></rootfiles></container>'], ...(enc ? [['META-INF/encryption.xml', '<encryption><EncryptedData/></encryption>']] : []), ['O/c.opf', '<package><manifest><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>'], ['O/a.xhtml', '<html><head><title>x</title></head><body><h1>누가복음 19:1-10</h1><p>설명 &amp; 해설</p><span epub:type="pagebreak" title="212"></span><p>다음 쪽</p></body></html>']]);
  const e = await L.epubSegments(epub(false)); assert.deepEqual(e.map(s => s.printed), ['', '212']); assert.ok(e[0].lines.includes('설명 & 해설'));
  await assert.rejects(L.epubSegments(epub(true)), /DRM/);
  const d = await L.docxSegments(zip([['word/document.xml', '<w:document><w:p><w:r><w:t>첫 문단</w:t></w:r></w:p><w:p><w:r><w:br w:type="page"/><w:t xml:space="preserve">둘째 쪽</w:t></w:r></w:p></w:document>']])); assert.deepEqual(d.map(s => s.lines), [['첫 문단'], ['둘째 쪽']]);
  const h = await L.hwpxSegments(zip([['Contents/section0.xml', '<hs:sec><hp:p><hp:run><hp:t>한글 문단</hp:t></hp:run></hp:p></hs:sec>']])); assert.deepEqual(h[0].lines, ['한글 문단']);
  // deflate 로 압축된 항목도 읽는다
  const name = Buffer.from('word/document.xml'); const raw = Buffer.from('<w:p><w:t>압축 글</w:t></w:p>'); const data = zlib.deflateRawSync(raw);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(name.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(raw.length, 24); cen.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16);
  const z = new Uint8Array(Buffer.concat([local, name, data, cen, name, end])); assert.deepEqual((await L.docxSegments(z))[0].lines, ['압축 글']);
  assert.deepEqual(L.decodeText(new Uint8Array([0xc7, 0xd1])), '한', 'EUC-KR 글');
});

test('서가 서지 정보: 예전 항목 호환, 선택 항목만 보관, 고치기', () => {
  const m = new Map(); const s = createStore({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, () => '2026-12-03'); s.startEmpty();
  s.addShelf([{ title: '누가복음', series: 'WBC', books: [42] }]); s.addShelf([{ title: 'x', series: 'y', docId: 'a'.repeat(64) }]); assert.equal(s.shelf()[1].docId.length, 64); const [x] = s.shelf(); assert.deepEqual(Object.keys(x).sort(), ['books', 'id', 'series', 'title']);
  s.updateShelf(x.id, { author: '저자', tags: ['중요', ''], natures: ['lang'], fav: true, verified: true, year: '1993' });
  assert.deepEqual([s.shelf()[0].author, s.shelf()[0].tags, s.shelf()[0].fav], ['저자', ['중요'], true]); validateState(JSON.parse(JSON.stringify(s.get())));
  assert.throws(() => s.updateShelf(x.id, { title: ' ' })); assert.equal(SC.testamentOf([42]), 'nt'); assert.equal(SC.testamentOf([1, 42]), 'both');
});
