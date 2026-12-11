// Phone-Teacher(교사용) 화면. 서버는 /api/teacher, 모든 글자는 esc()를 거친다.
// 반 자료와 보내지 못한 기록은 이 기기에 계정별로 보관하고, 로그아웃하거나 연결이 끊기면 지운다.
import { makePrep } from './prep.js';
import { kstDay, dayLabel, weekService, attendanceOf, students, queue, flush } from './logic.js';

const root = document.getElementById('app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PREFIX = 'ms:teacher:';
const ls = {
  get: k => { try { return JSON.parse(localStorage.getItem(PREFIX + k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* 저장 못 해도 화면은 쓴다 */ } },
  del: k => { try { localStorage.removeItem(PREFIX + k); } catch { /* */ } },
};

const found = /[#&]code=([A-Za-z0-9-]{12,20})/.exec(location.hash);
let invite = found ? found[1].toUpperCase() : (ls.get('invite') || ''); // 로그인하러 다녀와도 초대 코드가 남도록 이 기기에 잠시 보관(연결을 신청하면 지운다)
if (found) { ls.set('invite', invite); history_clear(); }
function history_clear() { window.history.replaceState(null, '', location.pathname); } // 초대 코드가 주소창·기록에 남지 않게

let V = { screen: 'loading' }; // loading · login · off · join · main
let D = null; // { user, classes, cur, links: { id: { packet, sharedAt, sent, outbox, draft } } }
const UI = { tab: 'week', service: 0, who: 0, type: 'prayer', text: { note: '', report: '', friend: '', memo: '' }, auth: 'login', msg: '', bad: false, offline: false, busy: false };

async function req(method, path, body) {
  let res;
  try { res = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin', cache: 'no-store' }); }
  catch { throw Object.assign(new Error('인터넷에 연결되지 않았어요.'), { offline: true }); }
  const j = await res.json().catch(() => null);
  if (!res.ok || !j) throw Object.assign(new Error((j && j.error) || '서버에 연결하지 못했어요.'), { status: res.status, code: j && j.code });
  return j;
}

const persist = () => { if (D) { ls.set('data:' + D.user.email, D); ls.set('last', D.user.email); } };
const cls = () => D && D.classes.find(c => c.id === D.cur);
const box = () => (D.links[D.cur] = D.links[D.cur] || { packet: null, sharedAt: 0, sent: [], outbox: [], draft: {} });
const say = (msg, bad = false) => { UI.msg = msg; UI.bad = bad; paint(); };

// ----- 불러오기·보내기 -----
async function load() {
  try {
    const me = await req('GET', '/api/me');
    if (!me.configured) { V = { screen: 'off' }; return paint(); }
    if (!me.user) { V = { screen: 'login' }; D = null; return paint(); }
    D = ls.get('data:' + me.user.email) || { cur: 0, links: {} }; D.user = me.user;
    let list;
    try { list = (await req('GET', '/api/teacher/classes')).items; } catch (e) { if (e.status === 404) { V = { screen: 'off' }; return paint(); } throw e; }
    D.classes = list; UI.offline = false;
    for (const id of Object.keys(D.links)) if (!list.some(c => c.id === Number(id) && c.status === 'active')) delete D.links[id]; // 끊긴 반의 자료는 지운다
    const active = list.filter(c => c.status === 'active');
    if (!active.some(c => c.id === D.cur)) D.cur = active.length ? active[0].id : 0;
    persist();
    if (invite || !D.cur) { V = { screen: 'join' }; return paint(); }
    V = { screen: 'main' }; await refresh();
  } catch (e) {
    if (e.status === 401) { V = { screen: 'login' }; return paint(); }
    const last = ls.get('last'); const kept = last && ls.get('data:' + last);
    if (e.offline && kept && kept.cur) { D = kept; UI.offline = true; V = { screen: 'main' }; return paint(); }
    V = { screen: 'error', error: e.message }; paint();
  }
}
async function pull() {
  const id = D.cur; const [c, r] = await Promise.all([req('GET', `/api/teacher/classes/${id}`), req('GET', `/api/teacher/classes/${id}/records`)]);
  const b = box(); b.packet = c.packet; b.sharedAt = c.sharedAt; b.sent = r.items; persist();
}
let sending = null;
function send() {
  return (sending = sending || (async () => {
    const b = box(); const id = D.cur; if (!b.packet || !b.outbox.length) return { sent: 0, dropped: 0, error: null };
    const before = b.outbox; const r = await flush(before, b.packet, records => req('POST', `/api/teacher/classes/${id}/records`, { records }));
    b.outbox = queue(r.left, b.outbox.filter(x => !before.includes(x))); persist(); return r; // 보내는 동안 새로 담긴 것은 남긴다
  })().finally(() => { sending = null; }));
}
async function refresh() {
  if (!D || !D.cur) return paint();
  try {
    await pull(); const r = await send(); if (r.sent) { await pull(); UI.msg = `밀린 기록 ${r.sent}건을 보냈어요.`; UI.bad = false; }
    UI.offline = false;
    if (r.dropped) { UI.msg = `반 자료에서 빠진 기록 ${r.dropped}건은 보내지 않았어요.`; UI.bad = true; }
    if (r.error) { UI.msg = r.error.message; UI.bad = true; UI.offline = !!r.error.offline; }
  } catch (e) {
    if (e.status === 401) { V = { screen: 'login' }; return paint(); }
    if (e.status === 404) return load(); // 연결이 끊겼을 수 있다
    UI.offline = !!e.offline; if (!e.offline) { UI.msg = e.message; UI.bad = true; }
  }
  paint();
}
// 기록을 담고 바로 보낸다. 인터넷이 없으면 담아 두었다가 연결되면 보낸다.
async function submit(records, okText) {
  const b = box(); b.outbox = queue(b.outbox, records); persist();
  const r = await send();
  if (r.error) { UI.offline = !!r.error.offline; return say(r.error.offline ? '이 기기에 담아 두었어요. 인터넷에 연결되면 보내요.' : r.error.message, !r.error.offline); }
  try { await pull(); } catch { /* 다음에 다시 받는다 */ }
  say(r.dropped ? `반 자료에서 빠진 기록 ${r.dropped}건은 보내지 않았어요.` : okText, !!r.dropped);
}

// ----- 화면 -----
const brand = '<span class="brand">Phone-Teacher</span>';
const previewBanner = () => (D && D.user && D.user.preview ? '<div class="msg" role="status">관리자 미리보기예요. 샘플 데이터이고, 고치거나 보내도 저장되지 않아요.</div>' : '');
const msg = () => previewBanner() + (UI.msg ? `<div class="msg${UI.bad ? ' bad' : ''}" role="status">${esc(UI.msg)}</div>` : '');
const plain = inner => `<main class="plain">${brand}${inner}${msg()}<p class="mute small"><a href="https://ministry-secretary.pages.dev/privacy" target="_blank" rel="noopener">개인정보처리방침</a></p></main>`;
const field = (name, label, type = 'text', attrs = '') => `<label class="f">${label}<input name="${name}" type="${type}" ${attrs}></label>`;

function loginView() {
  const why = { denied: '로그인을 취소했어요.', expired: '로그인 시간이 지났어요. 다시 시도해 주세요.', failed: '로그인하지 못했어요. 다시 시도해 주세요.', unavailable: '포네 서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.' }[new URLSearchParams(location.search).get('login')];
  return plain(`<h1>교사 로그인</h1>${why ? `<p class="msg bad" role="alert">${esc(why)}</p>` : ''}<p class="mute">교역자와 함께 우리 반을 챙기는 곳이에요. 포네 계정으로 로그인해 주세요.</p>${invite ? '<p class="mute">초대를 받으셨어요. 로그인하면 이어서 연결을 신청해요.</p>' : ''}
    <a class="pri" href="/auth/login">포네 계정으로 로그인</a>
    <p class="mute small">계정이 없으면 교역자에게 가입 방법을 물어보세요.</p>
    <details class="mute small"><summary>관리자 미리보기</summary><form data-form="preview" class="card">${field('code', '관리자 코드', 'password', 'required autocomplete="off" autocapitalize="characters"')}<button>샘플로 둘러보기</button></form><p class="mute small">샘플 데이터로만 화면을 보여 드려요. 실제 계정·학생 정보는 열리지 않아요.</p></details>`);
}
function joinView() {
  const waiting = D.classes.filter(c => c.status === 'pending');
  return plain(`<h1>반 연결</h1>
    ${waiting.map(c => `<div class="card"><b>${esc(c.dept)} ${esc(c.className)}</b><p class="mute small">${esc(c.owner)} 님의 승인을 기다리고 있어요.</p><div class="row"><button data-act="reload">다시 확인</button><button class="link" data-act="leave" data-id="${c.id}">신청 취소</button></div></div>`).join('')}
    <form data-form="accept" class="card">${field('code', '교역자에게 받은 초대 코드', 'text', `required autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX" value="${esc(invite)}"`)}
    <label class="check"><input type="checkbox" name="agree" required> 학생 정보는 맡은 반을 돌보는 데에만 쓰고, 다른 곳에 옮기거나 알리지 않겠습니다.</label><button class="pri">연결 신청</button></form>
    <div class="row">${D.cur ? '<button data-act="back">우리 반으로</button>' : ''}<button data-act="prep">내 공과 준비실</button><button class="link" data-act="logout">로그아웃(${esc(D.user.email)})</button></div>`);
}

const TABS = [['week', '이번 주'], ['les', '공과'], ['att', '출석'], ['cls', '우리 반'], ['share', '나눔']];
const ICON = {
  les: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M8 8h7M8 12h7"/>',
  week: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>', att: '<path d="M4 4h16v16H4zM8 12l3 3 5-6"/>',
  cls: '<circle cx="9" cy="9" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 6.5a3 3 0 010 5.5M17.5 14.5c2.2.8 3.5 2.8 3.5 5.5"/>', share: '<path d="M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5"/>',
};
const tag = (t, c = '') => `<span class="tag ${c}">${esc(t)}</span>`;
const care = s => (s.absent ? tag(`${s.absent}번 연속 결석`, 'warn') : '') + (s.birth ? tag(s.birth.in ? `${dayLabel(s.birth.date)} 생일` : '오늘 생일') : '');
const dots = past => `<span class="dots" role="img" aria-label="최근 ${past.length}번 중 ${past.filter(Boolean).length}번 출석">${past.map(v => `<i class="${v ? 'on' : ''}"></i>`).join('')}</span>`;

function weekView(p, b, today) {
  const s = weekService(p, today); const list = students(p, b.sent, b.outbox, today).filter(x => x.absent || x.birth);
  const l = s && s.lesson; const row = (k, v) => (v ? `<p><b>${k}</b> ${esc(v)}</p>` : '');
  return `${s ? `<section class="card"><p class="mute small">${esc(dayLabel(s.date))} ${esc(s.time)} ${esc(s.place)} · ${esc(s.title)}</p>
      ${l ? `<h2 class="lesson">${esc(l.title || '이번 과')}</h2>${row('본문', l.scripture)}${row('암송', l.memory)}${row('활동', l.activity)}${row('준비물', l.supplies)}` : '<p>이 예배에는 아직 공과가 없어요.</p>'}</section>
      <button class="pri" data-act="tab" data-tab="att">출석 부르기</button>` : '<section class="card"><p>아직 예배 일정이 없어요.</p></section>'}
    <h2>이번 주 챙길 일</h2><section class="card">${list.length ? list.map(x => `<div class="line"><span>${esc(x.name)}</span><span>${care(x)}</span></div>`).join('') : '<p class="mute">지금은 따로 챙길 일이 없어요.</p>'}</section>
    ${p.notices.length ? `<h2>부서 공지</h2><section class="card">${p.notices.map(n => `<p class="pre">${esc(n.text)}</p><p class="mute small">${n.date ? esc(dayLabel(n.date)) : ''}</p>`).join('')}</section>` : ''}`;
}
// 공과 모아 보기: 다가오는 공과를 먼저, 지난 공과는 아래에(반 자료에 담긴 예배만)
function lessonView(p, b, today) {
  const row = (k, v) => (v ? `<p><b>${k}</b> ${esc(v)}</p>` : '');
  const has = p.services.filter(s => s.lesson && (s.lesson.title || s.lesson.scripture));
  const up = has.filter(s => s.date >= today), past = has.filter(s => s.date < today).reverse();
  const card = s => `<section class="card"><p class="mute small">${esc(dayLabel(s.date))} · ${esc(s.title)}</p><h2 class="lesson">${esc(s.lesson.title || '공과')}</h2>${row('본문', s.lesson.scripture)}${row('암송', s.lesson.memory)}${row('활동', s.lesson.activity)}${row('준비물', s.lesson.supplies)}</section>`;
  if (!has.length) return '<section class="card"><p>아직 받은 공과가 없어요.</p><p class="mute small">교역자가 예배에 공과를 넣으면 여기에 나타나요.</p></section>';
  return `${up.length ? `<h2>다가오는 공과</h2>${up.map(card).join('')}` : ''}${past.length ? `<h2>지난 공과</h2>${past.map(card).join('')}` : ''}`;
}
function pickService(p, today) {
  const past = p.services.filter(s => s.date <= today).pop();
  if (!p.services.some(s => s.id === UI.service)) UI.service = ((past && Date.parse(today) - Date.parse(past.date) <= 3 * 864e5 ? past : weekService(p, today)) || {}).id || 0;
  return p.services.find(s => s.id === UI.service);
}
const markOf = (b, saved, sid, pid) => { const d = b.draft[`${sid}:${pid}`]; return d === undefined ? saved[pid] : d; };
function attView(p, b, today) {
  const s = pickService(p, today); if (!s) return '<section class="card"><p>아직 예배 일정이 없어요.</p></section>';
  const saved = attendanceOf(s.id, p, b.sent, b.outbox);
  const marks = p.students.map(x => markOf(b, saved, s.id, x.id)); const changed = Object.keys(b.draft).filter(k => k.startsWith(s.id + ':')).length; const waiting = b.outbox.filter(r => r.kind === 'attendance').length;
  return `<label class="f">예배<select data-service>${p.services.map(x => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${esc(dayLabel(x.date))} ${esc(x.title)}</option>`).join('')}</select></label>
    <div class="line"><span>출석 <b>${marks.filter(v => v === true).length}</b> · 남음 <b>${marks.filter(v => v === undefined).length}</b></span><button data-act="all">남은 학생 모두 출석</button></div>
    <section class="card tight">${p.students.map((x, i) => `<div class="line"><span class="name">${esc(x.name)}</span><span class="pair">${[[true, '출석', 'yes'], [false, '결석', 'no']].map(([v, t, c]) => `<button class="mark ${marks[i] === v ? c : ''}" aria-pressed="${marks[i] === v}" aria-label="${esc(x.name)} ${t}" data-act="mark" data-id="${x.id}" data-v="${v ? 1 : 0}">${t}</button>`).join('')}</span></div>`).join('')}</section>
    <button class="pri" data-act="sendatt"${changed ? '' : ' disabled'}>${changed ? `교역자에게 보내기(${changed}명)` : '바뀐 출석이 없어요'}</button>
    ${waiting ? `<p class="mute small">보내기를 기다리는 출석 ${waiting}건</p>` : ''}
    <form data-form="friend" class="card"><h3>새 친구 등록 요청</h3><label class="f">이름<input name="friend" data-text="friend" maxlength="20" required value="${esc(UI.text.friend)}"></label><label class="f">메모(선택)<input name="memo" data-text="memo" maxlength="200" value="${esc(UI.text.memo)}"></label><button>요청 보내기</button></form>`;
}
function clsView(p, b, today) {
  const list = students(p, b.sent, b.outbox, today); const first = list.filter(x => x.absent || x.birth); const rest = list.filter(x => !x.absent && !x.birth);
  const rows = a => `<section class="card tight">${a.map(x => `<div class="line"><span class="name">${esc(x.name)}<span class="care">${care(x)}</span></span>${dots(x.past)}</div>`).join('')}</section>`;
  return `${first.length ? `<h2>먼저 챙길 아이</h2>${rows(first)}` : ''}<h2>${first.length ? '다른 아이' : '우리 반'} ${rest.length}명</h2>${rows(rest)}<p class="mute small">점은 최근 4번의 출석이에요(채운 점 출석, 빈 점 결석).</p>`;
}
const KIND = { attendance: '출석', note: '돌봄', report: '주간 보고', newfriend: '새 친구' };
function shareView(p, b) {
  if (!p.students.some(s => s.id === UI.who)) UI.who = 0;
  const mine = [...b.outbox.map(r => ({ ...r, waiting: true })), ...b.sent].filter(r => r.kind !== 'attendance').slice(0, 30);
  const text = r => (r.kind === 'note' ? `${r.data.name || (p.students.find(s => s.id === r.data.person_id) || {}).name || ''}: ${r.data.text}` : r.kind === 'report' ? r.data.text : r.data.name);
  return `<form data-form="note" class="card"><h3>기도제목 · 돌봄 메모</h3><div class="chips">${p.students.map(s => `<button type="button" class="chip${UI.who === s.id ? ' on' : ''}" aria-pressed="${UI.who === s.id}" data-act="who" data-id="${s.id}">${esc(s.name)}</button>`).join('')}</div>
      <label class="f">종류<select data-type><option value="prayer"${UI.type === 'prayer' ? ' selected' : ''}>기도제목</option><option value="care"${UI.type === 'care' ? ' selected' : ''}>돌봄 메모</option></select></label>
      <label class="f">내용<textarea data-text="note" maxlength="500" required placeholder="아이에게 필요한 기도와 살필 일을 짧게 적어 주세요">${esc(UI.text.note)}</textarea></label><button class="pri">보내기</button></form>
    <form data-form="report" class="card"><h3>이번 주 한 줄 보고</h3><label class="f">보고<textarea data-text="report" maxlength="500" required>${esc(UI.text.report)}</textarea></label><button>보고 올리기</button></form>
    <h2>내가 보낸 기록</h2><section class="card">${mine.length ? mine.map(r => `<div class="sent"><div class="line"><b>${KIND[r.kind]}</b>${r.waiting ? tag('보내기 대기', 'warn') : r.received ? tag('교역자 확인') : tag('보냄', 'plain')}</div><p class="mute small pre">${esc(text(r))}</p></div>`).join('') : '<p class="mute">아직 보낸 기록이 없어요.</p>'}</section>
    <p class="mute small">보낸 내용은 담당 교역자에게 가요.</p>`;
}
function mainView() {
  const c = cls(); const b = box(); const p = b.packet; const today = kstDay(); const many = D.classes.filter(x => x.status === 'active');
  const body = p ? ({ week: weekView, les: lessonView, att: attView, cls: clsView, share: shareView })[UI.tab](p, b, today) : '<section class="card"><p><b>아직 반 자료가 오지 않았어요.</b></p><p class="mute small">교역자가 Pro를 열면 학생과 공과가 보여요.</p><button data-act="reload">다시 확인</button></section>';
  return `<header><div class="line">${brand}${many.length > 1 ? `<select data-class aria-label="반 바꾸기">${many.map(x => `<option value="${x.id}"${x.id === c.id ? ' selected' : ''}>${esc(x.dept)} ${esc(x.className)}</option>`).join('')}</select>` : `<span class="mute small">${esc(c.dept)} ${esc(c.className)}</span>`}</div>
      <h1>${{ week: '이번 주 우리 반', les: '공과', att: '출석', cls: '우리 반', share: '나눔' }[UI.tab]}</h1>${UI.offline ? '<div class="msg">오프라인이에요. 저장해 둔 자료를 보여 드려요.</div>' : ''}</header>
    <main>${msg()}${body}<div class="row foot"><button class="link" data-act="reload">새로 받기</button><button class="link" data-act="prep">내 공과 준비실</button><button class="link" data-act="join">반 추가</button><button class="link" data-act="leave" data-id="${c.id}">이 반 나가기</button><button class="link" data-act="logout">로그아웃</button></div></main>
    <nav aria-label="화면 이동">${TABS.map(([k, l]) => `<button data-act="tab" data-tab="${k}"${UI.tab === k ? ' class="on" aria-current="page"' : ''}><svg aria-hidden="true" viewBox="0 0 24 24">${ICON[k]}</svg>${l}</button>`).join('')}</nav>`;
}
function paint() {
  const y = window.scrollY;
  root.innerHTML = V.screen === 'login' ? loginView() : V.screen === 'join' ? joinView() : V.screen === 'main' ? mainView() : V.screen === 'prep' ? PREP.view()
    : V.screen === 'off' ? plain('<h1>교사 연동은 준비 중이에요</h1><p>교역자와 반을 연결하는 기능은 준비가 끝나면 열려요. 그동안 개인 공과 준비실은 쓸 수 있어요.</p><button class="pri" data-act="prep">내 공과 준비실</button><div class="row"><button class="link" data-act="logout">로그아웃</button></div>')
      : V.screen === 'error' ? plain(`<h1>열지 못했어요</h1><p>${esc(V.error)}</p><button data-act="reload">다시 시도</button>`) : plain('<p class="mute">불러오는 중…</p>');
  window.scrollTo(0, y);
}

// ----- 동작 -----
const clearDevice = () => { try { Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)); } catch { /* */ } };
const PREP = makePrep({ req, esc, say, paint: () => paint(), plain, setScreen: s => { V = { screen: s }; }, back: () => { V = D && D.cur ? { screen: 'main' } : D && D.classes ? { screen: 'join' } : { screen: 'off' }; paint(); } });
const ACT = {
  reload: () => { UI.msg = ''; load(); },
  tab: d => { UI.tab = d.tab; UI.msg = ''; paint(); window.scrollTo(0, 0); },
  join: () => { V = { screen: 'join' }; say(''); },
  back: () => { invite = ''; ls.del('invite'); V = { screen: 'main' }; say(''); },
  mark: d => { const b = box(); b.draft[`${UI.service}:${Number(d.id)}`] = d.v === '1'; UI.msg = ''; persist(); paint(); },
  all: () => { const b = box(); const saved = attendanceOf(UI.service, b.packet, b.sent, b.outbox); for (const s of b.packet.students) if (markOf(b, saved, UI.service, s.id) === undefined) b.draft[`${UI.service}:${s.id}`] = true; persist(); paint(); },
  sendatt: async () => {
    const b = box(); const keys = Object.keys(b.draft).filter(k => k.startsWith(UI.service + ':'));
    const records = keys.map(k => ({ kind: 'attendance', data: { service_id: UI.service, person_id: Number(k.split(':')[1]), present: b.draft[k] } }));
    for (const k of keys) delete b.draft[k];
    await submit(records, '보냈어요. 교역자의 출석부에 반영돼요.');
  },
  who: d => { UI.who = Number(d.id); paint(); },
  leave: async d => {
    if (!window.confirm('이 반의 연결을 끊을까요? 다시 보려면 새 초대 코드가 필요해요.')) return;
    try { await req('POST', `/api/teacher/classes/${Number(d.id)}/leave`, {}); delete D.links[d.id]; persist(); UI.msg = ''; await load(); } catch (e) { say(e.message, true); }
  },
  logout: async () => {
    const left = D ? Object.values(D.links).reduce((n, b) => n + b.outbox.length + Object.keys(b.draft).length, 0) : 0;
    if (left && !window.confirm(`아직 보내지 않은 기록 ${left}건이 지워져요. 로그아웃할까요?`)) return;
    try { await req('POST', '/auth/logout', {}); } catch (e) { return say(e.message, true); }
    clearDevice(); D = null; UI.msg = ''; V = { screen: 'login' }; paint();
  },
};
const FORM = {
  preview: async f => { await req('POST', '/auth/preview', { code: f.get('code') }); UI.msg = ''; await load(); },
  accept: async f => { await req('POST', '/api/teacher/accept', { code: f.get('code') }); invite = ''; ls.del('invite'); UI.msg = '연결을 신청했어요. 교역자가 승인하면 우리 반이 보여요.'; UI.bad = false; await load(); },
  friend: async () => { const name = UI.text.friend.trim(); if (!name) return say('새 친구 이름을 적어 주세요.', true); const r = { kind: 'newfriend', key: crypto.randomUUID(), data: { name, memo: UI.text.memo.trim() } }; UI.text.friend = UI.text.memo = ''; await submit([r], '새 친구 등록을 요청했어요.'); },
  note: async () => { if (!UI.who) return say('어느 아이인지 먼저 골라 주세요.', true); const t = UI.text.note.trim(); if (!t) return say('내용을 적어 주세요.', true); const r = { kind: 'note', key: crypto.randomUUID(), data: { person_id: UI.who, type: UI.type, text: t } }; UI.text.note = ''; await submit([r], '보냈어요.'); },
  report: async () => { const t = UI.text.report.trim(); if (!t) return say('보고 내용을 적어 주세요.', true); const r = { kind: 'report', key: crypto.randomUUID(), data: { date: kstDay(), text: t } }; UI.text.report = ''; await submit([r], '보고를 올렸어요.'); },
};
Object.assign(ACT, PREP.act); Object.assign(FORM, PREP.form); // 개인 공과 준비실
root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act](b.dataset); });
root.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target; if (UI.busy) return; UI.busy = true; const button = f.querySelector('button:not([type=button])'); if (button) button.disabled = true;
  try { await FORM[f.dataset.form](new FormData(f)); } catch (err) { UI.msg = err.message; UI.bad = true; if (button) button.disabled = false; const old = f.parentElement.querySelector('.msg'); if (old) old.remove(); f.insertAdjacentHTML('afterend', msg()); UI.msg = ''; }
  UI.busy = false;
});
root.addEventListener('input', e => { const k = e.target.dataset.text; if (k) UI.text[k] = e.target.value; });
root.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-service]')) { UI.service = Number(t.value); paint(); }
  else if (t.matches('[data-type]')) UI.type = t.value;
  else if (t.matches('[data-class]')) { D.cur = Number(t.value); UI.service = 0; UI.who = 0; persist(); refresh(); }
});
const again = () => { if (V.screen === 'main' && !UI.busy && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) { if (UI.offline) load(); else refresh(); } };
window.addEventListener('online', again);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') again(); });
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* 오프라인 실행만 안 될 뿐 */ }));
paint(); load();
