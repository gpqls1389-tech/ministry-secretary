import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { IC, ILLUS, APP_ICON, PALETTE } from '../public/js/icons.js';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url));
const text = p => read(p).toString('utf8').replace(/\r\n/g, '\n'); // 윈도우 줄바꿈(CRLF)으로 내려받아도 같게 비교

test('MB12.14 시각 자산: 아이콘 15종·그림 8종은 팔레트 안의 색만 쓰고 대체 글이 있다', () => {
  const allowed = new Set(Object.values(PALETTE).map(c => c.toLowerCase()).concat(['#7a4f10', '#43512e', '#303b23', '#ffffff'])); const colors = s => [...s.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(m => m[0].toLowerCase());
  assert.equal(Object.keys(IC).length, 15); for (const [k, svg] of Object.entries(IC)) { assert.match(svg, /aria-hidden="true"/, k); assert.ok(!/#[0-9a-f]{6}/i.test(svg), `${k}: 글자색을 따라간다`); }
  assert.deepEqual(Object.keys(ILLUS).sort(), ['advent', 'christmas', 'easter', 'epiphany', 'lent', 'notebook', 'people', 'thanksgiving']);
  for (const [k, svg] of Object.entries(ILLUS)) { assert.match(svg, /role="img"/, k); assert.match(svg, /aria-label="[^"]{4,}"/, k); for (const c of colors(svg)) assert.ok(allowed.has(c), `${k} ${c}`); assert.ok(!/Gradient|filter=|<image/.test(svg), `${k}: 그라데이션·그림자·이미지 없음`); }
  for (const c of colors(APP_ICON)) assert.ok(allowed.has(c), `앱 아이콘 ${c}`);
});

test('사이트 이미지 파일: 로고·파비콘은 새 앱 아이콘, 절기 배너·빈 화면은 같은 그림체, PNG 크기가 맞다', () => {
  assert.equal(text('public/img/logo.svg'), APP_ICON); assert.equal(text('public/img/favicon.svg'), APP_ICON);
  for (const f of ['advent', 'christmas', 'lent', 'easter', 'thanksgiving']) { const s = text(`public/img/season-${f}.svg`); assert.match(s, /viewBox="0 0 1000 300"/, f); assert.ok(s.includes(PALETTE.P), `${f}: 아이보리 바탕`); assert.match(s, /aria-label=/, f); }
  for (const f of ['schedule', 'tasks', 'events', 'attendance', 'money', 'people']) assert.match(text(`public/img/empty-${f}.svg`), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, f);
  const dim = (p, n) => { const b = read(p); assert.equal(b.subarray(1, 4).toString(), 'PNG', p); assert.equal(b.readUInt32BE(16), n, `${p} 너비`); assert.equal(b.readUInt32BE(20), n, `${p} 높이`); };
  dim('public/img/apple-touch-icon.png', 180); dim('public/img/icon-192.png', 192); dim('public/img/icon-512.png', 512); dim('public/img/icon-maskable-512.png', 512); dim('desktop/build/icon.png', 256);
  const ico = read('desktop/build/icon.ico'); assert.equal(ico.readUInt16LE(2), 1); assert.equal(ico.readUInt16LE(4), 7);
});

test('화면 연결: 메뉴는 icons.js의 아이콘, 홈은 7일 흐름, 강조색은 전례 색, 휴대폰 아래 탭', () => {
  const app = text('public/js/app.js'); const html = text('public/index.html'); const man = text('public/manifest.webmanifest'); const css = text('public/style.css');
  assert.ok(app.includes("import { IC, ILLUS } from './icons.js'") && app.includes('IC[NAV_ICON[k] || k]'), '메뉴 아이콘 연결');
  assert.ok(app.includes('class="week"') && app.includes('data-day="${ds}"') && app.includes('href="#season"'), '홈의 7일 흐름과 절기 링크');
  assert.ok(app.includes('document.body.dataset.litu = i.color') && css.includes('body[data-litu="보라"]'), '전례 색이 강조색');
  assert.ok(html.includes('id="tabbar"') && app.includes('function paintTabs') && css.includes('#tabbar'), '아래 탭');
  assert.ok(html.includes('content="#43512e"') && man.includes('"theme_color": "#43512e"'));
  assert.ok(css.includes('조용한 목록') && /--kid:#1d7565/.test(css) && /--yth:#405385/.test(css), '디자인 기준');
});

test('로그인 화면: 소개 문장과 큰 로고가 하나씩 나타나고, 쓰는 함수는 가져온다', () => {
  const au = text('public/js/auth.js'); const css = text('public/style.css');
  assert.ok(au.includes('포네는 사역자를 돕는 사이트입니다.') && au.includes('class="auth-logo"') && au.includes('lp lp8'));
  assert.match(au, /import \{[^}]*loadImages[^}]*\} from '\.\/images\.js'/);
  assert.ok(css.includes('@keyframes piece') && css.includes('.auth-hero.intro .lp1'));
});

test('시작(로딩) 화면: 정중앙 로고와 안내 문구, 앱이 열리면 걷고 로그인 화면에서는 바로 걷는다', () => {
  const html = text('public/index.html'); const app = text('public/js/app.js'); const au = text('public/js/auth.js'); const css = text('public/style.css');
  assert.ok(html.includes('id="splash"') && html.includes('class="splash-logo"') && html.includes('lp lp8') && html.includes('포네가 소리를 잇기 위해 최적화 작업 중입니다'));
  assert.ok(app.includes("sp.classList.add('done')") && au.includes("getElementById('splash')?.remove()") && css.includes('splash-out') && !au.includes('헬라어로'));
});

test('간단히 보기·버전 기록·글꼴 목록', () => {
  const app = text('public/js/app.js'); const css = text('public/style.css');
  for (const k of ['data-detail', "'ms:detail'", 'function changelogHtml', '자세히 보기 (소수점 버전', 'class="fp-item', 'font-family:${esc(f.stack)}']) assert.ok(app.includes(k), k);
  assert.ok(css.includes('body:not(.detail) .help'));
});

test('처음 로그인할 때는 로딩 화면이 없다: 앱에 들어온 적이 있을 때만 켠다', () => {
  const html = text('public/index.html'); const sp = text('public/js/splash.js'); const app = text('public/js/app.js'); const au = text('public/js/auth.js'); const css = text('public/style.css');
  assert.ok(html.includes('<script src="js/splash.js"></script>') && sp.includes("getItem('ms:splash') === '1'"));
  assert.ok(app.includes("setItem('ms:splash', '1')") && au.includes("removeItem('ms:splash')") && css.includes('html:not(.splash-on) #splash { display:none; }'));
});
