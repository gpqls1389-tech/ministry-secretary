// 교사 연동 화면(Phone-Teacher의 교역자 쪽): 교사 연결 · 교사 기록함. 서버는 /api/teacher, 모든 글자는 esc()를 거친다.
import { RECORD_KINDS } from './teachershare.js';
import { classNames, learnersOf, syncTeacher } from './teacherlink.js';

const STATUS = { invited: '초대 보냄', pending: '승인 대기', active: '연결됨' };
const HELD = { conflict: '내가 적은 출석과 달라요', mismatch: '명단이나 예배가 바뀌어 반영하지 못했어요' };
const GAP = 5 * 60e3;

export function makeTeacher({ $, $$, esc, page, toast, ask, modal, md, today, render, A, UI, store, api }) {
  const T = (UI.teacher = UI.teacher || { tab: 'links' });
  const sent = new Map(); let running = null; let lastRun = 0;
  const available = () => A.mode === 'account' && A.teacher;
  const saved = async () => { if (A.settle) await A.settle(); return A.status === 'saved'; };
  const sync = () => (running = running || syncTeacher({ api, store, saved, sent, today: today() }).finally(() => { running = null; lastRun = Date.now(); }));
  const fail = e => toast(e && e.message ? e.message : '문제가 생겼어요. 잠시 뒤에 다시 해 주세요.', true);
  const summary = r => [r.attendance && `출석 ${r.attendance}건 반영`, r.boxed && `새 기록 ${r.boxed}건`, r.held && `확인할 출석 ${r.held}건`].filter(Boolean).join(' · ');
  const typing = () => !!document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  // 화면 밖에서 하는 자동 동기화: 실패는 조용히 넘기고, 받은 것이 있을 때만 알린다
  async function auto() {
    if (!available() || store.get().demo || Date.now() - lastRun < GAP) return;
    try { const r = await sync(); const s = summary(r); if (s) { toast('교사 기록을 받았어요: ' + s); if (!typing()) render(); } } catch { /* 다음에 다시 */ }
  }
  function start() { if (!available()) return; auto(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') auto(); }); }

  const note = html => `<div class="callout warn"><div class="sp">${html}</div></div>`;
  const show = (html, actions = '') => page('🧑‍🏫', '교사 연동', '반 교사를 연결하면 학생·공과·공지가 교사에게 보이고, 교사가 적은 출석과 기록이 여기로 와요.', html, actions);
  let seq = 0;
  async function vTeacher() {
    if (!available()) return show(note('교사 연동은 아직 쓸 수 없어요.'));
    if (store.get().demo) return show(note('지금은 가상 데이터예요. 교사에게 가상 명단이 가지 않도록, 실제 데이터로 시작한 뒤에 연결해 주세요.'));
    const my = ++seq; const at = location.hash; const alive = () => my === seq && location.hash === at;
    show('<p class="mute">불러오는 중…</p>');
    try {
      const r = await sync(); const links = (await api.links()).items; if (alive()) draw(links, r);
    } catch (e) { if (alive()) { show(`${note(esc(e.message === 'api-missing' ? '서버에 연결되지 않았어요.' : e.message))}<p><button data-retry>다시 불러오기</button></p>`); $('[data-retry]').onclick = () => vTeacher(); } }
  }

  function draw(links, result) {
    const box = store.teacherBox(); const open = box.filter(x => x.status !== 'done').length;
    const tabs = `<div class="tabs" role="tablist"><a data-ttab="links" class="${T.tab === 'links' ? 'on' : ''}" role="tab">교사 연결</a><a data-ttab="box" class="${T.tab === 'box' ? 'on' : ''}" role="tab">교사 기록함${open ? ` <span class="tag blue">${open}</span>` : ''}</a></div>`;
    const warn = (result.unsaved ? note('서버 저장이 확인되지 않아 받은 기록을 다음에 다시 확인해요.') : '') + (result.skipped.length ? note(`반 자료를 올리지 못한 연결이 있어요: ${result.skipped.map(l => esc(`${l.name}(${l.dept} ${l.className})`)).join(', ')}. 부서 이름이나 반의 학생을 확인해 주세요.`) : '');
    show(tabs + warn + (T.tab === 'box' ? boxHtml(box) : linksHtml(links)), '<button data-tsync>지금 동기화</button> <button class="pri" data-tinvite>+ 교사 초대</button>');
    const redraw = () => draw(links, result);
    $$('[data-ttab]').forEach(a => { a.onclick = () => { T.tab = a.dataset.ttab; redraw(); }; });
    $('[data-tsync]').onclick = async () => { await vTeacher(); toast('동기화했어요'); };
    $('[data-tinvite]').onclick = () => invite();
    $$('[data-tapprove]').forEach(b => { b.onclick = async () => {
      const l = links.find(x => x.id === Number(b.dataset.tapprove));
      if (!(await ask(`${l.account}(${l.email}) 계정에게 ${l.dept} ${l.className} 학생의 이름·생일(월일)·출석을 보여 줍니다. ${l.name} 선생님의 계정이 맞나요?`, '승인'))) return;
      try { await api.approve(l.id); toast('승인했어요'); vTeacher(); } catch (e) { fail(e); } }; });
    $$('[data-taccess]').forEach(b => { b.onclick = async () => {
      const l = links.find(x => x.id === Number(b.dataset.taccess));
      try {
        const r = await api.access(l.id); const when = t => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        const d = modal(`<div class="dlg"><h3>${esc(l.name)} 선생님 접근 기록</h3>${r.items.length ? `<ul>${r.items.map(x => `<li>${when(x.at)} · ${x.action === 'send' ? '기록을 보냈어요' : '반 자료를 열었어요'}</li>`).join('')}</ul>` : '<p class="mute">아직 기록이 없어요.</p>'}<p class="mute small">같은 동작은 30분에 한 번만 남고, 180일 뒤 지워져요. 내용은 담지 않아요.</p><div class="dlg-foot"><button type="button" data-x>닫기</button></div></div>`);
        $('[data-x]', d).onclick = () => d.close();
      } catch (e) { fail(e); } }; });
    $$('[data-tremove]').forEach(b => { b.onclick = async () => {
      const l = links.find(x => x.id === Number(b.dataset.tremove));
      if (!(await ask(`${l.name} 선생님의 연결을 끊습니다. 교사는 바로 반 자료를 볼 수 없어요. 이미 보낸 기록은 남아요.`, '연결 끊기'))) return;
      try { await api.remove(l.id); sent.delete(l.id); vTeacher(); } catch (e) { fail(e); } }; });
    $$('[data-tnotice]').forEach(f => { f.onsubmit = async ev => { ev.preventDefault(); try { store.setTeacherNotice(Number(f.dataset.tnotice), f.elements.text.value); await sync(); toast('공지를 저장했어요'); } catch (e) { fail(e); } }; });
    $$('[data-tact]').forEach(b => { b.onclick = async () => {
      const [id, act] = b.dataset.tact.split('/'); if (act === 'remove' && !(await ask('이 기록을 지울까요?', '지우기'))) return;
      try { store.resolveTeacherRecord(Number(id), act); redraw(); } catch (e) { fail(e); } }; });
  }

  function linksHtml(links) {
    if (!links.length) return '<div class="empty"><p><b>아직 연결한 교사가 없어요</b></p><p class="mute small">‘+ 교사 초대’를 눌러 반을 정하고 초대 코드를 전해 주세요.</p></div>';
    const rows = links.map(l => {
      const dept = store.depts().find(d => d.name === l.dept); const n = dept ? learnersOf(store, dept.id, l.className).length : 0;
      return `<tr><td><b>${esc(l.name)}</b>${l.role === 'assist' ? ' <span class="tag">보조</span>' : ''}${l.email ? `<div class="mute small">${esc(l.account)} · ${esc(l.email)}</div>` : ''}</td><td>${esc(l.dept)} ${esc(l.className)}<div class="mute small">학생 ${n}명</div></td><td><span class="tag ${l.status === 'active' ? 'ok' : l.expired ? 'bad' : 'warn'}">${l.expired ? '초대 만료' : STATUS[l.status]}</span></td><td class="num">${l.status === 'pending' ? `<button class="sm pri" data-tapprove="${l.id}">승인</button> ` : ''}${l.status === 'active' ? `<button class="sm" data-taccess="${l.id}">접근 기록</button> ` : ''}<button class="sm dng" data-tremove="${l.id}">${l.status === 'active' ? '해제' : l.status === 'pending' ? '거절' : '취소'}</button></td></tr>`;
    }).join('');
    const depts = store.depts().filter(d => links.some(l => l.dept === d.name && l.status === 'active'));
    const notices = depts.map(d => { const n = store.teacherNotice(d.id); return `<form class="card" data-tnotice="${d.id}"><label class="f">${esc(d.name)} 교사 공지<textarea name="text" maxlength="400">${esc(n ? n.text : '')}</textarea></label><button type="submit" class="sm">공지 저장</button></form>`; }).join('');
    return `<div class="tablewrap"><table class="t"><thead><tr><th>교사</th><th>반</th><th>상태</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${notices ? `<h2>교사에게 보일 공지</h2>${notices}` : ''}
      <p class="mute small">교사에게는 반 학생의 이름·생일(월일), 최근과 다가올 예배·공과·출석, 위 공지만 보내요. 연락처·심방·회계·설교는 보내지 않아요.</p>`;
  }

  function boxHtml(box) {
    if (!box.length) return '<div class="empty"><p><b>받은 기록이 없어요</b></p><p class="mute small">교사가 보낸 돌봄 메모·주간 보고·새 친구 요청이 여기에 모여요. 출석은 출석부에 바로 반영돼요.</p></div>';
    return box.map(x => {
      const d = x.data;
      const kind = x.kind === 'note' ? (d.type === 'care' ? '돌봄 메모' : '기도제목') : RECORD_KINDS[x.kind] || '기록';
      const text = x.kind === 'attendance' ? `${d.name} · ${md(d.date)} · 교사 입력: ${d.present ? '출석' : '결석'}` : x.kind === 'note' ? `${d.name}: ${d.text}` : x.kind === 'report' ? d.text : `${d.name}${d.memo ? ' · ' + d.memo : ''}`;
      const btn = (act, label, cls = '') => `<button class="sm ${cls}" data-tact="${x.id}/${act}">${label}</button>`;
      const actions = x.status === 'done' || x.status === 'mismatch' ? btn('remove', '지우기') : x.status === 'conflict' ? btn('use', '교사 값으로 바꾸기', 'pri') + btn('remove', '내 값 유지') : (x.kind === 'newfriend' ? btn('add', '명단에 등록', 'pri') : '') + btn('done', '확인');
      return `<div class="card" style="margin-bottom:10px"><div class="row"><span class="tag blue">${esc(kind)}</span><b>${esc(x.teacher)}</b><span class="mute small">${esc(x.dept)} ${esc(x.className)} · ${esc(new Date(x.at).toLocaleDateString('ko-KR'))}</span>${x.status === 'done' ? '<span class="tag ok">확인함</span>' : ''}</div>
        <div class="cbody">${esc(text)}</div>${HELD[x.status] ? `<p class="small">${HELD[x.status]}</p>` : ''}<div class="row">${actions}</div></div>`;
    }).join('');
  }

  function invite() {
    const depts = store.depts(); const first = UI.dept === 'all' ? depts[0].id : Number(UI.dept);
    const d = modal(`<form class="dlg" method="dialog"><h3>교사 초대</h3>
      <label class="f">부서<select name="dept">${depts.map(x => `<option value="${x.id}"${x.id === first ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="f">반<select name="cls" required></select><span class="hint">명단의 ‘반’ 칸으로 만든 목록이에요.</span></label>
      <label class="f">교사 이름<input name="name" required maxlength="20" list="tnames" autocomplete="off"></label><datalist id="tnames"></datalist>
      <label class="f">역할<select name="role"><option value="lead">반 교사</option><option value="assist">보조 교사</option></select></label>
      <div class="err" role="alert"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri" type="submit">초대 코드 만들기</button></div></form>`);
    const f = $('form', d); const fill = () => {
      const id = Number(f.elements.dept.value); const list = classNames(store, id);
      f.elements.cls.innerHTML = list.length ? list.map(c => `<option>${esc(c)}</option>`).join('') : '<option value="">반이 지정된 학생이 없어요</option>';
      $('#tnames', d).innerHTML = store.people({ deptId: id, status: 'active' }).filter(p => p.kind === 'teacher' || p.kind === 'volunteer').map(p => `<option value="${esc(p.name)}">`).join('');
    };
    fill(); f.elements.dept.onchange = fill; $('[data-x]', d).onclick = () => d.close(); let busy = false;
    f.onsubmit = async ev => {
      ev.preventDefault(); if (busy) return; busy = true; $('.err', d).textContent = '';
      try {
        const dept = store.dept(Number(f.elements.dept.value));
        const r = await api.invite({ name: f.elements.name.value, dept: dept.name, className: f.elements.cls.value, role: f.elements.role.value });
        d.close(); await vTeacher(); showCode(r.code);
      } catch (e) { $('.err', d).textContent = e.message; }
      busy = false;
    };
  }
  function showCode(code) {
    const d = modal(`<div class="dlg"><h3>교사 초대 코드</h3><p style="font-size:1.5rem;font-weight:700;letter-spacing:2px;user-select:all">${esc(code)}</p><p class="small">7일 안에 한 번만 쓸 수 있고, 이 창을 닫으면 다시 볼 수 없어요. 교사가 코드를 넣으면 ‘승인’을 눌러 주세요.</p><p class="small">교사는 <b>${esc(location.origin)}/teacher/</b> 에서 코드를 넣어요. ‘링크 복사’를 보내면 코드가 채워진 화면이 열려요.</p><div class="dlg-foot"><button type="button" data-link>링크 복사</button><button type="button" data-copy>코드 복사</button><button type="button" class="pri" data-x>닫기</button></div></div>`);
    $('[data-x]', d).onclick = () => d.close(); const copy = text => navigator.clipboard.writeText(text).then(() => toast('복사했어요'), () => toast('코드를 길게 눌러 복사해 주세요', true));
    $('[data-copy]', d).onclick = () => copy(code); $('[data-link]', d).onclick = () => copy(`${A.teacherUrl || location.origin + '/teacher'}/#code=${code}`);
  }
  return { vTeacher, start };
}
