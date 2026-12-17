// 색 대비(WCAG 2.2 AA): 12가지 화면 색 모두에서 보조 글씨는 4.5:1, 입력칸 테두리는 3:1 이상
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THEMES, themeVars } from '../public/js/theme.js';

const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const def = name => css.match(new RegExp(`--${name}:var\\(--c-${name === 'input-line' ? 'input' : name},(#[0-9a-f]{6})\\)`))[1];
const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const bgs = id => Object.fromEntries(['page', 'card', 'raised', 'soft', 'dim'].map(k => [k, id === 'olive' ? def(k) : themeVars(id)[`--c-${k}`]]));

test('보조 글씨와 입력칸 테두리의 대비', () => {
  const faint = css.match(/--faint:(#[0-9a-f]{6}); \}/)[1];
  for (const [id] of THEMES) {
    const b = bgs(id); const line = id === 'olive' ? def('input-line') : themeVars(id)['--c-input'];
    for (const [k, v] of Object.entries(b)) assert.ok(ratio(faint, v) >= 4.5, `${id} faint on ${k}`);
    for (const k of ['card', 'raised']) assert.ok(ratio(line, b[k]) >= 3, `${id} input line on ${k}`);
  }
});
