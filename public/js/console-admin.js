// 관리자 화면(MB12.56): 개요(인원·저장 용량·서버 사용량) · 가입 관리 · 회원 · 공지 · 서버 설정 · 관리 기록
import { signupSection, paintSignups } from './signup-admin.js';

export const CONSOLE_TABS = ['개요', '가입 관리', '회원', '공지', '서버 설정', '관리 기록'];
export const size = n => (n >= 1e9 ? (n / 1e9).toFixed(2) + 'GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'MB' : n >= 1e3 ? Math.round(n / 1e3) + 'KB' : (n || 0) + 'B');
const num = n => Number(n || 0).toLocaleString('ko-KR');
const day = t => (t ? new Date(t).toLocaleDateString('ko-KR') : '-');
const stat = (label, value, note = '') => `<div class="astat"><span class="mute small">${label}</span><b>${value}</b>${note ? `<span class="mute small">${note}</span>` : ''}</div>`;
export function meter(label, used, limit, fmt = num) {
  const pct = Math.min(100, (used / limit) * 100); const shown = pct > 0 && pct < 1 ? '1% 미만' : Math.round(pct) + '%';
  return `<div class="gauge"><div class="row"><span class="sp">${label}</span><span class="small"><b>${fmt(used)}</b> / ${fmt(limit)} · ${shown}</span></div><div class="gauge-bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><i class="${pct >= 80 ? 'hot' : ''}" style="width:${pct > 0 ? Math.max(1, pct) : 0}%"></i></div></div>`;
}

export function overviewHtml(d, esc) {
  const p = d.people; const total = d.bytes.state + d.bytes.history + d.bytes.receipts;
  return `<h2 style="margin-top:0">인원</h2><div class="astats">${stat('가입자', num(p.total) + '명', d.settings.maxUsers ? `최대 ${num(d.settings.maxUsers)}명` : '')}${stat('승인 대기', num(p.pending) + '건')}${stat('최근 30일 가입', num(p.new30) + '명')}${stat('로그인 유지 중', num(p.online) + '명', '세션이 남은 계정')}${stat('최근 7일 저장', num(p.saved7) + '명')}${stat('최근 30일 저장', num(p.saved30) + '명')}${stat('이용 정지', num(p.suspended) + '명')}${stat('커뮤니티 신고', num(d.reports) + '건')}</div>
  <h2>저장 용량</h2><div class="card">${d.dbBytes ? meter('데이터베이스 전체', d.dbBytes, d.limits.dbBytes, size) : meter('회원 데이터 합계(대략)', total, d.limits.dbBytes, size)}<dl class="props small"><dt>사역 데이터</dt><dd>${size(d.bytes.state)}</dd><dt>저장 이력(되돌리기)</dt><dd>${size(d.bytes.history)}</dd><dt>영수증 사진</dt><dd>${size(d.bytes.receipts)}</dd></dl>
  <details class="small"><summary>항목별 건수</summary><dl class="props small">${d.tables.map(t => `<dt>${esc(t.label)}</dt><dd>${num(t.rows)}건</dd>`).join('')}</dl></details></div>
  <h2>서버 사용량 (Cloudflare)</h2><div class="card" id="usagebox"><p class="mute small">확인 중…</p></div>`;
}

const LINK_HELP = `<p class="small" style="margin-top:0">요청 수와 데이터베이스 읽기·쓰기를 여기서 보려면 Cloudflare에서 <b>읽기 전용 토큰</b>을 한 번 연결해야 해요.</p>
  <ol class="small auth-steps"><li>Cloudflare 대시보드 → 오른쪽 위 프로필 → <b>API Tokens</b> → <b>Create Token</b> → Custom token. 권한은 <b>Account · Account Analytics · Read</b> 하나만 고르세요.</li>
  <li>Workers &amp; Pages → 포네 프로젝트 → Settings → <b>Variables and Secrets</b>에 <code>CF_ACCOUNT_ID</code>(계정 ID)와 <code>CF_ANALYTICS_TOKEN</code>(방금 만든 토큰, <b>Secret</b> 형식)을 직접 넣으세요.</li>
  <li><b>Deployments</b>에서 다시 배포하면 이 칸에 사용량이 나타나요.</li></ol><p class="mute small">토큰은 다른 곳(채팅·파일)에 붙여 넣지 마세요.</p>`;
export function usageHtml(u, esc) {
  if (!u.linked) return LINK_HELP;
  const L = u.limits; let h = '';
  if (u.requests) h += meter('오늘 서버 요청', u.requests.today, L.requests) + `<p class="mute small">최근 7일 요청 ${num(u.requests.week)}건 · 오류 ${num(u.requests.errors)}건</p>`;
  if (u.d1) h += meter('오늘 데이터베이스 읽기(행)', u.d1.readToday, L.rowsRead) + meter('오늘 데이터베이스 쓰기(행)', u.d1.writtenToday, L.rowsWritten) + `<p class="mute small">최근 7일 읽기 ${num(u.d1.readWeek)}행 · 쓰기 ${num(u.d1.writtenWeek)}행</p>`;
  if (u.errors.length) h += `<p class="small">가져오지 못한 항목이 있어요. ${u.errors.map(esc).join(' / ')}</p>`;
  return h + '<p class="mute small">Cloudflare <b>계정 전체</b>의 사용량이에요(다른 사이트 포함). 하루는 한국 시간 오전 9시에 새로 시작해요. 한도는 무료 요금제 기준이라 바뀔 수 있어요.</p>';
}

export function membersHtml(list, esc) {
  return `<p class="mute small" style="margin-top:0">회원의 사역 데이터 내용은 여기에 보이지 않아요. 용량은 저장한 데이터와 영수증 사진의 합이에요.</p><label class="f">이름·이메일로 찾기<input id="memq" type="search" autocomplete="off"></label>
  <div id="memlist">${list.map(m => `<div class="card member" data-q="${esc((m.name + ' ' + m.email).toLowerCase())}"><div class="row"><div class="sp"><b>${esc(m.name || '-')}</b> <span class="mute small">${esc(m.email)}</span>${m.admin ? ' <span class="tag ok">관리자</span>' : ''}${m.suspended ? ' <span class="tag">이용 정지</span>' : ''}<br><span class="mute small">가입 ${day(m.createdAt)} · 마지막 저장 ${day(m.savedAt)} · ${size(m.bytes)} · 로그인 ${num(m.sessions)}곳</span></div></div>
  ${m.admin ? '' : `<div class="row" style="margin-top:8px"><button class="sm" data-m="logout" data-id="${esc(m.id)}">로그아웃시키기</button><button class="sm" data-m="reset-password" data-id="${esc(m.id)}">임시 비밀번호</button><span class="sp"></span>${m.suspended ? `<button class="sm pri" data-m="resume" data-id="${esc(m.id)}">정지 해제</button>` : `<button class="sm dng" data-m="suspend" data-id="${esc(m.id)}">이용 정지</button>`}</div>`}</div>`).join('')}</div>`;
}

export const settingsHtml = s => {
  const row = (k, on, text) => `<dt>${k}</dt><dd><span class="tag${on ? ' ok' : ''}">${text}</span></dd>`;
  return `<div class="card"><dl class="props">${row('가입 신청 받기', s.signupOpen, s.signupOpen ? '받는 중' : '닫힘')}${row('관리자 지정(ADMIN_EMAILS)', s.adminEmails, s.adminEmails ? '설정됨' : '없음(첫 계정이 관리자)')}${row('최대 인원(MAX_USERS)', !!s.maxUsers, s.maxUsers ? s.maxUsers + '명' : '제한 없음')}${row('초대 코드(INVITE_CODE)', !s.inviteCode, s.inviteCode ? '남아 있음' : '없음')}${row('AI 이미지(OPENAI_API_KEY)', s.imageKey, s.imageKey ? '연결됨' : '꺼짐')}${row('사용량 연동', s.usageLinked, s.usageLinked ? '연결됨' : '연결 전')}</dl>
  <p class="mute small">여기서는 상태만 보여 줘요. 값은 Cloudflare → Workers &amp; Pages → 포네 프로젝트 → Settings → Variables and Secrets에서 바꾸고 다시 배포하세요. 가입 신청을 닫으려면 <code>SIGNUP_CLOSED</code>에 1을 넣어요.${s.inviteCode ? ' 초대 코드는 첫 계정을 만든 뒤에는 쓰지 않으니 지워도 돼요.' : ''}</p></div>`;
};

export const logHtml = (items, esc) => (items.length ? `<div style="overflow-x:auto"><table class="t"><thead><tr><th>때</th><th>한 일</th><th>대상</th><th>관리자</th></tr></thead><tbody>${items.map(i => `<tr><td>${new Date(i.at).toLocaleString('ko-KR')}</td><td>${esc(i.action)}</td><td>${esc(i.target || '-')}</td><td>${esc(i.admin)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mute small">아직 기록이 없어요.</p>');

const CONFIRM = {
  logout: m => [`${m.name || m.email} 님을 모든 기기에서 로그아웃시킬까요? 간편 로그인도 해제돼요.`, '로그아웃시키기', '로그아웃시켰어요.'],
  suspend: m => [`${m.name || m.email} 님의 이용을 정지할까요? 바로 로그아웃되고, 해제할 때까지 로그인할 수 없어요. 데이터는 지우지 않아요.`, '이용 정지', '이용을 정지했어요.'],
  resume: m => [`${m.name || m.email} 님의 이용 정지를 해제할까요?`, '정지 해제', '정지를 해제했어요.'],
};

export function consoleView(ctx, tab = 0) {
  const { A, api, page, esc, ask, toast, modal, root, onCount } = ctx;
  if (A.mode !== 'account' || !A.admin) { page('🛠️', '관리자', '', '<p class="mute">관리자 계정으로 로그인해야 볼 수 있어요.</p>'); return; }
  const t = CONSOLE_TABS[tab] ? tab : 0;
  page('🛠️', '관리자', '관리자에게만 보이는 화면이에요.', `<div class="tabs ctabs">${CONSOLE_TABS.map((l, i) => `<a data-go="#console/${i}" class="${i === t ? 'on' : ''}"${i === t ? ' aria-current="page"' : ''}>${l}${i === 1 && A.pending ? ` (${A.pending})` : ''}</a>`).join('')}</div><div id="cbox"><p class="mute small">확인 중…</p></div>`);
  const box = root().querySelector('#cbox');
  const load = async (job, draw) => { try { const d = await job(); if (box.isConnected) draw(d); } catch (e) { if (box.isConnected) box.innerHTML = `<p class="mute">${esc(e.message)}</p>`; } };

  if (t === 0) load(api.adminOverview, async d => {
    box.innerHTML = overviewHtml(d, esc); const u = box.querySelector('#usagebox');
    try { const x = await api.adminUsage(); u.innerHTML = usageHtml(x, esc); } catch (e) { u.innerHTML = `<p class="mute small">${esc(e.message)}</p>`; }
  });
  if (t === 1) { box.innerHTML = signupSection(); paintSignups(api, { esc, ask, toast, onCount }); }
  const members = () => load(api.adminMembers, d => {
    const q = box.querySelector('#memq')?.value || '';
    box.innerHTML = membersHtml(d.members, esc);
    const input = box.querySelector('#memq'); const filter = () => box.querySelectorAll('.member').forEach(el => { el.hidden = !el.dataset.q.includes(input.value.trim().toLowerCase()); });
    input.value = q; input.oninput = filter; filter();
    box.querySelectorAll('[data-m]').forEach(b => { b.onclick = async () => {
      const m = d.members.find(x => x.id === b.dataset.id); const act = b.dataset.m;
      if (act === 'reset-password') { resetDialog(m); return; }
      const [msg, label, done] = CONFIRM[act](m); if (!(await ask(msg, label))) return;
      b.disabled = true; try { await api.adminMember(act, m.id); toast(done); } catch (e) { toast(e.message, true); } members();
    }; });
  });
  function resetDialog(m) {
    const d = modal(`<form class="dlg"><h3>임시 비밀번호 만들기</h3><p>${esc(m.name || '')} (${esc(m.email)}) 님의 지금 비밀번호는 더 이상 쓸 수 없고, 모든 기기에서 로그아웃돼요.</p><p class="mute small">본인이 요청한 경우에만 쓰세요. 이 일은 관리 기록에 남아요.</p><label class="f">내(관리자) 비밀번호<input type="password" name="pw" autocomplete="current-password" required></label><div class="err" role="alert"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri" type="submit">만들기</button></div></form>`);
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const f = e.target; const go = f.querySelector('[type=submit]'); go.disabled = true;
      try {
        const r = await api.adminMember('reset-password', m.id, f.elements.pw.value);
        f.innerHTML = `<h3>임시 비밀번호</h3><p><code style="font-size:1.3rem;user-select:all">${esc(r.password)}</code></p><p class="small">지금 한 번만 보여요. 본인에게 직접 알려 주고, 로그인한 뒤 설정에서 바꾸라고 안내해 주세요.</p><div class="dlg-foot"><button type="button" class="pri" data-done>닫기</button></div>`;
        f.querySelector('[data-done]').onclick = () => d.close(); members();
      } catch (err) { go.disabled = false; f.querySelector('.err').textContent = err.message; }
    };
  }
  if (t === 2) members();
  const notice = () => load(api.adminNotice, d => {
    box.innerHTML = `<div class="card"><label class="f">모든 회원의 홈 화면에 보일 공지 (${d.max}자까지)<textarea id="ntext" maxlength="${d.max}" rows="4" placeholder="예: 이번 주 토요일 밤에 점검이 있어요.">${esc(d.notice?.text || '')}</textarea></label><p class="mute small">${d.notice ? `지금 올라간 공지: ${new Date(d.notice.at).toLocaleString('ko-KR')}` : '지금은 올라간 공지가 없어요.'} 회원이 화면을 다시 열면 보여요.</p><div class="row"><button class="pri" id="nsave">공지 올리기</button>${d.notice ? '<button class="dng" id="ndel">공지 내리기</button>' : ''}</div></div>`;
    const save = async (text, done) => { try { const r = await api.adminNoticeSave(text); A.notice = r.notice; toast(done); notice(); } catch (e) { toast(e.message, true); } };
    box.querySelector('#nsave').onclick = () => { const v = box.querySelector('#ntext').value.trim(); if (!v) { toast('공지 내용을 적어 주세요.', true); return; } save(v, '공지를 올렸어요.'); };
    const del = box.querySelector('#ndel'); if (del) del.onclick = async () => { if (await ask('올라간 공지를 내릴까요?', '공지 내리기')) save('', '공지를 내렸어요.'); };
  });
  if (t === 3) notice();
  if (t === 4) load(api.adminOverview, d => { box.innerHTML = settingsHtml(d.settings); });
  if (t === 5) load(api.adminLog, d => { box.innerHTML = logHtml(d.items, esc); });
}
