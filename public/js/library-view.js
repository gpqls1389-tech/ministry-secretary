// 개인 주석 서가 화면(MB12.40): 서지 관리, 파일·폴더 등록과 색인, 본문·낱말 검색, 원문 위치 열기, 연구 노트 연결.
// 파일과 색인은 이 기기에만 두고(library.js), 서지 정보만 기존 저장소에 둔다. 외부 서비스로 보내지 않는다.
import * as SC from './scripture.js';
import { NATURES, NOTE_KINDS, seriesNature } from './sermon-guides.js';
import { SUPPORTED, KIND_LABEL, searchIndex, certain } from './libindex.js';
import { renderPdfPage } from './library.js';
import { REF_MAX, NOTE_MAX, QUOTE_MAX } from './sermon.js';

const rid = () => Math.random().toString(36).slice(2, 8);
const SHOW = 200;
const STATUS = { indexed: '색인됨', scan: '글자 없음(스캔본) · 직접 색인', restricted: '복사 제한 자료 · 직접 색인' };

export function makeLibraryUI(ctx) {
  const { store, $, $$, esc, page, form, modal, ask, toast, render, IC, lib, current, queue, repaint } = ctx;
  const F = { q: '', testament: '', book: '', series: '', nature: '', fav: false, ref: '', word: '' };
  const safeDocs = async () => { try { return await lib.docs(); } catch { return []; } };
  const shelfOf = doc => store.shelf().find(x => x.docId === doc.id) || null;
  const natureLine = (shelf, doc) => {
    if (shelf && shelf.natures) return `<span class="small mute">연구 성격(내가 분류): ${shelf.natures.map(k => esc(NATURES[k] || k)).join(', ')}</span>`;
    const g = seriesNature(`${doc.series} ${doc.title}`); return g ? `<span class="small mute">${esc(g.series)} 시리즈의 일반 성격(추정): ${g.natures.map(k => NATURES[k]).join(', ')}</span>` : '';
  };
  const where = (h, seg) => `${seg ? esc(seg) : `위치 ${h.seg}`}`;
  const segName = (doc, n) => (/\.pdf$/i.test(doc.name) ? `PDF ${n}쪽` : /\.epub$/i.test(doc.name) ? `EPUB 구역 ${n}` : `구역 ${n}`);
  async function printedOf(docId, n) { const s = (await lib.segments(docId))[n - 1]; return s ? s.printed : ''; }

  function hitRows(res, canAdd) {
    return res.map(({ doc, hits, total }) => `<li class="sw-hit"><div><b>${esc(doc.title)}</b> <span class="mute small">${esc([(shelfOf(doc) || {}).author, doc.series].filter(Boolean).join(' · '))}</span><br>${natureLine(shelfOf(doc), doc)}</div>
      <ul>${hits.map(h => { const target = h.target || h.seg; return `<li><span class="sp"><b>${esc(SC.rangeText(h))}</b> · ${esc(segName(doc, target))}${h.page ? ` · 책 ${esc(h.page)}쪽(목차)` : ` <span data-printed="${esc(doc.id)}:${target}"></span>`}${h.end && h.end > h.seg ? ` ~ ${h.end}` : ''}<br><span class="small">${esc(h.title || '')}</span> <span class="tag ${certain(h) ? 'ok' : 'warn'}">${KIND_LABEL[h.kind]}${h.kind === 'head' && h.guess ? ' · 책 이름 추정' : ''}</span></span>
        <button class="sm" data-lib="open" data-doc="${esc(doc.id)}" data-seg="${target}">원문 열기</button>${canAdd ? `<button class="sm" data-lib="add" data-doc="${esc(doc.id)}" data-seg="${target}">연구에 담기</button>` : ''}</li>`; }).join('')}</ul>${total > hits.length ? `<p class="mute small">이 자료의 다른 위치 ${total - hits.length}곳</p>` : ''}</li>`).join('');
  }
  async function fillPrinted(root) { for (const el of $$('[data-printed]', root)) { const [id, n] = el.dataset.printed.split(':'); const p = await printedOf(id, Number(n)); el.textContent = p ? `· 책 ${p}쪽(추정)` : '· 책 쪽 번호 확인 필요'; } }

  // 설교 본문을 다루는 내 자료
  async function paintPassage(el, compact = false) {
    if (!el) return; const sm = current(); const { refs } = SC.parseRefs(sm ? sm.scripture : '');
    if (!refs.length) { el.innerHTML = '<p class="mute small">‘설교 시작’에서 본문을 적으면 그 본문을 다루는 자료를 찾아요.</p>'; return; }
    const docs = await safeDocs(); const res = searchIndex(docs, refs, { limit: compact ? 3 : 6 });
    const hitIds = new Set(res.map(r => r.doc.id)); const books = [...new Set(refs.map(r => r.book))];
    const others = store.shelf().filter(x => !(x.docId && hitIds.has(x.docId)) && x.books.some(b => books.includes(b)));
    if (!el.isConnected) return;
    el.innerHTML = `<p class="small mute">${refs.map(SC.rangeText).map(esc).join('; ')} · 색인한 자료 ${docs.length}개 중 ${res.length}개에서 찾음</p>
      ${res.length ? `<ul class="sw-hits">${hitRows(res, true)}</ul>` : `<p class="small">${docs.length ? '색인에서 이 본문을 찾지 못했어요. 자료의 ‘색인 관리’에서 직접 색인을 더할 수 있어요.' : '아직 색인한 파일이 없어요. ‘내 주석 서가’에서 파일을 등록하세요.'}</p>`}
      ${others.length ? `<details><summary class="small">서가에만 있는 이 책의 자료 ${others.length}권(내용 색인 없음)</summary><ul class="shelflist">${others.slice(0, 60).map(x => `<li class="shelfrow"><span class="sp">${esc(x.title)} <span class="mute small">${esc(x.series)}</span></span><button class="sm" data-lib="addShelf" data-id="${x.id}">연구에 담기</button></li>`).join('')}</ul></details>` : ''}
      ${compact ? '' : '<div class="row noprint"><input type="search" data-libq placeholder="자료 안에서 낱말 찾기(한국어·영어·헬라어·히브리어)" aria-label="자료 낱말 검색" style="flex:1"><button class="sm" data-lib="word">찾기</button></div><div data-libres></div>'}`;
    fillPrinted(el);
  }
  function addRef(title, extra, pageNo) {
    const sm = current(); if (!sm) return null;
    let r = sm.refs.find(x => (extra.docId && x.docId === extra.docId) || (!extra.docId && x.title === title && x.series === (extra.series || '')));
    if (!r) { if (sm.refs.length >= REF_MAX) { toast(`연구 자료는 ${REF_MAX}권까지예요.`, true); return null; } r = { id: rid(), title: title.slice(0, 60), series: '', pages: '', note: '', ...extra }; sm.refs.push(r); }
    if (pageNo) { const have = r.pages.split(/,\s*/).filter(Boolean); if (!have.includes(pageNo)) r.pages = [...have, pageNo].join(', ').slice(0, 30); }
    queue(); return r;
  }
  async function addFromDoc(docId, seg) {
    const doc = await lib.doc(docId); if (!doc) return null; const sh = shelfOf(doc) || {}; const p = await printedOf(docId, seg);
    return addRef(doc.title, { docId, series: doc.series, ...(sh.author ? { author: sh.author } : {}), ...(sh.publisher ? { publisher: sh.publisher } : {}), ...(sh.year ? { year: sh.year } : {}), ...(sh.natures ? { natures: sh.natures } : {}) }, p || segName(doc, seg));
  }

  async function click(e) {
    const b = e.target.closest('[data-lib]'); if (!b) return; const k = b.dataset.lib;
    if (k === 'open') viewer(b.dataset.doc, Number(b.dataset.seg));
    else if (k === 'add') { if (await addFromDoc(b.dataset.doc, Number(b.dataset.seg))) { toast('연구 자료에 담았어요. 읽고 이해한 내용을 적어 주세요.'); repaint(); } }
    else if (k === 'addShelf') { const x = store.shelf().find(v => v.id === Number(b.dataset.id)); if (x && addRef(x.title, { series: x.series, ...(x.author ? { author: x.author } : {}), ...(x.natures ? { natures: x.natures } : {}) })) { toast('연구 자료에 담았어요.'); repaint(); } }
    else if (k === 'word') { const root = b.closest('.row').parentElement; await wordSearch($('[data-libq]', root).value, $('[data-libres]', root), true); }
  }
  async function wordSearch(q, out, canAdd) {
    if (!q.trim()) { out.innerHTML = ''; return; } out.innerHTML = '<p class="mute small">찾는 중…</p>';
    let res; try { res = await lib.search(q); } catch (e) { out.innerHTML = `<p class="warnt">${esc(e.message)}</p>`; return; }
    out.innerHTML = res.length ? `<ul class="sw-hits">${res.map(({ doc, hits }) => `<li class="sw-hit"><b>${esc(doc.title)}</b><ul>${hits.map(h => `<li><span class="sp">${esc(h.label)}${h.printed ? ` · 책 ${esc(h.printed)}쪽(추정)` : ''}<br><span class="small">${esc(h.snippet)}</span></span><button class="sm" data-lib="open" data-doc="${esc(doc.id)}" data-seg="${h.seg}">원문 열기</button>${canAdd ? `<button class="sm" data-lib="add" data-doc="${esc(doc.id)}" data-seg="${h.seg}">연구에 담기</button>` : ''}</li>`).join('')}</ul></li>`).join('')}</ul>` : '<p class="mute small">찾지 못했어요.</p>';
  }

  // 원문 위치 보기
  async function viewer(docId, start) {
    let doc, segs, blob; try { doc = await lib.doc(docId); segs = await lib.segments(docId); blob = await lib.file(docId); } catch (e) { toast(e.message, true); return; }
    if (!doc) { toast('이 기기에는 그 자료가 없어요. 서가에서 파일을 다시 등록해 주세요.', true); return; }
    const isPdf = /\.pdf$/i.test(doc.name) && !!blob; const total = Math.max(1, doc.pages || segs.length); let n = Math.max(1, Math.min(total, start || 1)); let asText = !isPdf;
    const sm = current();
    const d = modal(`<div class="dlg wide sw-view"><h3>${esc(doc.title)}</h3><div class="row"><button class="sm" data-v="prev">← 앞</button><input type="number" data-v="n" min="1" max="${total}" style="width:90px" aria-label="위치 번호"><span class="small">/ ${total}</span><button class="sm" data-v="next">뒤 →</button>${isPdf ? '<button class="sm" data-v="mode"></button>' : ''}<span class="sp"></span><button class="sm" data-x>닫기</button></div>
      <p class="small mute" data-v="label"></p><div class="sw-page"></div>
      ${sm ? `<details><summary>이 위치를 연구 기록에 남기기</summary><div class="row"><select data-v="kind" aria-label="구분">${Object.entries(NOTE_KINDS).map(([k, v]) => `<option value="${k}"${k === 'summary' ? ' selected' : ''}>${v}</option>`).join('')}</select><span class="mute small">직접 인용은 ${QUOTE_MAX}자까지. 글을 끌어 선택한 뒤 ‘선택한 글 넣기’</span><button class="sm" data-v="sel">선택한 글 넣기</button></div><textarea data-v="text" rows="3" aria-label="기록 내용"></textarea><button class="sm pri" data-v="save">기록 저장</button></details>` : ''}
      <details><summary>이 위치를 본문 색인에 직접 추가</summary><div class="row"><input data-v="ref" placeholder="예: 눅 19:1-10" aria-label="본문" style="flex:1"><button class="sm" data-v="index">색인에 추가</button></div></details></div>`);
    let selected = '';
    const paint = async () => {
      const s = segs[n - 1]; $('[data-v=n]', d).value = n; $('[data-v=label]', d).textContent = `${segName(doc, n)}${s && s.label && !/\.pdf$/i.test(doc.name) ? ` · ${s.label}` : ''}${s && s.printed ? ` · 책 ${s.printed}쪽(추정)` : ' · 책 쪽 번호는 원문에서 확인하세요'}`;
      const m = $('[data-v=mode]', d); if (m) m.textContent = asText ? '쪽 모양 보기' : '글자 보기';
      const box = $('.sw-page', d);
      if (!asText) { box.innerHTML = '<canvas></canvas>'; try { await renderPdfPage(blob, n, $('canvas', box), Math.min(760, box.clientWidth || 600)); } catch (e) { box.textContent = e.message; } }
      else box.innerHTML = s && s.lines.length ? `<div class="pre">${esc(s.lines.join('\n'))}</div>` : `<p class="mute">글자를 읽을 수 없는 위치예요. ${blob ? '원본 파일을 직접 확인해 주세요.' : '원본 파일을 보관하지 않았어요.'}</p>`;
    };
    d.addEventListener('mouseup', () => { const t = String(window.getSelection() || '').trim(); if (t) selected = t; });
    d.addEventListener('touchend', () => { const t = String(window.getSelection() || '').trim(); if (t) selected = t; });
    d.addEventListener('change', e => { if (e.target.dataset.v === 'n') { n = Math.max(1, Math.min(total, Number(e.target.value) || 1)); paint(); } });
    d.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) { d.close(); return; }
      const v = (e.target.closest('button[data-v]') || {}).dataset; if (!v) return;
      if (v.v === 'prev' && n > 1) { n--; paint(); } else if (v.v === 'next' && n < total) { n++; paint(); } else if (v.v === 'mode') { asText = !asText; paint(); }
      else if (v.v === 'sel') { if (!selected) { toast('‘글자 보기’에서 옮길 글을 먼저 선택하세요.', true); return; } $('[data-v=text]', d).value = selected.slice(0, QUOTE_MAX); $('[data-v=kind]', d).value = 'quote'; }
      else if (v.v === 'save') {
        const text = $('[data-v=text]', d).value.trim(); const kind = $('[data-v=kind]', d).value; if (!text) { toast('내용을 적어 주세요.', true); return; }
        if (kind === 'quote' && text.length > QUOTE_MAX) { toast(`직접 인용은 ${QUOTE_MAX}자까지예요.`, true); return; }
        const cur = current(); cur.notes = cur.notes || []; if (cur.notes.length >= NOTE_MAX) { toast(`연구 기록은 ${NOTE_MAX}건까지예요.`, true); return; }
        const p = (await printedOf(docId, n)) || segName(doc, n); const r = kind === 'own' ? null : await addFromDoc(docId, n); if (kind !== 'own' && !r) return;
        cur.notes.push({ id: rid(), kind, ref: r ? r.id : '', page: p, text }); queue(); $('[data-v=text]', d).value = ''; toast('연구 노트에 저장했어요.'); repaint();
      } else if (v.v === 'index') { if (await addManual(docId, $('[data-v=ref]', d).value, n)) { $('[data-v=ref]', d).value = ''; toast('색인에 추가했어요.'); } }
    });
    paint();
  }
  async function addManual(docId, text, seg, title = '') {
    const { refs, errors } = SC.parseRefs(text); if (!refs.length || errors.length) { toast(errors[0] ? `‘${errors[0].text}’ ${errors[0].why}` : '본문 장·절을 적어 주세요.', true); return false; }
    const doc = await lib.doc(docId); doc.entries = [...refs.map(r => ({ ...r, seg, kind: 'manual', title })), ...(doc.entries || [])]; await lib.putDoc(doc); return true;
  }
  async function manage(docId) {
    const doc = await lib.doc(docId); if (!doc) return;
    const d = modal('<div class="dlg wide"></div>'); const box = $('.dlg', d);
    const paint = async () => {
      const x = await lib.doc(docId); const es = x.entries || [];
      box.innerHTML = `<h3>색인 관리 — ${esc(x.title)}</h3><p class="mute small">${STATUS[x.status] || ''} · ${x.pages}개 위치 · 색인 ${es.length}건</p>
        <div class="row"><input data-m="ref" placeholder="본문 예: 눅 19:1-10" aria-label="본문" style="flex:2"><input data-m="seg" type="number" min="1" placeholder="${/\.pdf$/i.test(x.name) ? 'PDF 쪽' : '구역'}" aria-label="위치" style="width:90px"><input data-m="title" placeholder="소제목(선택)" aria-label="소제목" style="flex:1"><button class="sm pri" data-m="add">직접 색인 추가</button></div>
        <ul class="lst">${es.slice(0, 150).map((e, i) => `<li><span class="sp"><b>${esc(SC.rangeText(e))}</b> · ${esc(segName(x, e.target || e.seg))}<small>${KIND_LABEL[e.kind]} · ${esc(e.title || '')}</small></span><button class="sm ghost" data-m="del" data-i="${i}" aria-label="색인 지우기">✕</button></li>`).join('')}</ul>${es.length > 150 ? `<p class="mute small">앞의 150건만 보여요(전체 ${es.length}건).</p>` : ''}
        <div class="dlg-foot"><button data-m="re">책 분류로 다시 색인</button><button data-m="open">원문 열기</button><button data-x>닫기</button></div>`;
    };
    d.addEventListener('close', () => render());
    d.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) { d.close(); return; }
      const b = e.target.closest('[data-m]'); if (!b || b.tagName !== 'BUTTON') return; const m = b.dataset.m;
      if (m === 'add') { const seg = Number($('[data-m=seg]', d).value); if (!(seg >= 1)) { toast('위치(쪽) 번호를 적어 주세요.', true); return; } if (await addManual(docId, $('[data-m=ref]', d).value, seg, $('[data-m=title]', d).value.trim().slice(0, 80))) paint(); }
      else if (m === 'del') { const x = await lib.doc(docId); x.entries.splice(Number(b.dataset.i), 1); await lib.putDoc(x); paint(); }
      else if (m === 're') { const sh = shelfOf(doc); await lib.reindex(docId, sh ? sh.books : undefined); toast('다시 색인했어요. 직접 색인은 그대로예요.'); paint(); }
      else if (m === 'open') viewer(docId, 1);
    });
    paint();
  }

  // 파일 등록(증분): 같은 내용은 건너뛴다
  function importFiles(files) {
    const usable = files.filter(f => SUPPORTED.test(f.name) && !f.name.startsWith('.'));
    if (!usable.length) { toast('색인할 수 있는 파일(pdf·epub·txt·docx·hwpx)이 없어요.', true); return; }
    const size = Math.round(usable.reduce((a, f) => a + f.size, 0) / 1048576);
    const d = modal(`<div class="dlg"><h3>자료 등록 — ${usable.length}개 (${size}MB)</h3><p class="small">파일의 글자와 본문 색인을 <b>이 기기 안에서만</b> 만들고 보관해요. 서버나 외부 서비스로 보내지 않아요. 암호·DRM·복사 제한은 풀지 않아요.</p>
      <label class="ckrow"><input type="checkbox" data-i="ok"> 내가 이용할 권한이 있는 자료예요. (책을 소장해도 복제·공유가 모두 허용되는 것은 아니에요.)</label><label class="ckrow"><input type="checkbox" data-i="keep" checked> 원본 파일도 이 기기에 보관(원문 쪽 보기에 필요)</label><label class="ckrow"><input type="checkbox" data-i="public"> 공개 저작물(자유 이용 자료)로 표시</label><p class="small" data-i="log" aria-live="polite"></p><div class="dlg-foot"><button data-x>닫기</button><button class="pri" data-i="go">등록</button></div></div>`);
    let running = false, stop = false;
    d.addEventListener('close', () => { stop = true; render(); });
    $('[data-x]', d).onclick = () => d.close();
    $('[data-i=go]', d).onclick = async e => {
      if (running) return; if (!$('[data-i=ok]', d).checked) { toast('이용 권한을 확인해 주세요.', true); return; }
      running = true; e.target.disabled = true; const log = $('[data-i=log]', d); const keepFile = $('[data-i=keep]', d).checked; const rights = $('[data-i=public]', d).checked ? 'public' : '';
      let ok = 0, dup = 0, manual = 0; const failed = [];
      for (const [i, f] of usable.entries()) {
        if (stop) break; const path = f.webkitRelativePath || f.name; const meta = SC.parseShelfPaths([path])[0] || { title: f.name.replace(SUPPORTED, ''), series: '', books: SC.detectBooks(f.name) };
        const say = t => { log.textContent = `${i + 1}/${usable.length} ${f.name} ${t}`; }; say('읽는 중…');
        try {
          const r = await lib.add(f, { ...meta, path, keepFile }, (p, t) => say(`${p}/${t}쪽`));
          if (r.duplicate) dup++; else { ok++; if (r.doc.status !== 'indexed') manual++; }
          const have = store.shelf().find(x => x.docId === r.doc.id) || store.shelf().find(x => x.title === meta.title && x.series === meta.series);
          if (have) store.updateShelf(have.id, { docId: r.doc.id, file: path, ...(rights ? { rights } : {}) }); else store.addShelf([{ ...meta, docId: r.doc.id, file: path, rights }]);
        } catch (err) { failed.push(`${f.name}: ${err.name === 'QuotaExceededError' ? '기기 저장 공간이 부족해요.' : err.message}`); }
      }
      log.innerHTML = `새로 색인 ${ok}개 · 이미 있던 자료 ${dup}개${manual ? ` · 직접 색인이 필요한 자료 ${manual}개` : ''}${failed.length ? `<br>${failed.slice(0, 8).map(esc).join('<br>')}` : ''}`;
    };
  }

  function editBib(id) {
    const x = store.shelf().find(v => v.id === id); if (!x) return;
    const field = (k, label, extra = '') => `<label class="f">${label}<input name="${k}" value="${esc(x[k] || '')}" ${extra}></label>`;
    const d = modal(`<form class="dlg wide" method="dialog"><h3>서지 정보</h3><p class="mute small">파일 이름에서 읽은 정보는 추정이에요. 책의 판권면을 보고 확인해 주세요.</p><div class="sw-grid">${field('title', '책 제목', 'required maxlength="60"')}${field('author', '저자')}${field('editor', '편집자')}${field('publisher', '출판사')}${field('year', '출판 연도')}${field('edition', '판본')}${field('series', '시리즈', 'maxlength="30"')}${field('isbn', 'ISBN')}${field('lang', '언어')}</div>
      <label class="f">다루는 성경 책(쉼표로)<input name="books" value="${esc(x.books.map(SC.bookName).join(', '))}"></label><label class="f">태그(쉼표로)<input name="tags" value="${esc((x.tags || []).join(', '))}"></label>
      <fieldset><legend class="small">연구 성격(최대 6) — 시리즈 일반론이 아니라 이 저자의 실제 접근을 확인해 고르세요</legend>${Object.entries(NATURES).map(([k, v]) => `<label class="ckrow inline"><input type="checkbox" name="nat" value="${k}"${(x.natures || (seriesNature(`${x.series} ${x.title}`) || {}).natures || []).includes(k) ? ' checked' : ''}> ${v}</label>`).join('')}</fieldset>
      ${field('file', '파일 위치')}<label class="f">이용 조건·메모<input name="memo" value="${esc(x.memo || '')}" maxlength="300"></label><label class="ckrow"><input type="checkbox" name="public"${x.rights === 'public' ? ' checked' : ''}> 공개 저작물</label><label class="ckrow"><input type="checkbox" name="verified"${x.verified ? ' checked' : ''}> 서지 정보를 직접 확인했어요</label>
      <div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri">저장</button></div></form>`);
    $('[data-x]', d).onclick = () => d.close();
    $('form', d).onsubmit = async e => {
      e.preventDefault(); const fd = new FormData(e.target); const names = String(fd.get('books')).split(',').map(s => s.trim()).filter(Boolean); const books = names.map(SC.bookId);
      if (books.some(b => !b)) { toast(`성경 책 이름을 알 수 없어요: ${names.filter((_, i) => !books[i]).join(', ')}`, true); return; }
      try {
        const patch = Object.fromEntries(['title', 'author', 'editor', 'publisher', 'year', 'edition', 'series', 'isbn', 'lang', 'file', 'memo'].map(k => [k, fd.get(k)]));
        store.updateShelf(id, { ...patch, books, tags: String(fd.get('tags')).split(','), natures: fd.getAll('nat').slice(0, 6), rights: fd.get('public') ? 'public' : '', verified: !!fd.get('verified') });
        if (x.docId) { const doc = await lib.doc(x.docId).catch(() => null); if (doc) { const changed = doc.books.join() !== books.join(); doc.title = fd.get('title'); doc.series = fd.get('series'); await lib.putDoc(doc); if (changed) await lib.reindex(doc.id, books); } }
        d.close(); render();
      } catch (err) { toast(err.message, true); }
    };
  }

  function shelf() {
    const all = store.shelf(); const series = [...new Set(all.map(x => x.series).filter(Boolean))].sort(); const books = [...new Set(all.flatMap(x => x.books))].sort((a, b) => a - b);
    const opt = (v, cur, label) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
    page('📚', '내 주석 서가', '서지 정보는 계정 데이터에, 파일과 본문 색인은 이 기기에만 보관해요.',
      `<div class="row noprint sw-bar"><button class="pri" data-s="files">파일 등록·색인</button><button data-s="dir">폴더 일괄 등록</button><button data-s="names">폴더에서 이름만 가져오기</button><button data-act="shelfPaste">이름 붙여 넣기</button><button data-act="shelfAdd">직접 추가</button><button data-go="#sermon">설교 작업대</button></div>
      <input type="file" id="lib-files" multiple accept=".pdf,.epub,.txt,.docx,.hwpx" hidden><input type="file" id="lib-dir" webkitdirectory multiple hidden><input type="file" id="shelf-dir" webkitdirectory multiple hidden>
      <div class="callout"><span class="ci">${IC.alert}</span><div class="sp small">개인 연구용 기능이에요. 파일은 서버로 올라가지 않고 이 브라우저(프로그램)에만 저장돼서 <b>다른 기기에는 보이지 않아요</b>. 브라우저 데이터를 지우면 색인도 지워지니 원본은 따로 보관하세요.</div></div>
      <section><h3>본문으로 찾기 · 낱말로 찾기</h3><div class="row"><input id="lib-ref" value="${esc(F.ref)}" placeholder="본문 예: 눅 19:1-10" aria-label="본문 검색" style="flex:1"><button data-s="ref">본문 검색</button></div><div class="row"><input id="lib-word" value="${esc(F.word)}" placeholder="낱말(한국어·영어·헬라어·히브리어)" aria-label="낱말 검색" style="flex:1"><button data-s="word">낱말 검색</button></div><div id="lib-res" aria-live="polite"></div></section>
      <section><h3>서가 <span class="mute small">${all.length}권</span></h3><div class="row sw-bar"><input type="search" id="f-q" value="${esc(F.q)}" placeholder="제목·저자·태그" aria-label="서가 검색"><select id="f-testament" aria-label="구약·신약">${opt('', F.testament, '구약·신약 전체')}${opt('ot', F.testament, '구약')}${opt('nt', F.testament, '신약')}</select><select id="f-book" aria-label="성경 책">${opt('', F.book, '모든 책')}${books.map(n => opt(n, F.book, SC.bookName(n))).join('')}</select><select id="f-series" aria-label="시리즈">${opt('', F.series, '모든 시리즈')}${series.map(s => opt(s, F.series, s)).join('')}</select><select id="f-nature" aria-label="연구 성격">${opt('', F.nature, '모든 연구 성격')}${Object.entries(NATURES).map(([k, v]) => opt(k, F.nature, v)).join('')}</select><label class="ckrow"><input type="checkbox" id="f-fav"${F.fav ? ' checked' : ''}> 즐겨찾기만</label></div><div id="lib-list"></div></section>
      <div class="row noprint"><span class="mute small" id="lib-usage"></span><span class="sp"></span><button class="sm dng" data-s="wipe">이 기기의 파일·색인 모두 지우기</button>${all.length ? '<button class="sm dng" data-act="shelfClear">서지 목록 비우기</button>' : ''}</div>`);
    let docs = [];
    const paint = () => {
      const q = F.q.trim().toLowerCase();
      const found = all.filter(x => (!q || `${x.title} ${x.author || ''} ${(x.tags || []).join(' ')}`.toLowerCase().includes(q)) && (!F.testament || [F.testament, 'both'].includes(SC.testamentOf(x.books))) && (!F.book || x.books.includes(Number(F.book))) && (!F.series || x.series === F.series) && (!F.nature || (x.natures || (seriesNature(`${x.series} ${x.title}`) || {}).natures || []).includes(F.nature)) && (!F.fav || x.fav))
        .sort((a, b) => a.series.localeCompare(b.series, 'ko') || a.title.localeCompare(b.title, 'ko'));
      const el = $('#lib-list'); if (!el) return;
      el.innerHTML = found.length ? `<ul class="lst">${found.slice(0, SHOW).map(x => { const doc = docs.find(d => d.id === x.docId); return `<li><button class="sm ghost" data-s="fav" data-id="${x.id}" aria-pressed="${!!x.fav}" aria-label="즐겨찾기">${x.fav ? '★' : '☆'}</button><span class="sp"><b>${esc(x.title)}</b><small>${esc([x.author, x.series, x.publisher, x.year].filter(Boolean).join(' · ') || '서지 정보 없음')}<br>${x.books.length ? x.books.slice(0, 5).map(SC.bookName).join(', ') + (x.books.length > 5 ? ` 외 ${x.books.length - 5}` : '') : '성경 책 미분류'}${x.tags ? ' · #' + x.tags.map(esc).join(' #') : ''}${x.rights === 'public' ? ' · 공개 저작물' : ''}</small></span>
        ${x.verified ? '' : '<span class="tag warn">서지 확인 필요</span>'}${doc ? `<span class="tag ${doc.status === 'indexed' ? 'ok' : ''}">${STATUS[doc.status]}</span><button class="sm" data-s="open" data-doc="${esc(doc.id)}">열기</button><button class="sm" data-s="manage" data-doc="${esc(doc.id)}">색인 관리</button>` : `<span class="tag">${x.docId ? '이 기기에 파일 없음' : '이름만'}</span>`}<button class="sm" data-s="edit" data-id="${x.id}">정보</button><button class="sm ghost" data-s="del" data-id="${x.id}" aria-label="지우기">✕</button></li>`; }).join('')}</ul>${found.length > SHOW ? `<p class="mute small">${found.length}권 중 ${SHOW}권을 보여요. 검색·분류로 좁혀 주세요.</p>` : ''}` : `<p class="mute">${all.length ? '조건에 맞는 자료가 없어요.' : '서가가 비어 있어요.'}</p>`;
    };
    paint(); safeDocs().then(d => { docs = d; paint(); });
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { const el = $('#lib-usage'); if (el && e.quota) el.textContent = `기기 저장 공간 ${Math.round(e.usage / 1048576)}MB 사용 / 약 ${Math.round(e.quota / 1073741824)}GB 가능`; }).catch(() => {});
    const pick = (id, fn) => { $(id).onchange = e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) fn(files); }; };
    pick('#lib-files', importFiles); pick('#lib-dir', importFiles); pick('#shelf-dir', files => confirmNames(SC.parseShelfPaths(files.map(f => f.webkitRelativePath || f.name)), files.length));
    $('#f-q').oninput = e => { F.q = e.target.value; paint(); };
    for (const k of ['testament', 'book', 'series', 'nature']) $(`#f-${k}`).onchange = e => { F[k] = e.target.value; paint(); };
    $('#f-fav').onchange = e => { F.fav = e.target.checked; paint(); };
    const byRef = async () => { F.ref = $('#lib-ref').value; const out = $('#lib-res'); const { refs, errors } = SC.parseRefs(F.ref); if (!refs.length || errors.length) { out.innerHTML = `<p class="warnt">${esc(errors[0] ? `‘${errors[0].text}’ ${errors[0].why}` : '본문을 적어 주세요.')}</p>`; return; } const res = searchIndex(await safeDocs(), refs); out.innerHTML = res.length ? `<ul class="sw-hits">${hitRows(res, false)}</ul>` : '<p class="mute small">색인에서 찾지 못했어요.</p>'; fillPrinted(out); };
    const byWord = () => { F.word = $('#lib-word').value; return wordSearch(F.word, $('#lib-res'), false); };
    $('#lib-ref').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) byRef(); }; $('#lib-word').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) byWord(); };
    $('#main').onclick = async e => {
      if (e.target.closest('[data-lib]')) { click(e); return; }
      const b = e.target.closest('button[data-s]'); if (!b) return; const k = b.dataset.s; const id = Number(b.dataset.id);
      if (k === 'files') $('#lib-files').click(); else if (k === 'dir') $('#lib-dir').click(); else if (k === 'names') $('#shelf-dir').click();
      else if (k === 'ref') byRef(); else if (k === 'word') byWord(); else if (k === 'open') viewer(b.dataset.doc, 1); else if (k === 'manage') manage(b.dataset.doc); else if (k === 'edit') editBib(id);
      else if (k === 'fav') { const x = all.find(v => v.id === id); store.updateShelf(id, { fav: !x.fav }); render(); }
      else if (k === 'del') { const x = all.find(v => v.id === id); if (!(await ask(`‘${x.title}’을 서가에서 지울까요?${x.docId ? ' 이 기기의 파일과 색인도 지워요.' : ''} 설교에 적은 연구 기록은 남아요.`, '지우기'))) return; if (x.docId) await lib.remove(x.docId).catch(() => {}); store.deleteShelf(id); render(); }
      else if (k === 'wipe') { if (!(await ask('이 기기에 보관한 주석 파일·본문 색인·원고 수정 이력을 모두 지울까요? 서지 목록과 설교 노트는 남아요.', '모두 지우기'))) return; try { await lib.clear(); toast('지웠어요.'); } catch (err) { toast(err.message, true); } render(); }
    };
  }
  async function confirmNames(items, total) {
    if (!items.length) { toast('가져올 책 파일(pdf·epub·docx·hwp·txt)이 없어요.', true); return; }
    const withBook = items.filter(x => x.books.length).length;
    if (!(await ask(`책 파일 ${items.length}개를 찾았어요(전체 ${total}개 중). 성경 책 이름을 찾은 것 ${withBook}개, 못 찾은 일반 자료 ${items.length - withBook}개.\n파일 이름과 폴더 이름만 서가에 담고, 내용은 읽지 않아요. 담을까요?`, '서가에 담기'))) return;
    try { const r = store.addShelf(items); toast(`${r.added}권을 담았어요${r.skipped ? ` (이미 있는 ${r.skipped}권은 건너뜀)` : ''}.`); render(); } catch (e) { toast(e.message, true); }
  }
  const actions = {
    shelfPaste: () => form({ title: '파일 이름 붙여 넣기', submit: '확인', intro: '<p class="help mute small">줄마다 하나씩, 폴더 이름과 함께 붙여도 돼요. 예: WBC/누가복음.pdf</p>', fields: [{ k: 'text', label: '파일 이름', type: 'textarea', req: true }], onSubmit: o => { const lines = o.text.split(/\r?\n/).filter(x => x.trim()); setTimeout(() => confirmNames(SC.parseShelfPaths(lines), lines.length), 0); } }),
    shelfAdd: () => form({ title: '서가에 직접 추가', fields: [{ k: 'title', label: '책 제목', req: true, ph: '예: 누가복음 (WBC)' }, { k: 'author', label: '저자' }, { k: 'series', label: '시리즈' }, { k: 'books', label: '다루는 성경 책', ph: '예: 누가복음', hint: '비우면 제목에서 찾아요.' }], onSubmit: o => { const named = String(o.books || '').split(',').map(s => SC.bookId(s.trim())).filter(Boolean); store.addShelf([{ title: o.title, author: o.author, series: o.series, books: named.length ? named : SC.detectBooks(`${o.title} ${o.books}`) }]); } }),
    shelfClear: async () => { if (await ask('서지 목록의 모든 항목을 지울까요? 설교에 기록한 연구 자료는 남아요.', '비우기')) { store.clearShelf(); render(); } },
  };
  // 설교 본문을 다루는 첫 위치부터 연다
  async function openAt(docId) { const sm = current(); const doc = await lib.doc(docId).catch(() => null); const [hit] = doc && sm ? searchIndex([doc], SC.parseRefs(sm.scripture).refs, { limit: 1 }) : []; return viewer(docId, hit ? hit.hits[0].target || hit.hits[0].seg : 1); }
  return { paintPassage, click, viewer, openAt, shelf, actions };
}
