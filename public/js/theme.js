// 화면 색상(MB12.41): 설정에서 고른 색 하나로 모든 화면의 강조색·바탕색을 바꾼다. 이 기기에만 저장한다.
// style.css 는 --c-* 값이 있으면 그것을, 없으면 올리브 기본값을 쓴다.
export const THEME_KEY = 'ms:color';
export const THEMES = [
  ['olive', '올리브(기본)', '#43512e'], ['forest', '초록', '#1f5c3d'], ['teal', '청록', '#12585f'], ['blue', '파랑', '#1f4e8c'], ['navy', '남색', '#2a3563'],
  ['purple', '보라', '#553c86'], ['wine', '와인', '#7c2740'], ['red', '벽돌', '#96382a'], ['orange', '주황', '#8c4a0d'], ['brown', '갈색', '#5e4330'],
  ['rose', '장미', '#8e3466'], ['gray', '먹색', '#33373d'],
];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v * t + rgb(b)[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
// → CSS 변수 목록. 올리브는 원래 값을 그대로 쓰므로 빈 객체
export function themeVars(id) {
  const th = THEMES.find(t => t[0] === id); if (!th || th[0] === 'olive') return {};
  const p = th[2]; const w = t => mix(p, '#ffffff', t);
  return {
    '--c-primary': p, '--c-primary-dk': mix(p, '#000000', 0.72), '--c-primary-bg': w(0.18), '--c-primary-line': w(0.38), '--c-primary-grad': w(0.12),
    '--c-page': w(0.15), '--c-card': w(0.08), '--c-raised': w(0.035), '--c-dim': w(0.11), '--c-soft': w(0.14), '--c-line': w(0.21), '--c-field': w(0.31), '--c-input': w(0.72), '--c-side': w(0.12),
  };
}
const ALL = Object.keys(themeVars('blue'));
export function currentTheme() { try { const v = localStorage.getItem(THEME_KEY); return THEMES.some(t => t[0] === v) ? v : 'olive'; } catch { return 'olive'; } }
export function applyTheme(id = currentTheme()) {
  const s = document.documentElement.style; const v = themeVars(id);
  for (const k of ALL) { if (v[k]) s.setProperty(k, v[k]); else s.removeProperty(k); }
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', v['--c-primary'] || '#43512e');
}
export function setTheme(id) { try { localStorage.setItem(THEME_KEY, id); } catch { /* 저장 불가여도 이번 화면에는 적용 */ } applyTheme(id); }
export const themeSection = () => `<h2>화면 색상</h2><div class="box pad" id="themebox"><div class="swatches" role="group" aria-label="화면 색상 고르기">${THEMES.map(([id, label, hex]) => `<button type="button" class="swatch${currentTheme() === id ? ' on' : ''}" data-act="themeUse" data-id="${id}" aria-pressed="${currentTheme() === id}"><i style="background:${hex}" aria-hidden="true"></i>${label}</button>`).join('')}</div><p class="mute small" style="margin:8px 0 0">모든 화면의 버튼·메뉴·바탕색이 바뀌어요. 부서 색과 일정 색, 교회력 전례 색 표시는 그대로예요. 이 기기에만 적용돼요.</p></div>`;

// 일정·행사의 달력 색(MB12.41). 비워 두면 부서 색
export const EVENT_COLORS = [['red', '빨강', '#c0392b'], ['orange', '주황', '#d96c0f'], ['yellow', '노랑', '#c99700'], ['green', '초록', '#2e8b47'], ['blue', '파랑', '#2670c4'], ['navy', '남색', '#34458c'], ['purple', '보라', '#7a4bb0'], ['pink', '분홍', '#c2447e'], ['gray', '회색', '#6b7076']];
export const eventColor = v => (EVENT_COLORS.some(c => c[0] === v) ? v : '');
export const evCls = v => (eventColor(v) ? ` evc ev-${v}` : '');
