// 자료 포털(MB12.41): 목록·검색·필터·즐겨찾기·최근 방문, 업무 화면의 ‘관련 자료’.
// 목록에는 제목과 낱말 설명만 보이고, 누르면 그 사이트가 새 창으로 열린다. 나머지 정보는 ‘정보’에서 본다.
import { RESOURCES, RESOURCES_CHECKED, MAJORS, MINE, majorOf, RESOURCE_CATEGORIES } from './resources.js';

const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const bare = u => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '').toLowerCase();
export const splitTags = v => String(v || '').split(/[,·#]/).map(x => x.trim()).filter(Boolean);

// 기본 목록 + 내가 추가한 사이트. 주소가 같으면 하나로 합친다(내 메모·태그를 기본 항목에 붙인다).
export function allLinks(mine = [], deptName = () => '') {
  const list = RESOURCES.map(r => ({ ...r, tags: [], mineId: 0 })); const byUrl = new Map(list.map(r => [bare(r.url), r]));
  for (const l of mine) {
    const sub = RESOURCE_CATEGORIES.includes(l.sub) ? l.sub : RESOURCE_CATEGORIES.includes(l.category) ? l.category : '';
    const tags = splitTags(l.tags); const base = byUrl.get(bare(l.url));
    if (base && !base.mineId) { Object.assign(base, { mineId: l.id, tags, myName: l.name, myNote: l.note || '' }); continue; }
    list.push({ name: l.name, url: l.url, sub, category: sub || l.category || MINE, major: sub ? majorOf(sub) : MINE, words: l.note || (sub ? '' : l.category) || host(l.url), use: l.note || '', tags: !sub && l.category && l.category !== MINE ? [...tags, l.category] : tags, langs: '', abroad: false, audience: (l.dept_id && deptName(l.dept_id)) || '공통', rec: '', price: '', signup: '', org: '', terms: '', note: '', checked: '', mineId: l.id, own: true });
  }
  return list;
}
const hay = r => [r.name, r.myName, r.words, r.use, r.myNote, r.sub, r.category, r.major, r.org, host(r.url), ...r.tags].join(' ').toLowerCase();
export function filterLinks(list, { q = '', major = '', sub = '', dept = '', lang = '', fav = false, favs = [] } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(r => (!major || r.major === major) && (!sub || r.sub === sub) && (!dept || r.audience === '공통' || r.audience === dept)
    && (!lang || (lang === 'ko' ? /한국어/.test(r.langs) : r.abroad)) && (!fav || favs.includes(r.url)) && words.every(w => hay(r).includes(w)));
}
export const CONTEXTS = {
  sermon: ['성경', '원어', '주석', '학술논문', '설교', '교부', '신학'],
  service: ['찬양', '교회력', '예배기획', '기도'],
  event: ['교회학교', '교육 도구', '이미지', '청소년', '영상'],
  money: ['세무', '회계', '행정', '법률'],
  care: ['상담', '복지', '심방'],
};
const TOPICS = [/성경학교|수련회|캠프/, /대림|성탄|크리스마스/, /전도|새가족|초청/, /선교/, /아동학대|안전/, /기부금|영수증|종교인|세금/, /찬양|찬송/, /저작권/];
// 지금 준비하는 일에 가까운 순서: 즐겨찾기 → 제목의 주제 → 부서 → 하위 분류(같은 분류가 몰리지 않게)
export function relatedLinks(list, context, { text = '', dept = '', favs = [], limit = 6 } = {}) {
  const subs = CONTEXTS[context] || []; const topics = TOPICS.filter(t => t.test(text));
  const pool = list.filter(r => subs.includes(r.sub) && (r.audience === '공통' || !dept || r.audience === dept)).map(r => ({ r, s: (favs.includes(r.url) ? 100 : 0) + (topics.some(t => t.test(`${r.name} ${r.words} ${r.use}`)) ? 40 : 0) + (dept && r.audience === dept ? 12 : 0) + (/한국어/.test(r.langs) ? 8 : 0) + (subs.length - subs.indexOf(r.sub)) }));
  const out = []; const used = {};
  while (out.length < limit && pool.length) { let best = 0; for (let i = 1; i < pool.length; i++) if (pool[i].s - 15 * (used[pool[i].r.sub] || 0) > pool[best].s - 15 * (used[pool[best].r.sub] || 0)) best = i; const [x] = pool.splice(best, 1); used[x.r.sub] = (used[x.r.sub] || 0) + 1; out.push(x.r); }
  return out;
}

export function makeResources(ctx) {
  const { store, UI, esc, page, form, ask, toast, render, modal, did, deptOpts, emptyState, scope, ValidationError, $ } = ctx;
  UI.res = UI.res || { q: '', major: '', sub: '', dept: null, lang: '', fav: false, forDept: null };
  const F = UI.res;
  const RKEY = `phone:res-recent:${scope}`;
  const recent = () => { try { const v = JSON.parse(localStorage.getItem(RKEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const visit = url => { try { localStorage.setItem(RKEY, JSON.stringify([url, ...recent().filter(u => u !== url)].slice(0, 8))); } catch { /* 저장 불가 */ } };
  const links = () => allLinks(store.links(null), id => (store.dept(id) || {}).name);
  const deptNow = () => (did() ? (store.dept(did()) || {}).name || '' : '');
  const anchor = (r, cls, inner) => `<a class="${cls}" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" data-res="${esc(r.url)}">${inner}</a>`;
  const words = r => [r.words, r.price, ...r.tags.map(t => '#' + t)].filter(Boolean).join(' · ');
  const row = (r, favs) => { const on = favs.includes(r.url); return `<li class="res-row">${anchor(r, 'res-link', `<b>${esc(r.myName || r.name)} <span aria-hidden="true">↗</span></b><span class="res-words">${esc(words(r))}</span>`)}<span class="res-btns noprint"><button type="button" class="sm ghost res-star${on ? ' on' : ''}" data-act="resFav" data-url="${esc(r.url)}" aria-pressed="${on}" aria-label="${esc(r.name)} 즐겨찾기">${on ? '★' : '☆'}</button><button type="button" class="sm ghost" data-act="resInfo" data-url="${esc(r.url)}" aria-label="${esc(r.name)} 정보">정보</button></span></li>`; };

  function listHtml() {
    const favs = store.favLinks(); const all = links(); const found = filterLinks(all, { ...F, dept: F.dept || '', favs });
    const top = !F.q && !F.major && !F.fav ? recent().map(u => all.find(r => r.url === u)).filter(Boolean) : [];
    const order = [...MAJORS.map(m => m[0]), MINE];
    const groups = order.map(m => { const items = found.filter(r => r.major === m); if (!items.length) return ''; const subs = [...((MAJORS.find(x => x[0] === m) || [0, []])[1]), '']; return `<section class="res-major"><h2>${esc(m)} <span class="mute small">${items.length}</span></h2>${subs.map(s => { const l = items.filter(r => r.sub === s); return l.length ? `${s ? `<h3 class="res-sub">${esc(s)}</h3>` : ''}<ul class="res-list">${l.map(r => row(r, favs)).join('')}</ul>` : ''; }).join('')}</section>`; }).join('');
    return `${top.length ? `<section class="res-recent noprint"><h3 class="res-sub">최근 방문</h3><div class="row">${top.map(r => anchor(r, 'chip', esc(r.myName || r.name))).join('')}</div></section>` : ''}<p class="mute small" aria-live="polite">${found.length}곳</p>${groups || emptyState('조건에 맞는 사이트가 없어요', F.fav ? '목록의 ☆를 눌러 즐겨찾기에 담아 보세요.' : '검색어나 필터를 바꾸거나 내 사이트를 추가해 보세요.', '<button class="sm" data-act="resReset">필터 지우기</button><button class="sm pri" data-act="newLink">+ 내 사이트 추가</button>')}`;
  }
  function view() {
    if (F.forDept !== UI.dept) { F.forDept = UI.dept; F.dept = deptNow(); }
    const chip = (act, v, label, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
    const subs = (MAJORS.find(m => m[0] === F.major) || [0, []])[1]; const all = links();
    page('📚', '자료실', '제목을 누르면 그 사이트가 열려요', `<div class="res-tools noprint"><input type="search" data-resq value="${esc(F.q)}" placeholder="사이트 이름·설명·태그 검색" aria-label="자료 검색" autocomplete="off">
      <div class="row"><label class="small">부서<select data-resdept><option value="">모든 부서</option>${[...new Set([...store.depts().map(d => d.name), '중고등부'])].map(n => `<option${F.dept === n ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label><label class="small">언어<select data-reslang>${[['', '모두'], ['ko', '한국어 지원'], ['abroad', '해외 자료']].map(([v, l]) => `<option value="${v}"${F.lang === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>${chip('resFavOnly', '', '★ 즐겨찾기', F.fav)}<span class="sp"></span><button data-act="newLink">+ 내 사이트 추가</button></div>
      <div class="deptflt" role="group" aria-label="주제 대분류">${chip('resMajor', '', '전체', !F.major)}${[...MAJORS.map(m => m[0]), MINE].filter(m => all.some(r => r.major === m)).map(m => chip('resMajor', m, m, F.major === m)).join('')}</div>
      ${F.major && subs.length ? `<div class="deptflt" role="group" aria-label="주제 하위 분류">${chip('resSub', '', '모두', !F.sub)}${subs.filter(s => all.some(r => r.sub === s)).map(s => chip('resSub', s, s, F.sub === s)).join('')}</div>` : ''}</div>
      <div id="reslist">${listHtml()}</div>
      <p class="fine">광고가 아니며 기본 목록은 ${esc(RESOURCES_CHECKED)}까지 확인한 정보예요. 교재·찬양·이미지는 쓰기 전에 저작권·이용 조건을 확인하세요.</p>`);
  }
  function info(url) {
    const r = links().find(x => x.url === url); if (!r) return; const v = x => esc(x) || '<span class="mute">확인 안 됨</span>';
    const rows = [['활용 방법', r.use || r.myNote], ['분류', [r.major, r.sub].filter(Boolean).join(' › ')], ['지원 언어', r.langs], ['추천 대상', r.rec || (r.own ? '' : r.audience)], ['요금', r.price], ['회원가입', r.signup], ['운영 기관', r.org], ['저작권·이용 조건', r.terms || r.note], ['마지막 확인', r.checked]];
    const d = modal(`<div class="dlg"><h3>${esc(r.myName || r.name)}</h3><p class="small mute" style="overflow-wrap:anywhere">${esc(r.url)}</p><dl class="props small">${rows.map(([k, x]) => `<dt>${k}</dt><dd>${v(x)}</dd>`).join('')}${r.myNote && r.use ? `<dt>내 메모</dt><dd>${esc(r.myNote)}</dd>` : ''}${r.tags.length ? `<dt>태그</dt><dd>${esc(r.tags.join(', '))}</dd>` : ''}</dl><div class="dlg-foot">${r.mineId ? '<button class="dng" data-del>내 항목 삭제</button><button data-edit>수정</button>' : '<button data-tag>메모·태그 달기</button>'}<button data-x>닫기</button>${anchor(r, 'btnlike pri', '사이트 열기')}</div></div>`);
    $('[data-x]', d).onclick = () => d.close();
    const e = $('[data-edit]', d); if (e) e.onclick = () => { d.close(); linkForm(store.link(r.mineId)); };
    const t = $('[data-tag]', d); if (t) t.onclick = () => { d.close(); linkForm({ name: r.name, url: r.url, sub: r.sub }); };
    const x = $('[data-del]', d); if (x) x.onclick = async () => { d.close(); if (await ask(r.own ? '이 사이트를 목록에서 지울까요?' : '이 사이트에 단 내 메모·태그를 지울까요? 기본 항목은 남아요.', '삭제')) { store.deleteLink(r.mineId); toast('지웠어요.'); render(); } };
  }
  function linkForm(v = {}) {
    form({ title: v.id ? '사이트 수정' : '내 사이트 추가', intro: '<p class="mute small">주소는 https://로 시작하는 전체 주소를 넣어 주세요. 로그인 정보나 개인정보가 들어간 주소는 넣지 마세요.</p>', values: { ...v, sub: v.sub || (RESOURCE_CATEGORIES.includes(v.category) ? v.category : ''), dept_id: v.dept_id || '' },
      fields: [{ k: 'name', label: '사이트 이름', req: true }, { k: 'url', label: '주소', req: true, ph: 'https://' }, { k: 'sub', label: '분류', type: 'select', options: [['', MINE], ...MAJORS.flatMap(([m, s]) => s.map(x => [x, `${m} › ${x}`]))] }, { k: 'note', label: '낱말 설명 (선택)', ph: '예: 찬양 악보 · 반주' }, { k: 'tags', label: '태그 (선택, 쉼표로 구분)', ph: '예: 성탄, 아동부' }, { k: 'dept_id', label: '보여 줄 부서', type: 'select', options: [['', '공통(모든 부서)'], ...deptOpts()] }],
      onSubmit: o => { if (!o.name) throw new ValidationError('사이트 이름을 적어 주세요.'); store.saveLink({ ...v, ...o, category: o.sub || (v.category && !RESOURCE_CATEGORIES.includes(v.category) ? v.category : MINE), dept_id: o.dept_id === '' ? 0 : Number(o.dept_id) }); toast('저장했습니다.'); } });
  }
  // 업무 화면에 붙이는 접이식 ‘관련 자료’
  function related(context, { text = '', deptId = 0 } = {}) {
    const items = relatedLinks(links(), context, { text, dept: deptId ? (store.dept(deptId) || {}).name || '' : deptNow(), favs: store.favLinks() });
    if (!items.length) return '';
    return `<details class="reslinks noprint"><summary>관련 자료 <span class="mute small">${esc(CONTEXTS[context].slice(0, 3).join('·'))}</span></summary><ul class="res-list">${items.map(r => `<li class="res-row">${anchor(r, 'res-link', `<b>${esc(r.myName || r.name)} <span aria-hidden="true">↗</span></b><span class="res-words">${esc(words(r))}</span>`)}</li>`).join('')}</ul><button type="button" class="sm" data-act="resOpen" data-v="${context}">자료실에서 더 보기</button></details>`;
  }
  const repaint = () => { const el = $('#reslist'); if (el) el.innerHTML = listHtml(); };
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('[data-resq]')) { F.q = e.target.value; repaint(); } });
  document.addEventListener('change', e => { const t = e.target; if (!t.matches) return; if (t.matches('[data-resdept]')) { F.dept = t.value; repaint(); } else if (t.matches('[data-reslang]')) { F.lang = t.value; repaint(); } });
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[data-res]'); if (a) visit(a.dataset.res); });
  const actions = {
    resMajor: d => { F.major = d.v; F.sub = ''; render(); }, resSub: d => { F.sub = d.v; render(); }, resFavOnly: () => { F.fav = !F.fav; render(); },
    resReset: () => { Object.assign(F, { q: '', major: '', sub: '', dept: '', lang: '', fav: false }); render(); },
    resFav: d => { store.toggleFavLink(d.url); repaint(); }, resInfo: d => info(d.url),
    resOpen: d => { const first = (CONTEXTS[d.v] || [])[0]; Object.assign(F, { q: '', sub: '', fav: false, lang: '', major: first ? majorOf(first) : '' }); location.hash = '#resources'; },
    newLink: () => linkForm(), editLink: d => linkForm(store.link(Number(d.id))),
  };
  return { view, related, actions };
}
