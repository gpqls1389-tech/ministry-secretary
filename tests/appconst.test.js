// MB12.42: app.js 가 선언·가져오기 없이 쓰는 상수(예: 없어진 SAVE_TXT)가 있으면 그 화면이 통째로 열리지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('[설정] app.js 의 대문자 상수는 모두 선언하거나 가져온 것이다', () => {
  const src = fs.readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const used = [...new Set(src.match(/(?<![\w.'"-])[A-Z][A-Z0-9]*_[A-Z0-9_]+(?=\.[a-z]|\[)/g) || [])];
  const declared = n => new RegExp(`(?:const|let|var|function)\\s+${n}\\b|import\\s*\\{[^}]*\\b${n}\\b|[,{]\\s*${n}\\s*=`).test(src);
  assert.ok(used.length > 3);
  assert.deepEqual(used.filter(n => !declared(n)), []);
});
