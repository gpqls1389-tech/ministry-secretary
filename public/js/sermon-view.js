// 설교 작업대 화면(MB12.40): 아카이브, 10단계 작업 공간(왼쪽 단계 · 가운데 작업 · 오른쪽 참고), 원고·연습·강단·출력.
import * as SMN from './sermon.js';
import * as SC from './scripture.js';
import { STEPS, stepIndex, OBSERVE_FIELDS, INTERPRET_FIELDS, RESEARCH_FIELDS, THEOLOGY_QUESTIONS, MESSAGE_FIELDS, AFTER_FIELDS, COMPARE_FIELDS, CARD_FIELDS, NOTE_KINDS, FORMS_GENRE, SERMON_FORMS_INFO, HOMILETICS, METHOD_NOTE } from './sermon-guides.js';
import { openLibrary } from './library.js';
import { makeLibraryUI } from './library-view.js';

const MODE_KEY = 'phone:sermon-mode', REF_KEY = 'phone:sermon-ref', PULPIT_KEY = 'phone:pulpit';
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장이 막혀도 화면은 동작 */ } };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function makeSermonUI(ctx) {
  const { store, $, $$, esc, page, form, modal, ask, toast, md, today, deptTag, did, inScope, fbar, deptOpts, churchLabel, render, IC, WS, downloadHwpx, copyText } = ctx;
  const lib = openLibrary(ctx.scope);
  const SM = { sm: null, timer: null, step: 'start', ref: 'guide', q: { q: '', audience: '', season: '', series: '', book: '' }, focus: false };
  let refOpen = pref(REF_KEY, '1') === '1';
  const LV = makeLibraryUI({ ...ctx, lib, current: () => SM.sm, queue: () => queue(), repaint: () => { paintMain(); paintRef(); } });

  // ----- 저장 -----
  function save() {
    if (!SM.sm) return; const el = $('#ssave');
    try {
      const id = store.saveSermon(SM.sm); const saved = store.sermon(id); if (saved) { SM.sm.uid = saved.uid; if (SM.sm.titleAuto) SM.sm.title = saved.title; }
      if (el) el.textContent = '✓ 저장됨'; const t = $('#stitle'); if (t) t.textContent = SM.sm.title;
      lib.keepRevision(saved.uid, snapshot()).catch(() => { /* 이력은 보조 기능 */ });
    } catch (e) { if (el) el.textContent = '저장하지 못했어요'; toast(e.message, true); }
  }
  const snapshot = () => ({ title: SM.sm.title, blocks: SM.sm.blocks, core: SM.sm.core, scripture: SM.sm.scripture });
  function flush() { if (SM.timer) { clearTimeout(SM.timer); SM.timer = null; save(); } }
  function queue() { const el = $('#ssave'); if (el) el.textContent = '저장 중…'; clearTimeout(SM.timer); SM.timer = setTimeout(() => { SM.timer = null; save(); }, 500); }
  const now = () => { clearTimeout(SM.timer); SM.timer = null; save(); };

  // ----- 목록·아카이브 -----
  function list() {
    const all = store.sermons(did()).filter(o => inScope(o.dept_id)); const f = SM.q;
    const series = [...new Set(all.map(s => s.series).filter(Boolean))].sort();
    const books = [...new Set(all.flatMap(s => SC.parseRefs(s.scripture).refs.map(r => r.book)))].sort((a, b) => a - b);
    const opt = (v, cur, label) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
    page('✍️', '설교 작업대', `${did() ? deptTag(did()) : '모든 부서'} 본문 관찰부터 강단과 평가까지 한 곳에서 준비해요.`,
      `${fbar()}<div class="row noprint sw-bar"><button class="pri" data-act="sermonNew">+ 새 설교</button><button data-go="#shelf">내 주석 서가</button><button data-act="sermonHomiletics">설교학 길잡이</button><button data-go="#services">예배</button><button data-go="#worship">예배 순서지</button></div>
      <div class="row noprint sw-bar"><input type="search" id="sq" value="${esc(f.q)}" placeholder="제목·본문·주제·주석·신학 낱말" aria-label="설교 검색" style="min-width:220px">
        <select id="sq-audience" aria-label="청중">${opt('', f.audience, '모든 청중')}${Object.entries(SMN.AUDIENCES).map(([k, v]) => opt(k, f.audience, v)).join('')}</select>
        <select id="sq-season" aria-label="교회력">${opt('', f.season, '모든 절기')}${SMN.SEASONS.filter(Boolean).map(s => opt(s, f.season, s)).join('')}</select>
        <select id="sq-series" aria-label="시리즈">${opt('', f.series, '모든 시리즈')}${series.map(s => opt(s, f.series, s)).join('')}</select>
        <select id="sq-book" aria-label="성경 책">${opt('', f.book, '모든 책')}${books.map(n => opt(n, f.book, SC.bookName(n))).join('')}</select></div>
      <div id="slistx"></div>`);
    const paint = () => {
      const found = SMN.searchSermons(all, SM.q);
      $('#slistx').innerHTML = found.length ? `<ul class="lst sw-list">${found.map(o => { const pr = SMN.progress(o); const sv = o.service_id ? store.service(o.service_id) : null;
        return `<li><a href="#sermon/${o.id}"><b>${esc(o.title)}</b><small>${esc(o.scripture || '본문 미정')} · ${SMN.AUDIENCES[o.audience]}${o.season ? ' · ' + esc(o.season) : ''}${o.series ? ' · ' + esc(o.series) : ''}<br>${o.date ? `${md(o.date)} · ` : ''}진행 ${pr.done}/${pr.total}${sv ? ` · 예배 ${md(sv.date)}` : ''}</small></a>${deptTag(o.dept_id)}
          <span class="row"><button class="sm" data-act="sermonPeek" data-id="${o.id}">참고로 보기</button><button class="sm" data-act="sermonDupList" data-id="${o.id}">복제</button><button class="sm dng" data-act="sermonDelList" data-id="${o.id}">삭제</button></span></li>`; }).join('')}</ul>`
        : `<div class="box pad"><p>${all.length ? '조건에 맞는 설교가 없어요.' : '아직 설교가 없어요. ‘+ 새 설교’로 시작하거나, 예배 화면의 ‘설교 준비’를 눌러 보세요.'}</p></div>`;
    };
    paint();
    $('#sq').oninput = e => { SM.q.q = e.target.value; paint(); };
    for (const k of ['audience', 'season', 'series', 'book']) $(`#sq-${k}`).onchange = e => { SM.q[k] = e.target.value; paint(); };
  }

  // ----- 작업 공간 -----
  function open(id) {
    const o = store.sermon(id); if (!o) { page('✍️', '설교 노트를 찾을 수 없어요', '', '<div class="row"><button data-go="#sermon">목록</button></div>'); return; }
    if (!SM.sm || SM.sm.id !== o.id) { SM.step = o.step || 'start'; SM.focus = false; }
    SM.sm = JSON.parse(JSON.stringify(o));
    for (const k of ['observe', 'interpret', 'theology', 'message', 'compare', 'after']) SM.sm[k] = SM.sm[k] || {};
    SM.sm.notes = SM.sm.notes || []; SM.sm.practice = SM.sm.practice || [];
    draw();
  }
  const val = path => path.split('.').reduce((o, k) => (o ? o[k] : ''), SM.sm) ?? '';
  const setPath = (path, v) => { const ks = path.split('.'); let o = SM.sm; while (ks.length > 1) { const k = ks.shift(); o = o[k] = o[k] || {}; } o[ks[0]] = v; };
  const ta = (path, label, ph = '', rows = 3, max = 1500) => `<label class="f">${esc(label)}<textarea data-s="${path}" rows="${rows}" maxlength="${max}" placeholder="${esc(ph)}">${esc(val(path))}</textarea></label>`;
  const inp = (path, label, attrs = '', hint = '') => `<label class="f">${esc(label)}<input data-s="${path}" value="${esc(val(path))}" ${attrs}>${hint ? `<span class="help hint">${esc(hint)}</span>` : ''}</label>`;
  const sel = (path, label, opts, extra = '') => `<label class="f">${esc(label)}<select data-s="${path}"${extra}>${opts.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(val(path) ?? '') ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
  const beginner = () => SM.sm.mode !== 'expert';

  function draw() {
    const sm = SM.sm;
    page('✍️', '설교 작업대', `${deptTag(sm.dept_id)} <b id="stitle">${esc(sm.title)}</b> <span class="mute small" id="ssave"></span>`,
      `<div class="sw${refOpen ? ' ref-open' : ''}${SM.focus ? ' focus' : ''}" id="sw">
        <nav class="sw-steps noprint" aria-label="설교 준비 단계" id="swsteps"></nav>
        <div class="sw-main" id="swmain"></div>
        <aside class="sw-ref noprint" id="swref" aria-label="참고 영역"></aside>
      </div>`,
      `<button data-go="#sermon">목록</button><button data-sm="ref" aria-pressed="${refOpen}">참고 영역</button><button data-sm="output">문서 출력</button><button data-act="sermonDup">복제</button><button class="dng" data-act="sermonDel">삭제</button>`);
    const host = $('#main');
    host.oninput = onInput; host.onchange = onChange; host.onclick = onClick; host.onkeydown = onKey;
    paintSteps(); paintMain(); paintRef();
  }
  function paintSteps() {
    const el = $('#swsteps'); if (!el) return; const sm = SM.sm; const pr = SMN.progress(sm);
    el.innerHTML = `<div class="seg sw-mode" role="group" aria-label="작업 방식"><button class="sm${beginner() ? ' on' : ''}" data-sm="mode" data-v="beginner" aria-pressed="${beginner()}">초보자</button><button class="sm${beginner() ? '' : ' on'}" data-sm="mode" data-v="expert" aria-pressed="${!beginner()}">전문가</button></div>
      <div class="sw-prog" title="입력이 있는 단계 수예요. 설교의 질을 뜻하지 않아요."><i style="width:${Math.round((pr.done / pr.total) * 100)}%"></i></div><p class="mute small sw-progt">진행 ${pr.done}/${pr.total}</p>
      <ol>${STEPS.map((s, i) => `<li><button type="button" data-sm="step" data-v="${s.key}" class="${SM.step === s.key ? 'on' : ''}${pr.has[s.key] ? ' has' : ''}"${SM.step === s.key ? ' aria-current="step"' : ''}><span class="n">${pr.has[s.key] ? '✓' : i + 1}</span>${esc(s.name)}</button></li>`).join('')}</ol>`;
    const on = $('.sw-steps li button.on'); if (on && el.scrollWidth > el.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  const guideBox = (s, open) => `<details class="sw-guide"${open ? ' open' : ''}><summary>이 단계 안내 — 방법·질문·예시</summary><ul>${s.how.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="small"><b>스스로 묻기</b></p><ul>${s.questions.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="small"><b>작성 예시</b> ${esc(s.example)}</p><details><summary class="small">막혔을 때</summary><p class="small">${esc(s.stuck)}</p></details></details>`;
  function paintMain() {
    const el = $('#swmain'); if (!el || !SM.sm) return; const i = stepIndex(SM.step); const s = STEPS[i];
    el.innerHTML = `<header class="sw-head"><h2>${i + 1}. ${esc(s.name)}</h2>${beginner() ? `<p class="mute">${esc(s.purpose)}</p>` : ''}</header>${beginner() ? guideBox(s, false) : ''}<div class="sw-body">${PANELS[s.key]()}</div>
      <div class="row noprint sw-nav">${i > 0 ? `<button data-sm="step" data-v="${STEPS[i - 1].key}">← ${esc(STEPS[i - 1].name)}</button>` : ''}<span class="sp"></span>${i < STEPS.length - 1 ? `<button class="pri" data-sm="step" data-v="${STEPS[i + 1].key}">${esc(STEPS[i + 1].name)} →</button>` : ''}</div>`;
    if (['structure', 'write'].includes(s.key)) paintBlocks();
    if (s.key === 'start') paintStartInfo();
    if (s.key === 'research') LV.paintPassage($('#spassage'));
    if (s.key === 'message') paintTheme();
  }

  const PANELS = {
    start: () => {
      const sm = SM.sm; const svs = store.services(sm.dept_id).slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
      const series = [...new Set(store.sermons().map(x => x.series).filter(Boolean))];
      return `<div class="sw-grid">${inp('date', '설교 날짜', 'type="date"')}${sel('service_id', '연결할 예배', [['', '연결 안 함'], ...svs.map(x => [x.id, `${md(x.date)} ${x.title}`])])}${sel('dept_id', '부서', deptOpts())}${sel('audience', '청중', Object.entries(SMN.AUDIENCES))}</div>
        <div id="smis"></div>
        ${inp('scripture', '성경 본문', `maxlength="60" placeholder="예: 눅 19:1-10"`, '여러 본문은 ;로 나눠요. 예: 롬 8:1; 요 3:16')}<p class="small" id="sref" aria-live="polite"></p>
        <label class="f">제목 <span class="mute small">(선택 — 연구한 뒤에 정해도 돼요)</span><input data-s="title" maxlength="80" value="${esc(sm.titleAuto ? '' : sm.title)}" placeholder="${esc(SMN.tempTitle(sm))} (임시 제목)"></label>
        <div class="sw-grid">${inp('minutes', '목표 설교 시간(분)', 'type="number" min="0" max="120" inputmode="numeric"')}${sel('season', '교회력·절기', SMN.SEASONS.map(x => [x, x || '해당 없음']))}${inp('series', '설교 시리즈', `maxlength="60" list="dl-series"`)}${inp('topics', '주제·신학 낱말', 'maxlength="200" placeholder="예: 은혜, 환대, 회개"')}</div>
        <datalist id="dl-series">${series.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
        ${ta('purpose', '설교 목적', '이 설교로 무엇을 돕고 싶은가요?', 2, 200)}<p class="small mute">교회력 참고: ${esc(churchLabel(sm.date || today()))}</p><div id="srel"></div>`;
    },
    observe: () => {
      const sm = SM.sm; const g = SMN.genreFor(sm); const info = FORMS_GENRE[g];
      return `${ta('passage', '본문 글귀 — 이용 권한이 있는 성경에서 직접 확인해 옮기기', '앱은 본문을 대신 채우지 않아요. 번역본의 이용 조건을 지켜 주세요.', 6, 3000)}
        ${sel('genre', '이 본문의 문학 형식(책의 갈래로 추천, 바꿀 수 있어요)', [['', info && !sm.genre ? `자동 추천: ${info.name}` : '자동 추천'], ...Object.entries(FORMS_GENRE).map(([k, v]) => [k, v.name])])}
        ${info ? `<div class="sw-note"><b>${esc(info.name)} 연구의 눈</b> <span class="mute">${info.focus.map(esc).join(' · ')}</span><ul>${info.q.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>${ta('genreNotes', '위 질문에 대한 메모', '', 3)}` : '<p class="mute small">‘설교 시작’에서 본문을 적으면 갈래에 맞는 질문이 나와요.</p>'}
        <h3>본문 관찰 <span class="mute small">해석을 섞지 않고, 보이는 것부터</span></h3>${OBSERVE_FIELDS.map(([k, l, ph]) => ta('observe.' + k, l, beginner() ? ph : '', 2)).join('')}`;
    },
    research: () => `<section><h3>이 본문을 다루는 내 주석</h3><div id="spassage"><p class="mute small">찾는 중…</p></div></section>
      <section><h3>연구한 주석 <span class="mute small">${SM.sm.refs.length}권</span></h3>${refRows()}<div class="row noprint"><button class="sm" data-sm="refAdd">+ 자료 직접 추가</button><button class="sm" data-go="#shelf">내 주석 서가</button></div></section>
      ${ctx.related({ deptId: SM.sm.dept_id, text: SM.sm.season || '' })}
      ${compareView()}
      <section><h3>연구 기록 <span class="mute small">직접 인용 · 간접 인용 · 요약 · 내 생각을 나눠요</span></h3>${noteRows()}<button class="sm" data-sm="noteAdd">+ 연구 기록</button></section>
      <section><h3>본문 연구 노트</h3>${RESEARCH_FIELDS.map(([k, l, ph]) => ta('study.' + k, l, ph, 3, 3000)).join('')}${ta('study.sources', '참고 자료·출처', '책·주석·논문의 제목, 저자, 쪽수. 예화·통계의 출처도', 4, 1500)}</section>`,
    theology: () => `<p class="mute small">모든 질문에 답할 필요는 없어요. 이 본문에 맞는 것만 열어 답하고, 근거 절을 붙이세요.</p>
      ${THEOLOGY_QUESTIONS.map(([k, q], i) => `<details class="sw-q"${val('theology.' + k) || (beginner() && i < 2) ? ' open' : ''}><summary>${esc(q)}${val('theology.' + k) ? ' <span class="tag ok">기록함</span>' : ''}</summary>${ta('theology.' + k, '답과 근거 절', '', 3, 1000)}</details>`).join('')}
      <h3>해석과 판단</h3>${INTERPRET_FIELDS.map(([k, l, ph]) => ta('interpret.' + k, l, ph, 3)).join('')}`,
    message: () => `${ta('message.says', MESSAGE_FIELDS[0][1], MESSAGE_FIELDS[0][2], 2, 600)}${ta('message.found', MESSAGE_FIELDS[1][1], MESSAGE_FIELDS[1][2], 2, 600)}${ta('core.question', '청중의 현실과 질문', '이 본문 앞에서 듣는 이가 품을 만한 질문', 2, 400)}
      ${ta('core.idea', '중심 메시지 — 한 문장', beginner() ? '예: 주님은 우리가 올라가기 전에 먼저 우리 이름을 부르신다.' : '', 2, 400)}
      ${ta('message.know', MESSAGE_FIELDS[2][1], '', 2, 600)}${ta('message.respond', MESSAGE_FIELDS[3][1], '', 2, 600)}${ta('core.apply', '적용 한 가지', '이번 주에 할 수 있는 구체적인 응답', 2, 400)}${inp('message.basis', MESSAGE_FIELDS[4][1], 'maxlength="200" placeholder="예: 5절, 10절"')}
      <div id="stheme"></div>`,
    structure: () => {
      const sm = SM.sm; const recs = SMN.recommendForms(sm); const cur = sm.form || recs[0].key; const info = SERMON_FORMS_INFO[cur];
      return `<div class="sw-note"><b>추천 형식</b> <span class="mute small">본문 갈래·청중·절기·시간을 보고 골랐어요. 본문의 실제 흐름은 직접 판단하세요.</span><ul>${recs.map(r => `<li><button class="sm" data-sm="pickForm" data-v="${r.key}">${esc(SMN.STRUCTURES[r.key].name)}</button> <span class="small">${esc(r.reason)}</span></li>`).join('')}</ul></div>
        <div class="row noprint"><select id="s-struct" aria-label="설교 형식">${Object.entries(SMN.STRUCTURES).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select><button class="pri" data-sm="applyStruct">이 형식 적용</button><span class="mute small">쓴 내용은 지워지지 않아요.</span></div>
        ${info ? `<details class="sw-guide"${beginner() ? ' open' : ''}><summary>${esc(SMN.STRUCTURES[cur].name)}의 특징과 작성법</summary><p class="small">${esc(info.feature)}<br><b>어울리는 본문·청중</b> ${esc(info.fit)}<br><b>작성</b> ${esc(info.how)}${info.ex ? `<br><b>구성 예</b> ${esc(info.ex)}` : ''}</p></details>` : ''}
        <div class="row noprint"><b id="ssum"></b><span class="sp"></span><button class="sm" data-sm="allocate">목표 시간에 맞춰 나누기</button></div><div id="slist" class="wlist" role="list"></div><button class="pri noprint" data-sm="addBlock">+ 블록 추가</button>`;
    },
    write: () => `<div class="row noprint sw-bar"><button data-sm="focus" aria-pressed="${SM.focus}">${SM.focus ? '집중 모드 끝내기' : '집중 작성'}</button><button data-sm="revisions">수정 이력·복구</button><button data-sm="insertRefs">참고 문헌을 출처 칸에 넣기</button><span class="sp"></span><span class="mute small" id="scount"></span></div>
      ${SM.sm.core.idea ? `<p class="sw-idea">${esc(SM.sm.core.idea)}</p>` : ''}<div id="slist" class="wlist" role="list"></div><button class="pri noprint" data-sm="addBlock">+ 블록 추가</button>
      <details><summary class="small">참고 자료·출처 칸(예화·인용)</summary>${ta('study.sources', '참고 자료·출처', '', 4, 1500)}</details>`,
    check: () => {
      const sm = SM.sm; const ac = SMN.autoChecks(sm); const sp = SMN.readingSpeed(store.sermons()); const chars = SMN.manuscriptChars(sm);
      return `<h3>작성 진행 점검 <span class="mute small">빠진 것을 알려 줄 뿐, 신학적 정확성이나 설교의 질을 평가하지 않아요</span></h3><ul class="chk">${ac.map(c => `<li class="${c.ok === true ? 'ok' : c.ok === false ? 'no' : 'na'}"><span class="mk" aria-hidden="true">${c.ok === true ? '✓' : c.ok === false ? '✗' : '–'}</span><span><b>${esc(c.label)}</b>${c.detail ? `<br><span class="mute small">${esc(c.detail)}</span>` : ''}</span></li>`).join('')}</ul>
        <h3>직접 확인 <span class="mute small">${SMN.manualDone(sm)}/${SMN.MANUAL_CHECKS.length}</span></h3>${SMN.MANUAL_CHECKS.map(([k, l]) => `<label class="ckrow"><input type="checkbox" data-ck="${k}"${sm.checks[k] ? ' checked' : ''}> ${esc(l)}</label>`).join('')}
        <h3>연습</h3><p class="small">원고 ${chars.toLocaleString()}자 · 예상 낭독 약 ${SMN.readingMin(chars, sp.cpm)}분 <span class="mute">(분당 ${sp.cpm}자 · ${sp.samples ? `연습 기록 ${sp.samples}회로 보정` : '기본값'})</span></p>
        <div class="row noprint"><button class="pri" data-sm="practice">낭독 연습 시작</button><button data-sm="output">문서 출력</button></div>${practiceTable()}`;
    },
    deliver: () => `<p>강단에서는 원고와 시간만 보여요.</p><div class="row noprint"><button class="pri" data-sm="pulpit">강단 모드 열기</button><button data-sm="outputKind" data-v="pulpit">강단용 원고 인쇄</button><button data-sm="outputKind" data-v="teacher">교사용 요약</button></div>
      <p class="help mute small">기기에 따라 화면 자동 꺼짐 방지를 지원하지 않을 수 있어요. 인쇄본을 함께 준비하세요.</p>`,
    after: () => `<div class="sw-grid">${inp('after.date', '설교한 날', 'type="date"')}${inp('after.minutes', '실제 설교 시간(분)', 'type="number" min="0" max="180" inputmode="numeric"')}</div>${AFTER_FIELDS.map(([k, l]) => ta('after.' + k, l, '', 2, 800)).join('')}
      <p class="help mute small">여기에 적은 기록은 그 주의 주간 사역 보고와 인수인계 초안의 ‘평가’에 함께 나와요. 이름·연락처는 적지 마세요.</p>${SM.sm.service_id ? `<button data-go="#service/${SM.sm.service_id}">연결한 예배 기록 열기</button>` : ''}`,
  };

  function paintStartInfo() {
    const sm = SM.sm; const el = $('#sref'); if (el) {
      const p = SC.parseRefs(sm.scripture);
      el.innerHTML = !sm.scripture.trim() ? '' : `${p.refs.length ? `✓ <b>${p.refs.map(SC.rangeText).map(esc).join('; ')}</b>로 읽었어요 · 갈래: ${esc(SC.GENRES[SC.genreOf(p.refs[0].book)] || '')}` : ''}${p.errors.map(e => `<br><span class="warnt">▲ ‘${esc(e.text)}’ — ${esc(e.why)} 확인해 주세요.</span>`).join('')}`;
    }
    const mis = $('#smis'); if (mis) {
      const sv = sm.service_id ? store.service(Number(sm.service_id)) : null; const m = SMN.serviceMismatch(sm, sv);
      const names = { scripture: '본문', title: '제목', date: '날짜' };
      mis.innerHTML = m ? `<div class="callout"><div class="sp"><b>연결한 예배와 달라요</b><br>${Object.entries(m).map(([k, [a, b]]) => `<span class="small">${names[k]}: 설교 ‘${esc(a)}’ / 예배 ‘${esc(b)}’</span>`).join('<br>')}</div><button class="sm" data-sm="fromService">예배 것으로 맞추기</button><button class="sm" data-sm="toService">예배에 설교 것을 반영</button></div>` : '';
    }
    const rel = $('#srel'); if (rel) { const r = SMN.relatedSermons(store.sermons(), sm); rel.innerHTML = r.length ? `<h3>같은 본문을 다룬 이전 설교</h3><ul class="lst">${r.map(x => `<li><span class="sp"><b>${esc(x.title)}</b><small>${esc(x.scripture)}${x.date ? ' · ' + md(x.date) : ''}${SMN.afterLine(x) ? '<br>' + esc(SMN.afterLine(x)) : ''}</small></span><button class="sm" data-act="sermonPeek" data-id="${x.id}">참고로 보기</button></li>`).join('')}</ul>` : ''; }
  }
  function paintTheme() {
    const el = $('#stheme'); if (!el) return; const sm = SM.sm;
    const t = SC.themeCheck({ idea: sm.core.idea, passage: sm.passage, study: RESEARCH_FIELDS.map(([k]) => sm.study[k] || '').join('\n'), blocks: sm.blocks });
    const chip = (w, c) => `<span class="tag ${c}">${esc(w)}</span>`;
    el.innerHTML = !t.keywords.length ? '' : `<div class="sw-note"><b>낱말 겹침 확인</b> <span class="mute small">참고용</span><p class="small">본문·연구 메모에 나오는 낱말: ${t.inText.map(w => chip(w, 'ok')).join(' ') || '없음'}<br>나오지 않는 낱말: ${t.notInText.map(w => chip(w, '')).join(' ') || '없음'}</p><p class="mute small">번역·표현 차이일 수 있어요. 본문의 뜻은 설교자가 판단해요.</p></div>`;
  }

  // ----- 주석 기록·비교 -----
  function refRows() {
    const sm = SM.sm; if (!sm.refs.length) return '<p class="mute small">위의 검색 결과에서 ‘연구에 담기’를 누르거나 직접 추가하세요. 책을 담은 것만으로는 ‘연구함’이 되지 않아요 — 쪽수와 이해한 내용을 적어 주세요.</p>';
    return sm.refs.map((r, i) => `<div class="sw-ref1"><div class="row"><b class="sp">${esc(r.title)}</b><span class="mute small">${esc([r.author, r.series].filter(Boolean).join(' · '))}</span>${SMN.refStudied(r, sm) ? '<span class="tag ok">연구 기록</span>' : '<span class="tag">기록 전</span>'}</div>
      <div class="row noprint"><label class="small">쪽수 <input data-s="refs.${i}.pages" value="${esc(r.pages)}" maxlength="30" style="width:110px" placeholder="예: 112-118"></label><label class="small ckrow"><input type="checkbox" data-cmp="${i}"${r.compare ? ' checked' : ''}> 비교에 넣기</label><span class="sp"></span><button class="sm" data-sm="card" data-v="${i}">연구 카드${r.card ? ` (${Object.keys(r.card).length})` : ''}</button>${r.docId ? `<button class="sm" data-sm="openDoc" data-v="${esc(r.docId)}">원문 열기</button>` : ''}<button class="sm ghost" data-sm="refDel" data-v="${i}" aria-label="기록 지우기">✕</button></div>
      <textarea data-s="refs.${i}.note" rows="2" maxlength="600" placeholder="이 주석의 주장을 내 말로" aria-label="${esc(r.title)} 요약">${esc(r.note)}</textarea></div>`).join('');
  }
  function noteRows() {
    const sm = SM.sm; if (!sm.notes.length) return '<p class="mute small">아직 없어요.</p>';
    const name = id => (sm.refs.find(r => r.id === id) || {}).title;
    return `<ul class="sw-notes">${sm.notes.map((n, i) => `<li class="k-${n.kind}"><div class="row"><span class="tag">${NOTE_KINDS[n.kind]}</span><span class="small mute sp">${n.kind === 'own' ? '' : esc(name(n.ref) || '자료 미지정')}${n.page ? ` · ${esc(n.page)}쪽` : n.kind === 'own' ? '' : ' · 쪽수 없음'}</span><button class="sm ghost noprint" data-sm="noteEdit" data-v="${i}">고치기</button><button class="sm ghost noprint" data-sm="noteDel" data-v="${i}" aria-label="지우기">✕</button></div><p>${n.kind === 'quote' ? `“${esc(n.text)}”` : esc(n.text)}</p></li>`).join('')}</ul>`;
  }
  function compareView() {
    const sm = SM.sm; const list = sm.refs.filter(r => r.compare);
    if (list.length < 2) return `<section><h3>주석 비교</h3><p class="mute small">두 권 이상에 ‘비교에 넣기’를 표시하면 항목별로 나란히 볼 수 있어요.</p></section>`;
    return `<section><h3>주석 비교 <button class="sm noprint" data-sm="outputKind" data-v="compare">보고서 출력</button></h3><div class="tablewrap"><table class="t sw-cmp"><thead><tr><th>항목</th>${list.map(r => `<th>${esc(r.title)}</th>`).join('')}</tr></thead><tbody>${CARD_FIELDS.map(([k, l]) => `<tr><th>${esc(l)}</th>${list.map(r => `<td>${esc((r.card && r.card[k]) || '') || '<span class="mute">기록 없음</span>'}</td>`).join('')}</tr>`).join('')}<tr><th>쪽수</th>${list.map(r => `<td>${esc(r.pages) || '-'}</td>`).join('')}</tr></tbody></table></div>
      <p class="mute small">여러 주석이 같다고 해서 확정되는 것은 아니에요. 근거를 견주어 직접 판단하세요.</p>${COMPARE_FIELDS.map(([k, l]) => ta('compare.' + k, l, '', 2, 1500)).join('')}</section>`;
  }
  function editCard(i) {
    const r = SM.sm.refs[i]; if (!r) return;
    form({ title: `연구 카드 — ${r.title}`, intro: '<p class="mute small">자료를 직접 확인한 내용만 적으세요. 확인하지 못한 주장이나 쪽수는 비워 둡니다.</p>', values: { ...(r.card || {}), pages: r.pages, author: r.author },
      fields: [{ k: 'author', label: '저자' }, { k: 'pages', label: '참조 쪽' }, ...CARD_FIELDS.map(([k, l]) => ({ k, label: l, type: 'textarea' }))],
      onSubmit: o => { r.author = o.author; r.pages = o.pages; r.card = Object.fromEntries(CARD_FIELDS.map(([k]) => [k, o[k]]).filter(([, v]) => String(v || '').trim())); now(); } });
  }
  function editNote(i, preset = {}) {
    const sm = SM.sm; const n = i >= 0 ? sm.notes[i] : { kind: 'summary', ref: '', page: '', text: '', ...preset };
    if (i < 0 && sm.notes.length >= SMN.NOTE_MAX) { toast(`연구 기록은 ${SMN.NOTE_MAX}건까지예요.`, true); return; }
    form({ title: '연구 기록', values: n, fields: [{ k: 'kind', label: '구분', type: 'select', options: Object.entries(NOTE_KINDS) }, { k: 'ref', label: '자료', type: 'select', options: [['', '자료 없음(내 생각)'], ...sm.refs.map(r => [r.id, r.title])] }, { k: 'page', label: '쪽' }, { k: 'text', label: '내용', type: 'textarea', req: true, hint: `직접 인용은 ${SMN.QUOTE_MAX}자까지만 저장해요.` }],
      onSubmit: o => { if (o.kind === 'quote' && o.text.length > SMN.QUOTE_MAX) throw new Error(`직접 인용은 ${SMN.QUOTE_MAX}자까지예요. 짧게 줄이거나 요약으로 바꾸세요.`); const x = { id: n.id, kind: o.kind, ref: o.ref, page: o.page, text: o.text }; if (i >= 0) sm.notes[i] = x; else sm.notes.push(x); now(); } });
  }

  // ----- 블록 -----
  function paintBlocks() {
    const sm = SM.sm; const list = $('#slist'); if (!list) return; const writing = SM.step === 'write';
    list.innerHTML = sm.blocks.length ? sm.blocks.map((b, i) => `<div class="wblk item" data-i="${i}" role="listitem"><button class="whandle noprint" type="button" aria-label="끌어서 순서 바꾸기 (손잡이에서 ↑↓ 키로도 옮겨요)">⠿</button><span class="wno">${i + 1}</span><div class="wbody"><div class="wfields"><label class="wprep" style="flex:2">블록 이름<input data-f="title" value="${esc(b.title)}" maxlength="40" placeholder="예: 첫째 대지"></label><label>분<input data-f="min" type="number" min="0" max="120" inputmode="numeric" value="${b.min || ''}" placeholder="0"></label><span class="wat" data-i="${i}"></span></div>
      ${writing ? `${b.outline ? `<p class="mute small">요점: ${esc(b.outline)}</p>` : ''}<textarea data-f="memo" class="sw-ms" rows="${Math.min(24, Math.max(5, Math.ceil((b.memo || '').length / 60) + 2))}" maxlength="${SMN.LIMITS.memo}" placeholder="${esc(b.guide || '원고')}" aria-label="원고">${esc(b.memo)}</textarea>` : `<textarea data-f="outline" rows="2" maxlength="${SMN.LIMITS.outline}" placeholder="${esc(b.guide || '이 부분의 요점')}" aria-label="요점">${esc(b.outline || '')}</textarea>`}</div>
      <span class="wact noprint"><button type="button" data-w="up" aria-label="위로">↑</button><button type="button" data-w="down" aria-label="아래로">↓</button><button type="button" data-w="del" aria-label="지우기">✕</button></span></div>`).join('') : '<p class="mute">블록이 없어요. ‘+ 블록 추가’나 ‘설교 구성’에서 형식을 적용하세요.</p>';
    if (!list.dataset.drag) { list.dataset.drag = '1'; WS.enableDrag(list, (from, to) => move(from, to)); }
    paintSum();
  }
  function paintSum() {
    const sm = SM.sm; const tot = SMN.totalMin(sm.blocks); const at = SMN.blockTimes(sm.blocks); $$('#slist .wat').forEach(el => { el.textContent = `${at[Number(el.dataset.i)]}분째`; });
    const s = $('#ssum'); if (s) s.textContent = `블록 ${sm.blocks.length}개 · 합계 ${tot}분${sm.minutes ? ` / 목표 ${sm.minutes}분` : ''}`;
    const c = $('#scount'); if (c) { const n = SMN.manuscriptChars(sm); c.textContent = `${n.toLocaleString()}자 · 낭독 약 ${SMN.readingMin(n, SMN.readingSpeed(store.sermons()).cpm)}분`; }
  }
  function move(from, to, focus) { const sm = SM.sm; if (to < 0 || to >= sm.blocks.length) return; sm.blocks = WS.moveBlock(sm.blocks, from, to); paintBlocks(); queue(); if (focus) { const el = $(`#slist .wblk[data-i="${to}"] .whandle`); if (el) el.focus(); } }

  // ----- 오른쪽 참고 영역 -----
  function paintRef() {
    const el = $('#swref'); if (!el || !SM.sm) return; const sm = SM.sm; const s = STEPS[stepIndex(SM.step)];
    const tabs = [['guide', '안내'], ['notes', '연구 노트'], ['books', '주석']];
    el.innerHTML = `<div class="row"><span class="seg" role="group" aria-label="참고 자료">${tabs.map(([k, l]) => `<button class="sm${SM.ref === k ? ' on' : ''}" data-sm="refTab" data-v="${k}" aria-pressed="${SM.ref === k}">${l}</button>`).join('')}</span><span class="sp"></span><button class="sm ghost" data-sm="ref" aria-label="참고 영역 닫기">✕</button></div><div id="swrefbody"></div>`;
    const body = $('#swrefbody');
    if (SM.ref === 'guide') body.innerHTML = `${guideBox(s, true)}<button class="sm" data-act="sermonHomiletics">설교학 길잡이</button>`;
    else if (SM.ref === 'notes') {
      const block = (title, defs, obj) => { const rows = defs.filter(d => String((obj && obj[d[0]]) || '').trim()); return rows.length ? `<h4>${title}</h4>${rows.map(d => `<p class="small"><b>${esc(d[1])}</b><br>${esc(obj[d[0]])}</p>`).join('')}` : ''; };
      body.innerHTML = `${sm.core.idea ? `<p class="sw-idea">${esc(sm.core.idea)}</p>` : ''}${block('관찰', OBSERVE_FIELDS, sm.observe)}${block('본문 연구', RESEARCH_FIELDS, sm.study)}${block('해석', INTERPRET_FIELDS, sm.interpret)}${block('신학적 해석', THEOLOGY_QUESTIONS, sm.theology)}${sm.notes.length ? `<h4>연구 기록</h4>${noteRows()}` : ''}${sm.passage ? `<details><summary class="small">옮겨 둔 본문</summary><p class="small pre">${esc(sm.passage)}</p></details>` : ''}` || '<p class="mute small">아직 기록이 없어요.</p>';
      if (!body.textContent.trim()) body.innerHTML = '<p class="mute small">아직 기록이 없어요.</p>';
    } else LV.paintPassage(body, true);
  }

  // ----- 입력 -----
  function onInput(e) {
    const el = e.target; const sm = SM.sm; if (!sm) return;
    if (el.dataset.f) { const w = el.closest('.wblk'); const b = w && sm.blocks[Number(w.dataset.i)]; if (!b) return; b[el.dataset.f] = el.dataset.f === 'min' ? Math.max(0, Math.min(120, Math.round(Number(el.value) || 0))) : el.value; paintSum(); queue(); return; }
    const path = el.dataset.s; if (!path || el.tagName === 'SELECT') return;
    if (path === 'title') { sm.title = el.value; sm.titleAuto = !el.value.trim(); }
    else setPath(path, path === 'minutes' ? Math.max(0, Math.min(120, Math.round(Number(el.value) || 0))) : el.value);
    if (['scripture', 'date', 'title'].includes(path)) paintStartInfo();
    if (path.startsWith('core.')) paintTheme();
    queue();
  }
  function onChange(e) {
    const el = e.target; const sm = SM.sm; if (!sm) return;
    if (el.dataset.ck) { if (el.checked) sm.checks[el.dataset.ck] = true; else delete sm.checks[el.dataset.ck]; now(); paintMain(); paintSteps(); return; }
    if (el.dataset.cmp !== undefined) { sm.refs[Number(el.dataset.cmp)].compare = el.checked; now(); paintMain(); return; }
    const path = el.dataset.s; if (!path) { if (el.id === 's-struct') { sm.form = el.value; now(); paintMain(); } return; }
    if (el.tagName === 'SELECT') {
      if (path === 'dept_id') { sm.dept_id = Number(el.value); sm.service_id = null; }
      else if (path === 'service_id') { sm.service_id = el.value ? Number(el.value) : null; const sv = sm.service_id ? store.service(sm.service_id) : null; if (sv) { const f = SMN.fromService(sv); sm.date = f.date; if (!sm.scripture) sm.scripture = f.scripture; if (sm.titleAuto && f.title) { sm.title = f.title; sm.titleAuto = false; } } }
      else setPath(path, el.value);
      now(); paintMain();
    } else if (path === 'date') { now(); paintMain(); }
    paintSteps();
  }
  function onKey(e) { const bl = e.target.closest && e.target.closest('.wblk'); if (bl && e.target.classList.contains('whandle') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const i = Number(bl.dataset.i); move(i, i + (e.key === 'ArrowUp' ? -1 : 1), true); } }
  function setStep(k) { flush(); SM.step = k; SM.sm.step = k; queue(); paintSteps(); paintMain(); paintRef(); const m = $('#swmain'); if (m) m.scrollIntoView({ block: 'start' }); }
  async function onClick(e) {
    const sm = SM.sm; if (!sm) return;
    const w = e.target.closest('button[data-w]');
    if (w) { const i = Number(w.closest('.wblk').dataset.i); const x = sm.blocks[i]; if (w.dataset.w === 'up') move(i, i - 1); else if (w.dataset.w === 'down') move(i, i + 1); else { if ((x.memo.trim() || (x.outline || '').trim()) && !(await ask(`‘${x.title || '이 블록'}’을 지울까요? 적어 둔 내용도 함께 지워져요. 직전 상태는 수정 이력에 남겨요.`, '지우기'))) return; await keep(); sm.blocks.splice(i, 1); paintBlocks(); queue(); } return; }
    if (e.target.closest('[data-lib]')) { LV.click(e); return; }
    const b = e.target.closest('[data-sm]'); if (!b) return; const v = b.dataset.v;
    const A = {
      step: () => setStep(v),
      mode: () => { sm.mode = v; setPref(MODE_KEY, v); now(); paintSteps(); paintMain(); },
      ref: () => { refOpen = !refOpen; setPref(REF_KEY, refOpen ? '1' : '0'); $('#sw').classList.toggle('ref-open', refOpen); $$('[data-sm=ref][aria-pressed]').forEach(x => x.setAttribute('aria-pressed', refOpen)); },
      refTab: () => { SM.ref = v; paintRef(); },
      fromService: () => { const sv = store.service(Number(sm.service_id)); if (!sv) return; if (sv.scripture) sm.scripture = sv.scripture; if (sv.sermon_title) { sm.title = sv.sermon_title; sm.titleAuto = false; } sm.date = sv.date; now(); paintMain(); },
      toService: () => { now(); try { store.pushSermonToService(sm.id); toast('예배의 본문·설교 제목을 바꿨어요.'); } catch (err) { toast(err.message, true); } paintMain(); },
      refAdd: () => form({ title: '연구 자료 추가', fields: [{ k: 'title', label: '책·자료 제목', req: true }, { k: 'author', label: '저자' }, { k: 'series', label: '시리즈' }, { k: 'pages', label: '쪽' }], onSubmit: o => { if (sm.refs.length >= SMN.REF_MAX) throw new Error(`자료는 ${SMN.REF_MAX}권까지예요.`); sm.refs.push({ ...o, note: '' }); now(); } }),
      refDel: async () => { const r = sm.refs[Number(v)]; if (!(await ask(`‘${r.title}’의 연구 기록(쪽수·요약·카드)을 지울까요?`, '지우기'))) return; sm.refs.splice(Number(v), 1); now(); open(sm.id); },
      card: () => editCard(Number(v)), noteAdd: () => editNote(-1), noteEdit: () => editNote(Number(v)),
      noteDel: async () => { if (!(await ask('이 연구 기록을 지울까요?', '지우기'))) return; sm.notes.splice(Number(v), 1); now(); open(sm.id); },
      openDoc: () => LV.openAt(v),
      pickForm: () => { sm.form = v; now(); paintMain(); },
      applyStruct: async () => { const k = $('#s-struct').value; await keep(); sm.blocks = SMN.applyStructure(sm.blocks, k); sm.form = k; if (sm.minutes) { const a = SMN.allocate(sm.blocks, sm.minutes); sm.blocks.forEach((x, i) => { x.min = a[i]; }); } now(); open(sm.id); toast('형식을 적용했어요. 쓴 내용은 남아 있어요.'); },
      allocate: () => { if (!sm.minutes) { toast('‘설교 시작’에서 목표 시간을 먼저 정해 주세요.', true); return; } const a = SMN.allocate(sm.blocks, sm.minutes); sm.blocks.forEach((x, i) => { x.min = a[i]; }); paintBlocks(); queue(); },
      addBlock: () => { if (sm.blocks.length >= SMN.BLOCK_MAX) { toast(`블록은 ${SMN.BLOCK_MAX}개까지예요.`, true); return; } sm.blocks.push(SMN.newBlock('', 0)); paintBlocks(); const t = $$('#slist [data-f=title]').pop(); if (t) t.focus(); },
      focus: () => { SM.focus = !SM.focus; $('#sw').classList.toggle('focus', SM.focus); document.body.classList.toggle('sw-focus', SM.focus); paintMain(); },
      revisions: () => revisions(),
      insertRefs: () => { const add = sm.refs.map(r => `- ${SMN.refLine(r)}`).filter(l => !sm.study.sources.includes(l)); if (!add.length) { toast('넣을 새 참고 문헌이 없어요.'); return; } sm.study.sources = [sm.study.sources.trim(), ...add].filter(Boolean).join('\n').slice(0, SMN.LIMITS.sources); now(); paintMain(); toast('출처 칸에 넣었어요.'); },
      practice: () => practice(), pulpit: () => pulpit(), output: () => output(), outputKind: () => output(v),
    };
    if (A[b.dataset.sm]) await A[b.dataset.sm]();
  }

  // ----- 수정 이력 -----
  async function keep() { try { if (SM.sm.uid) await lib.keepRevision(SM.sm.uid, snapshot(), { force: true }); } catch { /* 이력은 보조 기능 */ } }
  async function revisions() {
    let list; try { await keep(); list = await lib.revisions(SM.sm.uid); } catch (e) { toast(e.message, true); return; }
    const d = modal(`<div class="dlg wide"><h3>원고 수정 이력</h3><p class="mute small">이 기기에만 보관해요(최근 20개). 복구하기 전의 상태도 이력에 남아요.</p>${list.length ? `<ul class="lst">${list.map(r => { const x = JSON.parse(r.body); return `<li><span class="sp"><b>${new Date(r.at).toLocaleString('ko-KR')}</b><small>${esc(x.title)} · 블록 ${x.blocks.length}개 · ${SMN.manuscriptChars(x).toLocaleString()}자</small></span><button class="sm" data-rev="${r.key}">이 상태로 복구</button></li>`; }).join('')}</ul>` : '<p>아직 이력이 없어요.</p>'}<div class="dlg-foot"><button data-x>닫기</button></div></div>`);
    $('[data-x]', d).onclick = () => d.close();
    $$('[data-rev]', d).forEach(btn => { btn.onclick = async () => { const r = list.find(x => String(x.key) === btn.dataset.rev); const x = JSON.parse(r.body); await keep(); Object.assign(SM.sm, { blocks: x.blocks, core: x.core }); now(); d.close(); open(SM.sm.id); toast('복구했어요.'); }; });
  }

  // ----- 연습 -----
  function practiceTable() {
    const p = SM.sm.practice; if (!p.length) return '';
    return `<h4>연습 기록</h4>${p.slice().reverse().map((x, i) => `<details${i === 0 ? ' open' : ''}><summary>${md(x.at)} · 실제 ${clock(x.total)}${SM.sm.minutes ? ` / 목표 ${SM.sm.minutes}분 (${x.total > SM.sm.minutes * 60 ? `${clock(x.total - SM.sm.minutes * 60)} 넘음` : '목표 안'})` : ''}</summary><table class="t"><thead><tr><th>구간</th><th>목표</th><th>실제</th></tr></thead><tbody>${x.sections.map(s => `<tr${s.planned && s.sec > s.planned * 60 * 1.15 ? ' class="over"' : ''}><td>${esc(s.title)}</td><td>${s.planned ? s.planned + '분' : '-'}</td><td>${clock(s.sec)}${s.planned && s.sec > s.planned * 60 * 1.15 ? ' · 초과' : ''}</td></tr>`).join('')}</tbody></table></details>`).join('')}`;
  }
  function practice() {
    const sm = SM.sm; if (!sm.blocks.length) { toast('먼저 구조 블록을 만들어 주세요.', true); return; }
    let i = 0, start = Date.now(), mark = Date.now(), outline = false; const secs = [];
    const d = modal('<div class="dlg wide sw-practice"></div>'); const box = $('.dlg', d);
    const paint = () => { const b = sm.blocks[i]; box.innerHTML = `<h3>낭독 연습 <span class="mute small">${i + 1}/${sm.blocks.length}</span></h3><div class="row"><b class="sw-clock" id="pt"></b><span class="mute" id="ps"></span><span class="sp"></span><button class="sm" data-p="view">${outline ? '원고 보기' : '개요 보기'}</button></div><h4>${esc(b.title || '(이름 없음)')} ${b.min ? `<span class="mute small">목표 ${b.min}분</span>` : ''}</h4><div class="sw-text">${esc((outline ? b.outline || b.memo.split('\n')[0] : b.memo || b.outline) || '(내용 없음)')}</div><div class="dlg-foot"><button data-p="stop">그만두기</button><button class="pri" data-p="next">${i < sm.blocks.length - 1 ? '다음 구간' : '마치고 저장'}</button></div>`; tick(); };
    const tick = () => { const t = $('#pt', box); if (!t) return; t.textContent = clock((Date.now() - start) / 1000); const s = (Date.now() - mark) / 1000; const b = sm.blocks[i]; const p = $('#ps', box); p.textContent = `이 구간 ${clock(s)}`; p.classList.toggle('warnt', !!b.min && s > b.min * 60); };
    const timer = setInterval(tick, 500); d.addEventListener('close', () => clearInterval(timer));
    box.onclick = e => {
      const k = e.target.closest('[data-p]'); if (!k) return; if (k.dataset.p === 'view') { outline = !outline; paint(); return; } if (k.dataset.p === 'stop') { d.close(); return; }
      const b = sm.blocks[i]; secs.push({ title: b.title, planned: b.min, sec: Math.round((Date.now() - mark) / 1000) }); mark = Date.now();
      if (i < sm.blocks.length - 1) { i++; paint(); return; }
      const total = Math.round((Date.now() - start) / 1000); if (total > 0) { sm.practice = [...sm.practice, { at: today(), total, chars: SMN.manuscriptChars(sm), sections: secs }].slice(-SMN.PRACTICE_MAX); now(); } d.close(); paintMain(); toast(`연습 기록을 저장했어요 (${clock(total)}).`);
    };
    paint();
  }

  // ----- 강단 모드 -----
  function pulpit() {
    const sm = SM.sm; if (!sm.blocks.length) { toast('먼저 원고를 만들어 주세요.', true); return; }
    let cfg = { size: 22, line: 1.8, dark: false, outline: false }; try { cfg = { ...cfg, ...JSON.parse(pref(PULPIT_KEY, '{}')) }; } catch { /* 기본값 */ }
    const d = modal(`<div class="pulpit"><div class="pbar"><button data-p="close">나가기</button><select data-p="jump" aria-label="구간 이동">${sm.blocks.map((b, i) => `<option value="${i}">${i + 1}. ${esc(b.title || '(이름 없음)')}</option>`).join('')}</select><button data-p="outline"></button><button data-p="smaller" aria-label="글자 작게">가−</button><button data-p="bigger" aria-label="글자 크게">가+</button><button data-p="line" aria-label="줄 간격">줄 간격</button><button data-p="dark">밝기</button><button data-p="timer">시작</button><b class="sw-clock">0:00</b>${sm.minutes ? `<span class="small">/ ${sm.minutes}분</span>` : ''}<span class="small" data-p="wake"></span></div><div class="ptext" tabindex="0"></div><div class="pfoot"><button data-p="prev">← 이전 구간</button><button data-p="next">다음 구간 →</button></div></div>`);
    d.classList.add('pulpit-dlg'); const box = $('.pulpit', d); const text = $('.ptext', d); let cur = 0, elapsed = 0, since = 0, lock = null;
    const apply = () => { box.classList.toggle('dark', cfg.dark); text.style.fontSize = cfg.size + 'px'; text.style.lineHeight = cfg.line; $('[data-p=outline]', d).textContent = cfg.outline ? '전체 원고' : '개요'; setPref(PULPIT_KEY, JSON.stringify(cfg)); };
    const body = () => { text.innerHTML = sm.blocks.map((b, i) => `<section data-b="${i}"><h3>${esc(b.title)}${b.min ? ` <small>${b.min}분</small>` : ''}</h3><div class="pre">${esc((cfg.outline ? b.outline || b.memo.split('\n')[0] : b.memo || b.outline) || '')}</div></section>`).join(''); };
    const go = i => { cur = Math.max(0, Math.min(sm.blocks.length - 1, i)); const s = $(`[data-b="${cur}"]`, text); if (s) s.scrollIntoView({ block: 'start' }); $('[data-p=jump]', d).value = cur; };
    const timer = setInterval(() => { const t = elapsed + (since ? (Date.now() - since) / 1000 : 0); $('.sw-clock', d).textContent = clock(t); $('.sw-clock', d).classList.toggle('warnt', !!sm.minutes && t > sm.minutes * 60); }, 500);
    const wake = async () => { const w = $('[data-p=wake]', d); if (!navigator.wakeLock) { w.textContent = '화면 꺼짐 방지 미지원'; return; } try { lock = await navigator.wakeLock.request('screen'); w.textContent = '화면 켜짐 유지'; } catch { w.textContent = '화면 꺼짐 방지 안 됨'; } };
    const again = () => { if (document.visibilityState === 'visible' && d.open) wake(); };
    document.addEventListener('visibilitychange', again);
    d.addEventListener('close', () => { clearInterval(timer); document.removeEventListener('visibilitychange', again); if (lock) lock.release().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
    d.addEventListener('change', e => { if (e.target.dataset.p === 'jump') go(Number(e.target.value)); });
    d.addEventListener('click', e => {
      const k = e.target.closest('button[data-p]'); if (!k) return; const p = k.dataset.p;
      if (p === 'close') d.close(); else if (p === 'bigger') cfg.size = Math.min(48, cfg.size + 2); else if (p === 'smaller') cfg.size = Math.max(14, cfg.size - 2); else if (p === 'line') cfg.line = cfg.line >= 2.4 ? 1.5 : Math.round((cfg.line + 0.3) * 10) / 10; else if (p === 'dark') cfg.dark = !cfg.dark; else if (p === 'outline') { cfg.outline = !cfg.outline; body(); go(cur); } else if (p === 'prev') go(cur - 1); else if (p === 'next') go(cur + 1);
      else if (p === 'timer') { if (since) { elapsed += (Date.now() - since) / 1000; since = 0; k.textContent = '계속'; } else { since = Date.now(); k.textContent = '멈춤'; } }
      if (p !== 'close') apply();
    });
    body(); apply(); wake(); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }

  // ----- 문서 출력 -----
  const blocksHtml = bs => bs.map(b => (b.t === 'title' ? `<h1>${esc(b.text)}</h1>` : b.t === 'h' ? `<h2>${esc(b.text)}</h2>` : b.t === 'table' ? `<table><thead><tr>${b.head.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p class="${b.align === 'center' ? 'c' : ''}${b.small ? ' s' : ''}">${esc(b.text)}</p>`)).join('');
  function output(kind = 'manuscript') {
    flush();
    const d = modal(`<div class="dlg wide"><h3>문서 출력</h3><div class="row"><select data-o="kind" aria-label="문서 종류">${Object.entries(SMN.DOC_KINDS).map(([k, v]) => `<option value="${k}"${k === kind ? ' selected' : ''}>${v}</option>`).join('')}</select><button class="pri" data-o="print">인쇄·PDF 저장</button><button data-o="hwpx">한글(HWPX)</button><button data-o="copy">글 복사</button><span class="sp"></span><button data-x>닫기</button></div><p class="mute small">PDF는 인쇄 창에서 ‘PDF로 저장’을 고르세요. 성경 본문 글귀는 넣지 않아요.</p><div class="sw-doc"></div></div>`);
    const k = () => $('[data-o=kind]', d).value; const paint = () => { $('.sw-doc', d).innerHTML = blocksHtml(SMN.docBlocks(k(), SM.sm)); };
    $('[data-o=kind]', d).onchange = paint; $('[data-x]', d).onclick = () => d.close(); paint();
    $('[data-o=hwpx]', d).onclick = () => downloadHwpx(`${SM.sm.title} ${SMN.DOC_KINDS[k()]}`, SMN.docBlocks(k(), SM.sm));
    $('[data-o=copy]', d).onclick = () => copyText($('.sw-doc', d).innerText);
    $('[data-o=print]', d).onclick = () => { const html = blocksHtml(SMN.docBlocks(k(), SM.sm)); const kindNow = k(); d.close(); printDoc(html, kindNow); };
  }
  function printDoc(html, kind) {
    const el = document.createElement('div'); el.id = 'printdoc'; el.className = `k-${kind}`; el.innerHTML = html; document.body.appendChild(el); document.body.classList.add('printing-doc');
    const clean = () => { el.remove(); document.body.classList.remove('printing-doc'); window.removeEventListener('afterprint', clean); };
    window.addEventListener('afterprint', clean); setTimeout(() => window.print(), 50);
  }

  // ----- 동작(app.js 의 data-act) -----
  const actions = {
    sermonNew: () => {
      const d = did() || store.depts()[0].id;
      form({ title: '새 설교', submit: '시작하기', intro: '<p class="mute small">본문만 적어도 시작할 수 있어요. 제목은 나중에 정해도 돼요.</p>', values: { dept_id: d, mode: pref(MODE_KEY, 'beginner'), date: today(), minutes: 20 },
        fields: [{ k: 'scripture', label: '성경 본문', ph: '예: 눅 19:1-10' }, { k: 'date', label: '설교 날짜', type: 'date' }, { k: 'dept_id', label: '부서', type: 'select', options: deptOpts() }, { k: 'audience', label: '청중', type: 'select', options: Object.entries(SMN.AUDIENCES) }, { k: 'minutes', label: '목표 시간(분)', type: 'number' }, { k: 'title', label: '제목(선택)' }, { k: 'mode', label: '작업 방식(언제든 바꿔요)', type: 'select', options: [['beginner', '초보자 — 단계별 안내'], ['expert', '전문가 — 자유롭게']] }],
        onSubmit: o => { setPref(MODE_KEY, o.mode); const id = store.saveSermon({ ...o, dept_id: Number(o.dept_id), blocks: [] }); SM.sm = null; location.hash = '#sermon/' + id; } });
    },
    sermonForService: d => { const sid = Number(d.id); const s = store.service(sid); if (!s) return; const have = store.sermonOfService(sid); if (have) { location.hash = '#sermon/' + have.id; return; } const season = SMN.SEASONS.find(x => x && churchLabel(s.date).includes(x)) || ''; const key = /대림|성탄/.test(season) ? 'advent' : ctx.sermonKey(s); const id = store.sermonForService(sid, SMN.starterBlocks(key), { season, form: key, mode: pref(MODE_KEY, 'beginner') }); SM.sm = null; location.hash = '#sermon/' + id; },
    sermonPeek: d => { const o = store.sermon(Number(d.id)); if (!o) return; const m = modal(`<div class="dlg wide"><h3>참고: ${esc(o.title)}</h3><div class="sw-doc">${blocksHtml([...SMN.docBlocks('manuscript', o), ...(SMN.afterLine(o) ? [{ t: 'h', text: '설교 뒤 기록' }, { t: 'p', text: SMN.afterLine(o) }] : [])])}</div><div class="dlg-foot"><button data-x>닫기</button><button class="pri" data-go2>이 설교 열기</button></div></div>`); $('[data-x]', m).onclick = () => m.close(); $('[data-go2]', m).onclick = () => { m.close(); location.hash = '#sermon/' + o.id; }; },
    sermonDupList: d => { const id = store.duplicateSermon(Number(d.id)); toast('복제했어요.'); location.hash = '#sermon/' + id; },
    sermonDelList: async d => { const o = store.sermon(Number(d.id)); if (o && await ask(`‘${o.title}’ 설교를 지울까요? 되돌릴 수 없어요.`, '삭제')) { store.deleteSermon(o.id); render(); } },
    sermonDup: () => { flush(); const id = store.duplicateSermon(SM.sm.id); toast('복제했어요. 복제본을 열었어요.'); location.hash = '#sermon/' + id; },
    sermonDel: async () => { const o = SM.sm; if (o && await ask(`‘${o.title}’ 설교를 지울까요? 되돌릴 수 없어요.`, '삭제')) { clearTimeout(SM.timer); SM.timer = null; store.deleteSermon(o.id); SM.sm = null; location.hash = '#sermon'; } },
    sermonHomiletics: () => { const m = modal(`<div class="dlg wide"><h3>설교학 길잡이</h3><p class="mute small">${esc(METHOD_NOTE)}</p>${HOMILETICS.map(h => `<details><summary>${esc(h.title)}</summary><ul>${h.body.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('')}<div class="dlg-foot"><button data-x>닫기</button></div></div>`); $('[data-x]', m).onclick = () => m.close(); },
  };
  function leave() { document.body.classList.remove('sw-focus'); const m = $('#main'); if (m) { m.oninput = m.onchange = m.onclick = m.onkeydown = null; } }
  return { view: id => (id ? open(id) : (SM.sm = null, list())), shelf: () => LV.shelf(), actions: { ...actions, ...LV.actions }, flush, leave };
}
