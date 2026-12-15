// 처음 쓰는 사람(명단·예배가 비어 있는 계정)이 다음 행동을 바로 알 수 있는지: 소스 연결을 확인하는 정적 검사
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = f => fs.readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');

test('홈: 아무것도 하지 않은 새 사용자에게는 ‘처음 시작하기’가 맨 위에 펼쳐진다(가상 데이터 모드는 제외)', () => {
  const h = read('home-view.js');
  assert.match(h, /const fresh = pending\.length === GUIDE_STEPS\.length && !S0\.demo && !S0\.people\.length/);
  assert.match(h, /\$\{backupNote\}\$\{fresh \? guide : ''\}/, '맨 위에 놓는다');
  assert.match(h, /\$\{fresh \? '' : guide\}/, '맨 아래에 같은 안내가 또 나오지 않는다');
});

test('전체 현황: 새 사용자에게 0으로 가득한 표 앞에 다음 한 단계가 보인다', () => {
  const o = read('overview-view.js');
  assert.match(o, /GUIDE_STEPS/); assert.match(o, /!S0\.demo && !S0\.people\.length/); assert.match(o, /\$\{tabs\('home'\)\}\$\{fresh\}/);
});

test('인원·출석: 명단이 비어 있으면 명단 탭으로 열고, 사용자가 탭을 직접 누르면 그 선택을 따른다', () => {
  const a = read('app.js');
  assert.match(a, /!UI\.ppTouched && !g\.demo && !g\.people\.length\) UI\.peopleTab = 'roster'/);
  assert.match(a, /UI\.peopleTab = el\.dataset\.pptab; UI\.ppTouched = true/);
});

test('휴대폰(700px 이하): 작은 글자 링크와 체크 라벨의 터치 영역이 44px', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width:700px\) \{\s*\.lh a \{ padding:11px 8px;/);
  assert.match(css, /#main label\.small:has\(input\[type=checkbox\]\) \{ min-height:44px;/);
});
