// 우리 교회 화면(Phone-Business 1단계): 활동 소식 · 사역 자료실 · 구성원. 서버는 /api/church, 모든 글자는 esc()를 거친다.
import { linkify, hasPersonalInfo, agoText } from './community.js';
import { SHARE_KINDS, SHARE_ICON, SHARE_NOTICE, listSources, buildShare, shareText, importShare } from './churchshare.js';

export function makeChurch({ $, $$, esc, page, toast, ask, modal, A, UI, store, api }) {
  const S = (UI.church = UI.church || { tab: 'news', kind: '', dept: '', q: '', mine: false, info: null, items: [], next: 0 });
  const fail = e => toast(e && e.message ? e.message : '문제가 생겼어요. 잠시 뒤에 다시 해 주세요.', true);
  const body = t => `<div class="cbody">${linkify(esc(t))}</div>`;
  const TITLE = ['⛪', '우리 교회', '우리 교회 사역자들과 사역 소식과 자료를 나누는 공간이에요. 교회 초대를 받은 사람만 볼 수 있어요.'];
  const show = (html, actions = '') => page(TITLE[0], S.info && S.info.church ? S.info.church.name : TITLE[1], TITLE[2], html, actions);
  // 응답이 늦게 와도 다른 화면을 덮어쓰지 않게, 그리기 시작할 때의 주소를 기억한다
  let seq = 0;
  async function load(draw) {
    if (A.mode !== 'account') return page(TITLE[0], TITLE[1], TITLE[2], '<div class="callout"><div class="sp">우리 교회 나눔은 <b>로그인한 계정</b>에서만 쓸 수 있어요. 지금처럼 이 기기에만 저장하는 방식에서는 다른 사람과 자료를 주고받을 수 없어요.</div></div>');
    const my = ++seq; const at = location.hash; const alive = () => my === seq && location.hash === at;
    show('<p class="mute">불러오는 중…</p>');
    try { const info = await api.info(); if (!alive()) return; S.info = info; if (!info.church) return drawJoin(); await draw(alive); }
    catch (e) { if (alive()) { show(`<div class="callout bad"><div class="sp">${esc(e.message === 'api-missing' ? '서버에 연결되지 않았어요.' : e.message)}</div><button class="sm" data-retry>다시 불러오기</button></div>`); $('[data-retry]').onclick = () => load(draw); } }
  }
  // 대화상자 안의 폼: 저장에 실패하면 닫지 않고 이유를 보여 준다
  function form(title, inner, label, onSubmit) {
    const d = modal(`<form class="dlg" method="dialog"><h3>${esc(title)}</h3>${inner}<div class="err" role="alert"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri" type="submit">${esc(label)}</button></div></form>`);
    $('[data-x]', d).onclick = () => d.close(); const f = $('form', d); let busy = false;
    f.addEventListener('input', () => { d.dataset.dirty = '1'; });
    f.onsubmit = async ev => { ev.preventDefault(); if (busy) return; busy = true; $('.err', d).textContent = ''; try { if ((await onSubmit(new FormData(f), d)) !== false) d.close(); } catch (e) { $('.err', d).textContent = e.message; } busy = false; };
    return d;
  }
  const piiOk = async t => !hasPersonalInfo(t) || ask('전화번호나 주민등록번호로 보이는 숫자가 들어 있어요. 우리 교회 구성원에게 보여도 되는 내용인가요?', '그대로 올리기');
  const input = (name, label, attrs = '', hint = '') => `<label class="f">${esc(label)}<input name="${name}" ${attrs}>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</label>`;
  const POLICY = '<p class="small">교회 구성원에게 내 이름과 내가 올린 글·자료가 보여요. <a href="/privacy.html" target="_blank" rel="noopener">개인정보처리방침</a></p>';
  const showCode = code => modal(`<div class="dlg"><h3>교회 초대 코드</h3><p style="font-size:1.5rem;font-weight:700;letter-spacing:2px;user-select:all">${esc(code)}</p><p class="small">함께할 분에게 알려 주세요. 계정이 없는 분은 가입 화면의 ‘초대 코드’에, 계정이 있는 분은 ‘우리 교회’에서 입력하면 돼요.<br><b>이 코드는 지금만 보여요.</b> 잊었으면 구성원 화면에서 새로 만들 수 있어요(이전 코드는 못 쓰게 돼요).</p><div class="dlg-foot"><button data-copy>복사</button><button class="pri" data-x>닫기</button></div></div>`);
  function openCode(code) { const d = showCode(code); $('[data-x]', d).onclick = () => d.close(); $('[data-copy]', d).onclick = () => navigator.clipboard.writeText(code).then(() => toast('복사했어요'), () => toast('코드를 길게 눌러 복사해 주세요.', true)); }

  function drawJoin() {
    show(`<div class="cols"><div class="card"><h3>초대 코드로 참여</h3><p class="mute small">교회 관리자에게 받은 코드를 입력하세요.</p><button class="pri" data-join>참여하기</button></div>
      <div class="card"><h3>교회 공간 만들기</h3><p class="mute small">우리 교회 공간이 아직 없다면 만들 수 있어요. 만든 사람이 관리자가 돼요.</p><button data-create>만들기</button></div></div>`);
    $('[data-join]').onclick = () => form('교회 공간에 참여', input('code', '교회 초대 코드', 'required autocomplete="off" placeholder="XXXX-XXXX-XXXX"') + input('person', '내 이름(구성원에게 보여요)', 'required maxlength="20"') + POLICY, '참여하기',
      async f => { await api.join(f.get('code'), f.get('person')); toast('참여했어요'); load(drawMain); });
    $('[data-create]').onclick = () => form('교회 공간 만들기', input('name', '교회 이름', 'required maxlength="30"') + input('person', '내 이름(구성원에게 보여요)', 'required maxlength="20"') + POLICY, '만들기',
      async f => { const r = await api.create(f.get('name'), f.get('person')); load(drawMain).then(() => openCode(r.code)); });
  }

  const TABS = [['news', '활동 소식'], ['lib', '사역 자료실'], ['people', '구성원']];
  async function drawMain(alive) {
    const actions = S.tab === 'news' ? '<button class="pri" data-new="post">+ 소식 올리기</button>' : S.tab === 'lib' ? '<button class="pri" data-new="share">+ 자료 나누기</button>' : '';
    show(`<div class="tabs" role="tablist">${TABS.map(([k, l]) => `<a data-tab="${k}" class="${S.tab === k ? 'on' : ''}" role="tab">${l}</a>`).join('')}</div><div id="churchbox"><p class="mute">불러오는 중…</p></div>`, actions);
    $$('[data-tab]').forEach(a => { a.onclick = () => { S.tab = a.dataset.tab; load(drawMain); }; });
    const nb = $('[data-new]'); if (nb) nb.onclick = () => (nb.dataset.new === 'post' ? newPost() : newShare());
    await ({ news: drawNews, lib: drawLib, people: drawPeople })[S.tab](alive);
  }
  const who = r => `${esc(r.author)}${r.mine ? ' (나)' : ''}${r.dept ? ' · ' + esc(r.dept) : ''} · ${agoText(r.at)}`;
  const empty = (t, s) => `<div class="empty"><p><b>${t}</b></p><p class="mute small">${s}</p></div>`;
  async function pager(alive, fetcher, card, none) {
    const box = $('#churchlist'); let items = []; let next = 0;
    const step = async before => {
      const r = await fetcher(before); if (!alive()) return; items = before ? items.concat(r.items) : r.items; next = r.next;
      box.innerHTML = items.length ? items.map(card).join('') + (next ? '<p><button data-more>더 보기</button></p>' : '') : none;
      const m = $('[data-more]', box); if (m) m.onclick = () => step(next).catch(fail);
    };
    await step(0);
  }

  // ----- 활동 소식 -----
  async function drawNews(alive) {
    $('#churchbox').innerHTML = '<div id="churchlist"></div>';
    await pager(alive, api.posts, p => `<a class="cpost" href="#cpost/${p.id}"><div class="ctop"><b>${esc(p.title)}</b></div><p class="small">${esc(p.body.slice(0, 140))}</p><p class="mute small">${who(p)} · 🙏 ${p.prays} · 💬 ${p.comments}</p></a>`,
      empty('아직 소식이 없어요.', '준비 중인 행사, 사역 나눔, 기도 제목을 올려 보세요.'));
  }
  function newPost() {
    form('소식 올리기', input('title', '제목', 'required maxlength="80"') + '<label class="f">내용<textarea name="body" rows="8" required maxlength="4000"></textarea><span class="hint">아이들의 실명·연락처·병명 같은 개인정보는 적지 마세요.</span></label>', '올리기',
      async f => { if (!(await piiOk(`${f.get('title')} ${f.get('body')}`))) return false; await api.savePost(f.get('title'), f.get('body')); toast('올렸어요'); load(drawMain); });
  }
  const commentsHtml = list => `<h3>댓글 ${list.length}</h3>${list.map(c => `<div class="card" style="margin-bottom:8px"><p class="mute small">${who(c)}${c.mine || (S.info.me && S.info.me.admin) ? ` · <button class="sm" data-delc="${c.id}">삭제</button>` : ''}</p>${body(c.body)}</div>`).join('')}
    <form data-comment><label class="f">댓글<textarea name="body" rows="3" required maxlength="1000"></textarea></label><button class="pri" type="submit">댓글 달기</button></form>`;
  function bindComments(kind, id, reload) {
    const f = $('[data-comment]'); f.onsubmit = async ev => { ev.preventDefault(); const t = f.elements.body.value; const b = $('button', f); if (!(await piiOk(t))) return; b.disabled = true; try { await api.comment(kind, id, t); reload(); } catch (e) { fail(e); b.disabled = false; } };
    $$('[data-delc]').forEach(b => { b.onclick = async () => { if (!(await ask('이 댓글을 지울까요?', '삭제'))) return; try { await api.deleteComment(b.dataset.delc); reload(); } catch (e) { fail(e); } }; });
  }
  function vNews(id) {
    const reload = () => vNews(id);
    return load(async alive => {
      const r = await api.post(id); if (!alive()) return; const p = r.post;
      show(`<p><a href="#church">← 우리 교회</a></p><div class="card"><h2>${esc(p.title)}</h2><p class="mute small">${who(p)}</p>${body(p.body)}<p><button class="${p.prayed ? 'pri' : ''}" data-pray aria-pressed="${p.prayed}">🙏 함께 기도해요 ${p.prays}</button>${p.canDelete ? ' <button data-del>삭제</button>' : ''}</p></div>${commentsHtml(r.comments)}`);
      $('[data-pray]').onclick = () => api.pray(p.id, !p.prayed).then(reload, fail);
      const del = $('[data-del]'); if (del) del.onclick = async () => { if (!(await ask('이 소식을 지울까요? 댓글도 함께 지워져요.', '삭제'))) return; try { await api.deletePost(p.id); S.tab = 'news'; location.hash = '#church'; } catch (e) { fail(e); } };
      bindComments('post', p.id, reload);
    });
  }

  // ----- 사역 자료실 -----
  const shareCard = s => `<a class="cpost" href="#cshare/${s.id}"><div class="ctop"><span class="tag">${SHARE_ICON[s.kind]} ${SHARE_KINDS[s.kind]}</span>${s.deptOnly ? `<span class="tag warn">${esc(s.dept)}만</span>` : ''}<b>${esc(s.title)}</b></div>${s.summary ? `<p class="small">${esc(s.summary.slice(0, 120))}</p>` : ''}<p class="mute small">${who(s)} · 읽음 ${s.views} · 가져감 ${s.imports} · 💬 ${s.comments}</p></a>`;
  async function drawLib(alive) {
    const members = (await api.members()).items; if (!alive()) return; const depts = [...new Set(members.map(m => m.dept).filter(Boolean))];
    $('#churchbox').innerHTML = `<form class="filters" data-filter style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <select name="kind" aria-label="자료 종류"><option value="">모든 종류</option>${Object.entries(SHARE_KINDS).map(([k, l]) => `<option value="${k}"${S.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <select name="dept" aria-label="부서"><option value="">모든 부서</option>${depts.map(d => `<option${S.dept === d ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>
      <input name="q" aria-label="검색어" placeholder="제목·설명·이름 검색" maxlength="30" value="${esc(S.q)}">
      <label class="checkf"><input type="checkbox" name="mine"${S.mine ? ' checked' : ''}> 내가 올린 것</label><button type="submit">찾기</button></form><div id="churchlist"></div>`;
    const f = $('[data-filter]'); const apply = () => { S.kind = f.elements.kind.value; S.dept = f.elements.dept.value; S.q = f.elements.q.value.trim(); S.mine = f.elements.mine.checked; list().catch(fail); };
    f.onsubmit = ev => { ev.preventDefault(); apply(); }; f.onchange = apply;
    const list = () => pager(alive, before => api.shares({ kind: S.kind, dept: S.dept, q: S.q, mine: S.mine ? '1' : '', before }), shareCard,
      empty(S.kind || S.dept || S.q || S.mine ? '찾는 자료가 없어요.' : '아직 나눈 자료가 없어요.', '‘자료 나누기’로 설교 노트, 순서지, 교육 계획, 행사 준비안, 행정 문서를 올릴 수 있어요.'));
    await list();
  }
  function newShare() {
    const kinds = Object.keys(SHARE_KINDS).filter(k => listSources(store, k).length);
    if (!kinds.length) return toast('나눌 자료가 아직 없어요. 설교 노트·순서지·교재·행사·행정 문서를 먼저 만들어 주세요.', true);
    const d = form('자료 나누기', `<label class="f">종류<select name="kind">${kinds.map(k => `<option value="${k}">${SHARE_KINDS[k]}</option>`).join('')}</select></label>
      <label class="f">내 자료<select name="src"></select></label><p class="hint" data-notice></p>
      <label class="f checkf" data-opt="order"><input type="checkbox" name="who"> 담당자 이름도 넣기</label>
      <label class="f checkf" data-opt="sermon"><input type="checkbox" name="core" checked> 핵심·적용·질문도 넣기</label>
      ${input('title', '자료실에 보일 제목', 'required maxlength="80"')}
      <label class="f">설명(선택)<textarea name="summary" rows="3" maxlength="1000" placeholder="어떻게 썼는지, 참고 링크(https://…)"></textarea></label>
      <label class="f">공개 대상<select name="vis"><option value="church">우리 교회 모든 구성원</option>${S.info.me.dept ? `<option value="dept">${esc(S.info.me.dept)} 부서만(교회 관리자 포함)</option>` : ''}</select></label>
      <details open><summary>올라갈 내용 미리보기</summary><pre data-preview style="white-space:pre-wrap;word-break:break-word;font:inherit;max-height:240px;overflow:auto"></pre></details>
      <p class="hint">지금 내용의 복사본이 올라가요. 내 자료를 고쳐도 다시 올리기 전에는 바뀌지 않고, 같은 자료를 다시 올리면 공유본이 새 내용으로 바뀌어요. 다른 분이 이미 가져간 복사본은 지울 수 없어요.</p>`, '나누기',
    async f => {
      const kind = f.get('kind'); const src = current(); const data = make(); const title = f.get('title'); const summary = f.get('summary');
      if (!(await piiOk(`${title} ${summary} ${shareText(kind, data)}`))) return false;
      const r = await api.saveShare({ kind, key: src.key, title, summary, deptOnly: f.get('vis') === 'dept', data });
      toast(r.updated ? '공유본을 새 내용으로 바꿨어요' : '나눴어요'); S.tab = 'lib'; location.hash = `#cshare/${r.id}`;
    });
    const el = n => $(`[name=${n}]`, d);
    const current = () => listSources(store, el('kind').value).find(x => String(x.id) === el('src').value);
    const make = () => buildShare(store, el('kind').value, current().id, { who: el('who').checked, core: el('core').checked });
    const preview = () => { try { $('[data-preview]', d).textContent = shareText(el('kind').value, make()) || '(내용 없음)'; } catch (e) { $('[data-preview]', d).textContent = e.message; } };
    const pick = () => { el('title').value = (current().name || current().title).slice(0, 80); preview(); };
    const fill = () => { const k = el('kind').value; el('src').innerHTML = listSources(store, k).map(x => `<option value="${x.id}">${esc(x.title)}</option>`).join(''); $('[data-notice]', d).textContent = SHARE_NOTICE[k]; $$('[data-opt]', d).forEach(o => { o.hidden = o.dataset.opt !== k; }); pick(); };
    el('kind').onchange = fill; el('src').onchange = pick; el('who').onchange = preview; el('core').onchange = preview; fill();
  }
  function takeIn(s) {
    const depts = store.depts(); const cur = String(UI.dept);
    form('내 포네로 가져오기', `<p class="small">‘${esc(s.title)}’의 복사본을 만들어요. 고쳐도 원본은 바뀌지 않아요.</p>
      <label class="f">넣을 부서<select name="dept">${depts.map(d => `<option value="${d.id}"${String(d.id) === cur ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      ${s.kind === 'event' ? input('start', '새 행사 시작일', `type="date" required value="${esc(s.data.start_date)}"`, '준비 업무 마감일도 이 날짜에 맞춰 옮겨져요.') : ''}`, '가져오기',
    async f => { const r = importShare(store, s.kind, s.data, { deptId: Number(f.get('dept')), from: s.author, startDate: f.get('start') }); api.imported(s.id).catch(() => {}); toast('내 포네에 넣었어요'); location.hash = r.hash; });
  }
  function vShare(id) {
    const reload = () => vShare(id);
    return load(async alive => {
      const r = await api.share(id); if (!alive()) return; const s = r.share;
      show(`<p><a href="#church">← 우리 교회</a></p><div class="card"><div class="ctop"><span class="tag">${SHARE_ICON[s.kind]} ${SHARE_KINDS[s.kind]}</span>${s.deptOnly ? `<span class="tag warn">${esc(s.dept)}만</span>` : ''}</div><h2>${esc(s.title)}</h2><p class="mute small">${who(s)}</p>${s.summary ? body(s.summary) : ''}<hr><pre style="white-space:pre-wrap;word-break:break-word;font:inherit">${linkify(esc(shareText(s.kind, s.data)))}</pre><p><button class="pri" data-take>내 포네로 가져오기</button>${s.canDelete ? ' <button data-del>자료실에서 지우기</button>' : ''}</p></div>${commentsHtml(r.comments)}`);
      $('[data-take]').onclick = () => takeIn(s);
      const del = $('[data-del]'); if (del) del.onclick = async () => { if (!(await ask('자료실에서 지울까요? 이미 가져간 복사본은 남아요.', '삭제'))) return; try { await api.deleteShare(s.id); S.tab = 'lib'; location.hash = '#church'; } catch (e) { fail(e); } };
      bindComments('share', s.id, reload);
    });
  }

  // ----- 구성원 -----
  async function drawPeople(alive) {
    const items = (await api.members()).items; if (!alive()) return; const me = S.info.me;
    $('#churchbox').innerHTML = `<p class="small mute">구성원 ${items.length}명 · 부서는 교회 관리자가 정해요.</p><div class="tablewrap"><table class="t"><thead><tr><th>이름</th><th>부서</th><th>역할</th><th></th></tr></thead><tbody>${items.map(m => `<tr><td>${esc(m.name)}${m.mine ? ' (나)' : ''}</td><td>${esc(m.dept || '—')}</td><td>${m.admin ? '관리자' : '구성원'}</td><td>${me.admin ? `<button class="sm" data-edit="${m.id}">고치기</button>` : ''}${me.admin && !m.mine ? ` <button class="sm" data-remove="${m.id}">내보내기</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <p>${me.admin ? '<button class="pri" data-invite>새 초대 코드 만들기</button> ' : ''}<button data-myname>내 이름 고치기</button> <button data-leave>교회 공간 나가기</button></p><p class="small"><a href="/privacy.html" target="_blank" rel="noopener">개인정보처리방침</a></p>`;
    $$('[data-edit]').forEach(b => { b.onclick = () => { const m = items.find(x => String(x.id) === b.dataset.edit); form(`${m.name} 님`, input('dept', '부서', `maxlength="12" value="${esc(m.dept)}" list="church-depts"`) + `<datalist id="church-depts">${[...new Set([...items.map(x => x.dept), ...store.depts().map(d => d.name)].filter(Boolean))].map(d => `<option value="${esc(d)}">`).join('')}</datalist><label class="f checkf"><input type="checkbox" name="admin"${m.admin ? ' checked' : ''}> 교회 관리자</label>`, '저장', async f => { await api.saveMember(m.id, { dept: f.get('dept'), admin: f.get('admin') === 'on' }); load(drawMain); }); }; });
    $$('[data-remove]').forEach(b => { b.onclick = async () => { const m = items.find(x => String(x.id) === b.dataset.remove); if (!(await ask(`${m.name} 님을 내보낼까요?\n이분이 올린 소식·자료·댓글은 지워지고 되돌릴 수 없어요. 다시 들어오지 못하게 하려면 초대 코드도 새로 만드세요.`, '내보내기'))) return; try { await api.removeMember(m.id); load(drawMain); } catch (e) { fail(e); } }; });
    const inv = $('[data-invite]'); if (inv) inv.onclick = async () => { if (!(await ask('새 코드를 만들면 이전 코드는 더 이상 쓸 수 없어요. 만들까요?', '만들기'))) return; try { openCode((await api.newInvite()).code); } catch (e) { fail(e); } };
    $('[data-myname]').onclick = () => form('내 이름', input('name', '구성원에게 보이는 이름', `required maxlength="20" value="${esc(me.name)}"`), '저장', async f => { await api.saveMe(f.get('name')); load(drawMain); });
    $('[data-leave]').onclick = async () => { if (!(await ask('교회 공간에서 나갈까요?\n내가 올린 소식·자료·댓글은 지워지고 되돌릴 수 없어요. 내 포네의 자료는 그대로예요.' + (items.length === 1 ? '\n마지막 구성원이라 교회 공간도 없어져요.' : ''), '나가기'))) return; try { await api.leave(); S.tab = 'news'; load(drawMain); } catch (e) { fail(e); } };
  }

  return { vChurch: () => load(drawMain), vShare, vNews };
}
