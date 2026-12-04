import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const js = fs.readdirSync(new URL('../public/basic/js/', import.meta.url));

test('Phone-Basic 브라우저판: Pro와 저장 이름이 섞이지 않는다', () => {
  const all = js.map(f => read(`basic/js/${f}`)).join('\n');
  assert.doesNotMatch(all, /["'`](ms:|ministry-secretary[:'"`]|phone-library:)/);
  assert.match(read('basic/js/store.js'), /phone-basic:v1/);
  assert.match(read('basic/js/auth.js'), /basic-web/);
});

test('Phone-Basic 브라우저판: 파일 연결, 로그인 화면 버튼, 서비스 워커 분리', () => {
  const html = read('basic/index.html');
  for (const [, u] of html.matchAll(/(?:href|src)="(\/[^"]+)"/g)) assert.ok(fs.existsSync(new URL(`../public${u}`, import.meta.url)), u);
  assert.match(html, /<title>Phone-Basic<\/title>/);
  assert.match(read('js/auth.js'), /href="\/basic\/">Phone-Basic 무료로 쓰기/);
  assert.match(read('sw.js'), /url\.pathname\.startsWith\('\/basic\/'\)/);
  assert.match(read('img/logo-horizontal.svg'), /PH&#332;N&#274; PRO/);
});

test('Phone-Basic 브라우저판: 설정에서 로그인 화면으로 갈 수 있다', () => {
  assert.match(read('basic/js/phone-basic.js'), /로그인 화면으로 가기/);
});
