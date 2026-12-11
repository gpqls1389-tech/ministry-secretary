// 로그인과 사용자별 서버 저장. /api가 없거나(정적 미리보기) 서버 설정 전이면 로컬 모드(이 브라우저에만 저장)로 동작한다.
import { KEY, emptyState, validateState } from './store.js';
import { nextDelay } from './savedelay.js';
import { desktopFile, makeFileAdapter, STORAGE_KEY, MIGRATE_KEY } from './localfile.js';
import { offlineEnabled, saveCopy, readCopy, lastUser, clearOfflineData } from './offline.js';
import { writePending, readPending, clearPending, pendingAction } from './pending.js';
import { loadImages } from './images.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const AUTH = { mode: 'local', reason: '', user: null, version: 0, status: 'saved', message: '', storage: null, onStatus: () => {}, onConflict: () => {} };

async function req(method, path, body) {
  let r; try { r = await fetch(path, { method, credentials: 'same-origin', headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { throw Object.assign(new Error('서버에 연결할 수 없어요. 인터넷 연결을 확인하세요.'), { offline: true }); }
  if (!(r.headers.get('content-type') || '').includes('application/json')) throw Object.assign(new Error('api-missing'), { missing: true });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || '오류가 발생했어요.'), { status: r.status, data: j }); return j;
}
export const accountApi = {
  logout: async () => { try { await req('POST', '/api/logout', {}); } finally { /* 쿠키는 서버가 지움 */ } },
  logoutAll: () => req('POST', '/api/logout-all', {}),
  signups: () => req('GET', '/api/admin/signups'),
  signupApprove: id => req('POST', '/api/admin/signups/approve', { id }),
  signupReject: id => req('POST', '/api/admin/signups/reject', { id }),
  adminOverview: () => req('GET', '/api/admin/overview'),
  adminUsage: () => req('GET', '/api/admin/usage'),
  adminMembers: () => req('GET', '/api/admin/members'),
  adminMember: (action, id, password) => req('POST', '/api/admin/members/' + action, { id, password }),
  adminNotice: () => req('GET', '/api/admin/notice'),
  adminNoticeSave: text => req('POST', '/api/admin/notice', { text }),
  adminLog: () => req('GET', '/api/admin/log'),
  changePassword: (current, next) => req('POST', '/api/password', { current, next }),
  deleteAccount: password => req('POST', '/api/delete-account', { password }),
  pinStatus: () => req('GET', '/api/pin'),
  totpStatus: () => req('GET', '/api/totp'),
  totpSetup: password => req('POST', '/api/totp/setup', { password }),
  totpEnable: code => req('POST', '/api/totp/enable', { code }),
  totpDisable: (password, code) => req('POST', '/api/totp/disable', { password, code }),
  history: () => req('GET', '/api/history'),
  historyGet: id => req('GET', '/api/history/' + encodeURIComponent(id)),
  historyRestore: id => req('POST', '/api/history/restore', { id }),
  pinSetup: (password, pin, label) => req('POST', '/api/pin', { password, pin, label }),
  pinRemove: (all = false) => req('POST', '/api/pin/remove', { all }),
};
// 데스크톱 프로그램이면 로그인 정보를 Windows 계정 암호화로 저장할 수 있다(사이트에서는 브라우저의 비밀번호 저장 기능을 쓴다)
export const desktopCred = () => (window.mbDesktop && window.mbDesktop.cred) || null;
// 이 기기 이름(간편 로그인 목록에 표시): 운영체제 + 앱/브라우저 정도만
export function deviceLabel(ua = navigator.userAgent) {
  const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iPhone·iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : '기기';
  const app = /MokhoeBiseoDesktop\//.test(ua) ? '데스크톱 앱' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : '브라우저';
  return `${os} · ${app}`;
}
const EMAIL_KEY = 'ministry-secretary:email';
const lsGet = k => { try { return window.localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* 저장 못 해도 로그인은 된다 */ } };
export const imageApi = {
  status: () => req('GET', '/api/image/status'),
  generate: b => req('POST', '/api/image/generate', b),
};
// 커뮤니티(게시판, MB12.9)
const id_ = v => encodeURIComponent(v);
// Phone-Teacher 연동(교역자 쪽)
export const teacherApi = {
  links: () => req('GET', '/api/teacher/links'),
  access: id => req('GET', `/api/teacher/links/${Number(id)}/access`),
  invite: b => req('POST', '/api/teacher/invites', b),
  approve: id => req('POST', `/api/teacher/links/${Number(id)}/approve`, {}),
  remove: id => req('DELETE', `/api/teacher/links/${Number(id)}`, {}),
  packet: (id, packet) => req('PUT', `/api/teacher/links/${Number(id)}/packet`, packet),
  inbox: () => req('GET', '/api/teacher/inbox'),
  ack: items => req('POST', '/api/teacher/inbox/ack', { items }),
};
export const churchApi = {
  info: () => req('GET', '/api/church'),
  create: (name, person) => req('POST', '/api/church', { name, person }),
  join: (code, person) => req('POST', '/api/church/join', { code, person }),
  newInvite: () => req('POST', '/api/church/invite', {}),
  members: () => req('GET', '/api/church/members'),
  saveMe: name => req('PUT', '/api/church/me', { name }),
  saveMember: (id, patch) => req('PUT', '/api/church/members/' + id_(id), patch),
  removeMember: id => req('DELETE', '/api/church/members/' + id_(id), {}),
  leave: () => req('POST', '/api/church/leave', {}),
  shares: o => req('GET', '/api/church/shares?' + new URLSearchParams(o)),
  share: id => req('GET', '/api/church/shares/' + id_(id)),
  saveShare: b => req('POST', '/api/church/shares', b),
  imported: id => req('POST', `/api/church/shares/${id_(id)}/imported`, {}),
  deleteShare: id => req('DELETE', '/api/church/shares/' + id_(id), {}),
  posts: (before = 0) => req('GET', '/api/church/posts?before=' + id_(before)),
  post: id => req('GET', '/api/church/posts/' + id_(id)),
  savePost: (title, body) => req('POST', '/api/church/posts', { title, body }),
  deletePost: id => req('DELETE', '/api/church/posts/' + id_(id), {}),
  pray: (id, on) => req('POST', `/api/church/posts/${id_(id)}/pray`, { on }),
  comment: (kind, id, body) => req('POST', '/api/church/comments', { kind, id, body }),
  deleteComment: id => req('DELETE', '/api/church/comments/' + id_(id), {}),
};
export const communityApi = {
  posts: ({ category = '', before = 0, q = '', mine = '' } = {}) => req('GET', `/api/community/posts?category=${encodeURIComponent(category)}&before=${Number(before) || 0}&q=${encodeURIComponent(q)}&mine=${encodeURIComponent(mine)}`),
  me: () => req('GET', '/api/community/me'),
  saveMe: b => req('PUT', '/api/community/me', b),
  members: ({ q = '', before = 0 } = {}) => req('GET', `/api/community/members?q=${encodeURIComponent(q)}&before=${Number(before) || 0}`),
  card: mid => req('GET', '/api/community/members/' + encodeURIComponent(mid)),
  block: (mid, blocked) => req('POST', '/api/community/block/' + encodeURIComponent(mid), { blocked }),
  rooms: () => req('GET', '/api/community/rooms'),
  roomMessages: (id, after = 0) => req('GET', `/api/community/rooms/${encodeURIComponent(id)}/messages?after=${Number(after) || 0}`),
  sendChat: (id, body) => req('POST', `/api/community/rooms/${encodeURIComponent(id)}/messages`, { body }),
  delChat: id => req('DELETE', '/api/community/chat/messages/' + encodeURIComponent(id), {}),
  hideChat: (id, hidden) => req('POST', `/api/community/chat/messages/${encodeURIComponent(id)}/hide`, { hidden }),
  createRoom: b => req('POST', '/api/community/rooms', b),
  saveRoom: (id, b) => req('PUT', '/api/community/rooms/' + encodeURIComponent(id), b),
  delRoom: id => req('DELETE', '/api/community/rooms/' + encodeURIComponent(id), {}),
  inbox: () => req('GET', '/api/community/dm'),
  thread: (mid, before = 0) => req('GET', `/api/community/dm/${encodeURIComponent(mid)}?before=${Number(before) || 0}`),
  sendDm: (mid, body) => req('POST', '/api/community/dm/' + encodeURIComponent(mid), { body }),
  delDm: id => req('DELETE', '/api/community/dm/message/' + encodeURIComponent(id), {}),
  post: id => req('GET', '/api/community/posts/' + encodeURIComponent(id)),
  create: b => req('POST', '/api/community/posts', b),
  update: (id, b) => req('PUT', '/api/community/posts/' + encodeURIComponent(id), b),
  removePost: id => req('DELETE', '/api/community/posts/' + encodeURIComponent(id), {}),
  comment: (id, body) => req('POST', `/api/community/posts/${encodeURIComponent(id)}/comments`, { body }),
  removeComment: id => req('DELETE', '/api/community/comments/' + encodeURIComponent(id), {}),
  like: id => req('POST', `/api/community/posts/${encodeURIComponent(id)}/like`, {}),
  pin: (id, pinned) => req('POST', `/api/community/posts/${encodeURIComponent(id)}/pin`, { pinned }),
  hidePost: (id, hidden) => req('POST', `/api/community/posts/${encodeURIComponent(id)}/hide`, { hidden }),
  hideComment: (id, hidden) => req('POST', `/api/community/comments/${encodeURIComponent(id)}/hide`, { hidden }),
  report: (kind, id, reason) => req('POST', '/api/community/report', { kind, id, reason }),
  reports: () => req('GET', '/api/community/reports'),
  clearReports: (kind, id) => req('POST', '/api/community/reports/clear', { kind, id: Number(id) }),
  summary: () => req('GET', '/api/community/summary'),
  seen: () => req('POST', '/api/community/seen', {}),
};
export const receiptApi = {
  put: data => req('POST', '/api/receipts', { data }),
  remove: id => req('DELETE', '/api/receipts/' + encodeURIComponent(id), {}),
};

function localStorageSafe() {
  try { const t = '__t'; window.localStorage.setItem(t, '1'); window.localStorage.removeItem(t); return window.localStorage; }
  catch { const m = new Map(); window.__memOnly = true; return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; }
}

// 서버에 올리지 못한 변경의 임시 보관(이 기기, 계정별). 서버 저장에 성공하면 지운다.
const lsRaw = () => { try { return window.localStorage; } catch { return null; } };
const pendingWrite = v => { const ls = lsRaw(); return !!(ls && AUTH.user) && writePending(ls, AUTH.user.email, v, AUTH.version); };
const pendingClear = () => { const ls = lsRaw(); if (ls && AUTH.user) clearPending(ls, AUTH.user.email); };
AUTH.discardPending = () => pendingClear();

// ---- 서버 저장 어댑터: store는 동기 저장소를 기대하므로 메모리에 두고 변경 시 서버로 보낸다 ----
function makeAdapter(initial, serverStr = initial, startDirty = false) {
  let cache = initial, dirty = false, inflight = false, timer = null, retry = 0, blocked = false, savedStr = serverStr, firstDirtyAt = 0;
  const mirror = (state, version) => { const ls = lsRaw(); if (ls && AUTH.user && offlineEnabled(ls)) saveCopy(ls, AUTH.user, state, version); }; // 오프라인 사용을 켠 사람만: 서버에 올라간 마지막 상태를 이 기기에 복사
  const set = (s, m = '') => { AUTH.status = s; AUTH.message = m; AUTH.onStatus(s, m); };
  async function flush() {
    if (inflight || blocked) { timer = null; return; } inflight = true; clearTimeout(timer); timer = null;
    try {
      if (dirty && !blocked) { // 저장하는 동안 또 바뀌었으면 바로 다시 올리지 않고 finally에서 간격을 두고 예약한다
        dirty = false; firstDirtyAt = 0; const snap = cache;
        try {
          set('syncing'); const wantSnap = AUTH.snapNext === true; // 비우기·가져오기·덮어쓰기처럼 되돌릴 수 있어야 하는 저장은 서버가 이전 상태를 꼭 보관하게 한다
          const r = await req('PUT', '/api/state', wantSnap ? { baseVersion: AUTH.version, state: snap, snap: true } : { baseVersion: AUTH.version, state: snap });
          AUTH.version = r.version; retry = 0; savedStr = snap; mirror(snap, r.version); if (wantSnap) AUTH.snapNext = false; if (!dirty) { set('saved'); pendingClear(); } else set(pendingWrite(cache) ? 'pending' : 'saving'); } // 그 사이 더 바뀌었으면 새 서버 버전을 기준으로 임시 보관을 갱신
        catch (e) {
          dirty = true;
          if (e.status === 409) { blocked = true; set('failed', '다른 기기에서 먼저 저장했어요.'); AUTH.onConflict(e.data.version); return; }
          if (e.status === 401) { blocked = true; set('failed', '로그인이 만료됐어요. 새로고침해서 다시 로그인하세요. (저장되지 않은 변경이 있습니다)'); return; }
          if (e.status === 413 || e.status === 422) { blocked = true; set('failed', e.message); return; }
          if (e.offline) { set('offline', '인터넷에 연결되면 자동으로 저장해요. 그동안의 변경은 이 기기에 보관돼요.'); timer = setTimeout(flush, 15000); return; } // 연결이 끊긴 것은 ‘실패’가 아니라 ‘기다리는 중’
          retry++; set('failed', e.message + ' 자동으로 다시 시도합니다.'); timer = setTimeout(flush, Math.min(30000, 2000 * 2 ** retry)); return;
        }
      }
    } finally { inflight = false; if (dirty && !blocked && !timer) timer = setTimeout(flush, nextDelay(Date.now(), firstDirtyAt || Date.now())); }
  }
  // 화면을 숨기거나(탭 전환·앱 최소화) 인터넷이 다시 연결되면 기다리지 않고 바로 저장
  const nowFlush = () => { if (dirty && !inflight && !blocked) flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') nowFlush(); });
  window.addEventListener('pagehide', nowFlush); window.addEventListener('online', nowFlush); AUTH.flushNow = nowFlush;
  window.addEventListener('offline', () => { if (dirty) set('offline', '인터넷에 연결되면 자동으로 저장해요.'); });
  // ‘다시 시도’: 막힌 저장(다른 기기 충돌·로그인 만료)은 새로고침해야 풀린다(변경은 이 기기에 보관돼 있다)
  AUTH.retryNow = () => { if (blocked) { location.reload(); return; } retry = 0; dirty = dirty || AUTH.status === 'failed'; clearTimeout(timer); timer = null; flush(); };
  // 로그아웃처럼 저장이 끝나야 하는 일 앞에서: 바로 올리고 끝날 때까지(최대 ms) 기다린다. 다 올라갔으면 true
  AUTH.settle = async (ms = 8000) => { const until = Date.now() + ms; while ((dirty || inflight) && !blocked && Date.now() < until) { if (!inflight) await flush(); else await new Promise(r => setTimeout(r, 100)); if (AUTH.status === 'failed' || AUTH.status === 'offline') break; } return !dirty && !inflight; };
  AUTH.mirrorNow = () => mirror(savedStr || cache, AUTH.version); // 오프라인 사용을 방금 켰을 때 바로 복사
  if (startDirty) { dirty = true; firstDirtyAt = Date.now(); timer = setTimeout(flush, 1500); }
  AUTH.forceSave = async serverVersion => { AUTH.snapNext = true; AUTH.version = serverVersion; blocked = false; dirty = true; set('syncing'); await flush(); };
  window.addEventListener('beforeunload', e => { if (dirty || inflight || AUTH.status === 'failed') { e.preventDefault(); e.returnValue = ''; } });
  return {
    getItem: k => (k === KEY ? cache : null),
    setItem(k, v) {
      if (k !== KEY) return; cache = v;
      if (v === savedStr && !inflight) { dirty = false; clearTimeout(timer); timer = null; firstDirtyAt = 0; pendingClear(); set('saved'); return; } // 서버와 같은 내용이면 올리지 않는다
      if (!dirty || !firstDirtyAt) firstDirtyAt = Date.now(); dirty = true; set(pendingWrite(v) ? 'pending' : 'saving'); // 이 기기에 먼저 보관하고 잠시 뒤 서버로
      clearTimeout(timer); timer = setTimeout(flush, nextDelay(Date.now(), firstDirtyAt)); // 입력이 멈추면 한 번에 저장(계속 고쳐도 30초 안에는 저장)
    }, // 저장 오류는 상태 표시로 알림(동기 오류를 던지지 않음). 서버에 올리기 전까지 이 기기에도 임시 보관
  };
}

// 로고(로고/phone-logo-stacked.svg): 조각마다 class를 붙여 하나씩 나타나게 한다
const PROMO_URL = 'https://phone-intro.pages.dev/'; // 홍보 사이트(별도 Pages 프로젝트). 열 때 아무 정보도 덧붙이지 않는다
const LOGO = `<svg class="auth-logo" viewBox="0 0 1000 1100" role="img" aria-label="PHŌNĒ 포네"><g transform="translate(-141 -60)"><g fill="#43512E"><path class="lp lp1" d="M365 410 Q365 388 380 376 L482 293 V523 L571 577 V692 Q471 666 379 599 Q365 588 365 566Z"/><path class="lp lp2" d="M571 336 Q571 317 586 302 L785 147 Q807 130 827 143 L899 193 Q918 206 918 229 V480 Q918 501 901 515 L810 582 V339 Q810 327 799 320 L690 260 V792 L571 893Z"/><path class="lp lp3" fill="#303B23" d="M379 599 L482 523 L571 577 V692 Q474 665 379 599Z M690 582 H810 L690 680Z"/></g></g><g transform="translate(95 890)"><g fill="#43512E" fill-rule="evenodd"><path class="lp lp4" d="M0 20H51Q100 20 100 60Q100 100 51 100H24V146H0Z M24 40V80H49Q76 80 76 60Q76 40 49 40Z"/><path class="lp lp5" d="M168 20H192V70H256V20H280V146H256V91H192V146H168Z"/><path class="lp lp6" d="M459 83A67 67 0 1 1 325 83A67 67 0 1 1 459 83Z M435 83A43 47 0 1 0 349 83A43 47 0 1 0 435 83Z M357 0H427V14H357Z"/><path class="lp lp7" d="M528 20H551L619 106V20H642V146H620L551 57V146H528Z"/><path class="lp lp8" d="M718 20H810V41H742V70H801V91H742V125H810V146H718Z M730 0H798V14H730Z"/></g></g></svg>`;
// 로그인·가입 화면(왼쪽 소개 + 오른쪽 입력). preview=true면 서버 없이 모양만 보여 준다(설정 → 로그인 화면 미리보기).
function showLogin(signupOpen, { preview = false, quick = null, bootstrap = false } = {}) {
  document.body.dataset.theme = 'all'; // 로그인 화면은 항상 기본(진한 초록) 색
  return new Promise(resolve => {
    try { localStorage.removeItem('ms:splash'); } catch { /* */ } // 로그인이 필요한 상태: 다음에도 로딩 화면 없이 로그인 화면부터
    document.getElementById('splash')?.remove(); // 로그인이 필요하면 시작(로딩) 화면은 바로 걷는다(로그인 화면에 같은 등장 효과가 있다)
    document.getElementById('auth')?.remove();
    const el = document.createElement('div'); el.id = 'auth'; document.body.appendChild(el); let tab = quick ? 'quick' : 'login'; const cred = desktopCred(); let note = ''; let needCode = false; // needCode: 비밀번호는 맞고 2단계 인증 코드가 필요할 때
    let intro = true; // 로고 등장 효과는 화면을 처음 열 때만(탭을 바꿀 때는 다시 재생하지 않는다)
    const draw = (err = '') => {
      el.innerHTML = `<div class="auth-wrap${tab === 'register' ? ' reg' : ''}">
        <section class="auth-hero${intro ? ' intro' : ''}">
          <p class="auth-say"><span>포네는 사역자를 돕는 사이트입니다.</span> <span>사역자의 행정을 함께 도와 더 나은 교회를 만들어갑니다.</span></p>
          ${LOGO}
          <a class="auth-promo" href="${PROMO_URL}" target="_blank" rel="noopener noreferrer">포네 소개 홈페이지 보기 ↗</a>
        </section>
        <section class="auth-pane">
          ${preview ? '<div class="auth-preview"><span>👀 미리보기 화면이에요. 실제 로그인은 되지 않아요.</span><span class="sp"></span><button class="sm" id="pv-close" type="button">닫기</button></div>' : ''}
          <div class="auth-card">
            <h2>${tab === 'register' ? (bootstrap ? '첫 관리자 계정 만들기' : '가입 신청') : '다시 만나서 반가워요'}</h2><p class="sub2">${tab === 'quick' ? `<b>${esc(quick.email)}</b> · 이 기기에 설정한 번호 6자리를 입력하세요.` : tab === 'login' ? '이메일과 비밀번호로 로그인하세요.' : bootstrap ? '아직 계정이 없어요. 초대 코드로 관리자 계정을 만드세요.' : '신청하면 관리자가 확인한 뒤 승인해요.'}</p>
            <div class="tabs" style="margin:0 0 16px">${quick ? `<a data-t="quick" class="${tab === 'quick' ? 'on' : ''}">간편 로그인</a>` : ''}<a data-t="login" class="${tab === 'login' ? 'on' : ''}">${quick ? '비밀번호' : '로그인'}</a><a data-t="register" class="${tab === 'register' ? 'on' : ''}">${bootstrap ? '가입' : '가입 신청'}</a></div>
            ${note ? `<div class="callout" role="status" style="margin:0 0 14px"><div class="sp small">${esc(note)}</div></div>` : ''}
            ${tab === 'quick' ? `<form autocomplete="off" class="quickf"><label class="f">간편 로그인 번호<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" class="pinbox" required aria-describedby="pinhelp"></label><p id="pinhelp" class="small" style="color:var(--mute);margin:-4px 0 10px">번호는 이 기기에서만 쓸 수 있어요. 5번 틀리면 해제되고 비밀번호로 로그인해야 해요.</p><div class="err" role="alert">${esc(err)}</div><button class="pri">로그인</button><p class="small" style="margin-top:12px"><a href="#" id="pinforget">이 기기에서 간편 로그인 지우기</a></p></form>` : `<form autocomplete="on">
              <label class="f">이메일<input name="email" type="email" autocomplete="username" required></label>
              ${tab === 'register' ? `<label class="f">이름${bootstrap ? ' (선택)' : ''}<input name="name" autocomplete="name" maxlength="40"${bootstrap ? '' : ' required'}></label>${bootstrap ? '' : '<label class="f">교회·부서 (선택)<input name="org" maxlength="60" placeholder="예: 새빛교회 초등부"><span class="hint">관리자가 누구인지 알아볼 수 있게 적어 주세요.</span></label>'}` : ''}
              <label class="f">비밀번호${tab === 'register' ? ' (10자 이상)' : ''}<input name="password" type="password" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" minlength="${tab === 'register' ? 10 : 1}" required></label>
              ${tab === 'login' && needCode ? '<label class="f">인증 코드<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required><span class="hint">인증 앱의 6자리 코드를 넣어 주세요. 휴대폰을 잃어버렸다면 복구 코드를 넣으세요.</span></label>' : ''}
              <label class="small" style="display:flex;gap:6px;align-items:center;margin:-4px 0 10px;color:var(--mute)"><input type="checkbox" id="showpw"> 비밀번호 보기</label>
              ${tab === 'login' ? `<label class="small" style="display:flex;gap:6px;align-items:center;margin:-4px 0 10px;color:var(--mute)"><input type="checkbox" id="savelogin"> ${cred ? '이 컴퓨터에 이메일·비밀번호 저장 (내 컴퓨터 계정으로 암호화)' : '이메일 기억하기 (비밀번호는 브라우저의 ‘비밀번호 저장’을 쓰세요)'}</label>` : ''}
              ${tab !== 'register' ? '' : `<p class="small">${bootstrap ? '가입하면' : '신청 정보는 관리자가 보며, 승인되면'} 계정 정보와 입력한 내용이 서버에 저장돼요. <a href="/privacy.html" target="_blank" rel="noopener">개인정보처리방침</a></p>${bootstrap ? '<label class="f">초대 코드<input name="invite" autocomplete="off" required><span class="hint">관리자가 Cloudflare에 설정한 INVITE_CODE예요.</span></label>' : `<label class="f">교회 초대 코드 (선택)<input name="church" autocomplete="off" maxlength="20"><span class="hint">${signupOpen ? '교회 관리자에게 받았다면 적어 주세요. 승인되면 바로 참여해요.' : '지금은 가입 신청을 받지 않아요.'}</span></label>`}`}
              <div class="err" role="alert">${esc(err)}</div>
              <button class="pri"${tab === 'register' && !bootstrap && !signupOpen ? ' disabled' : ''}>${tab === 'login' ? '로그인' : bootstrap ? '가입하고 시작' : '가입 신청 보내기'}</button>
            </form>`}
            ${preview || tab === 'register' || !desktopFile() ? '' : '<div class="guestbox"><button class="ghost" id="filego" type="button">내 컴퓨터에만 저장하고 쓰기</button><p class="small">서버·로그인 없이 이 컴퓨터(내 문서\\목회비서 폴더)에만 저장해요. 다른 기기와는 동기화되지 않고, 설정에서 언제든 서버 계정으로 옮길 수 있어요.</p></div>'}
            ${preview || tab === 'register' ? '' : '<div class="guestbox"><div class="guestrow"><a class="btnlike ghost basicgo" href="/basic/">Phone-Basic 무료로 쓰기</a><button class="ghost" id="guestgo" type="button">게스트로 둘러보기</button></div><p class="small">Basic은 로그인 없이 이 브라우저에만 저장(한도 있음), 게스트는 가상 데이터라 저장되지 않아요.</p></div>'}
          </div>
        </section></div>`;
      intro = false;
      el.querySelectorAll('[data-t]').forEach(a => { a.onclick = () => { tab = a.dataset.t; note = ''; draw(); }; a.tabIndex = 0; a.setAttribute('role', 'button'); a.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.click(); } }; });
      if (tab === 'quick') {
        const pin = el.querySelector('[name=pin]'); pin.focus();
        pin.oninput = () => { pin.value = pin.value.replace(/\D/g, '').slice(0, 6); if (pin.value.length === 6 && !preview) el.querySelector('form').requestSubmit(); };
        el.querySelector('#pinforget').onclick = async e => { e.preventDefault(); if (preview) return; try { await req('POST', '/api/pin/forget', {}); } catch { /* 무시 */ } quick = null; tab = 'login'; draw('이 기기의 간편 로그인을 지웠어요. 비밀번호로 로그인하세요.'); };
      } else el.querySelector('#showpw').onchange = e => { const p = el.querySelector('[name=password]'); p.type = e.target.checked ? 'text' : 'password'; };
      if (tab === 'login') { // 저장해 둔 로그인 정보 채우기
        const em = el.querySelector('[name=email]'), pw = el.querySelector('[name=password]'), box = el.querySelector('#savelogin');
        if (cred) cred.get().then(c => { if (c && !em.value) { em.value = c.email; pw.value = c.password; box.checked = true; } }).catch(() => {});
        else { const saved = lsGet(EMAIL_KEY); if (saved && !em.value) { em.value = saved; box.checked = true; pw.focus(); } }
      }
      const fg = el.querySelector('#filego'); if (fg) fg.onclick = () => { lsSet(STORAGE_KEY, 'file'); el.remove(); resolve('file'); };
      const gg = el.querySelector('#guestgo'); if (gg) gg.onclick = () => { el.remove(); resolve('guest'); };
      if (preview) el.querySelector('#pv-close').onclick = () => { el.remove(); resolve(); };
      el.querySelector('form').onsubmit = async e => {
        e.preventDefault(); const f = new FormData(e.target);
        if (preview) { draw('미리보기 화면이에요. 실제 로그인은 서버를 켠 뒤에 사용할 수 있어요.'); return; }
        const btn = el.querySelector('button.pri'); btn.disabled = true;
        if (tab === 'quick') {
          try { await req('POST', '/api/pin/login', { pin: f.get('pin') }); el.remove(); resolve(); }
          catch (er) { if (er.data && er.data.code === 'no-device') { quick = null; tab = 'login'; } draw(er.message); }
          return;
        }
        try {
          const body = { email: f.get('email'), password: f.get('password') }; if (tab === 'login' && needCode) body.code = f.get('code'); if (tab === 'register') { body.name = f.get('name') || ''; if (bootstrap) body.invite = f.get('invite'); else { body.org = f.get('org') || ''; body.church = f.get('church') || ''; } }
          if (tab === 'register' && !bootstrap) { await req('POST', '/api/signup', body); tab = 'login'; note = '가입 신청을 보냈어요. 관리자가 승인하면 이 이메일과 비밀번호로 로그인할 수 있어요. 이미 가입했거나 신청한 이메일이면 새로 접수되지 않아요.'; draw(); return; }
          await req('POST', tab === 'login' ? '/api/login' : '/api/register', body);
          if (tab === 'login') { const keep = el.querySelector('#savelogin').checked;
            if (cred) { try { if (keep) await cred.save(body.email, body.password); else await cred.clear(); } catch { /* 저장 실패해도 로그인은 계속 */ } }
            else lsSet(EMAIL_KEY, keep ? String(body.email).trim() : null); }
          el.remove(); resolve();
        }
        catch (er) { note = ''; const asked = er.data && er.data.code === 'totp'; if (asked) needCode = true; draw(er.message); for (const k of ['email', 'name', 'org', 'church', ...(asked ? ['password'] : [])]) { const i = el.querySelector(`[name=${k}]`); if (i && f.get(k)) i.value = f.get(k); } }
      };
    };
    draw();
  });
}
export const openLoginPreview = () => showLogin(true, { preview: true });
// 인터넷이 없을 때: 오프라인 사용을 켠 기기에 복사본이 있으면 계정 모드로 연다(서버에 올리지 못한 변경이 있으면 그것을 우선).
function offlineStart() {
  const ls = lsRaw(); if (!ls || !offlineEnabled(ls)) return null; const u = lastUser(ls); if (!u) return null; const copy = readCopy(ls, u.email); if (!copy) return null;
  let ok = false; try { validateState(JSON.parse(copy.state)); ok = true; } catch { /* 손상된 복사본은 쓰지 않는다 */ } if (!ok) return null;
  const pend = readPending(ls, u.email); let usePend = false; if (pend) { try { validateState(JSON.parse(pend.state)); usePend = true; } catch { /* 손상된 임시 보관은 버린다 */ } }
  AUTH.mode = 'account'; AUTH.user = u; AUTH.offlineStart = true; AUTH.version = usePend ? pend.base : copy.version; AUTH.status = 'offline'; AUTH.message = '인터넷이 없어 이 기기의 복사본으로 열었어요. 연결되면 자동으로 저장해요.';
  AUTH.storage = makeAdapter(usePend ? pend.state : copy.state, copy.state, usePend); // 임시 보관이 있으면 서버에 올릴 변경으로 이어 간다
  return AUTH;
}
AUTH.clearOffline = () => { const ls = lsRaw(); if (ls) clearOfflineData(ls); }; // 로그아웃·계정 삭제 때 이 기기의 복사본을 지운다
// 내 컴퓨터에만 저장(설치형 앱): 내 문서\목회비서\data.json 을 읽어 시작한다. 읽지 못하거나 깨진 파일은 덮어쓰지 않는다.
async function fileStart(ld) {
  const r = await ld.read();
  if (!r || !r.ok) { const m = new Map(); window.__memOnly = true; AUTH.reason = 'file-error'; AUTH.fileError = (r && r.error) || '파일을 읽지 못했어요.'; AUTH.storage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; return AUTH; }
  let initial = r.state; if (initial === null) { initial = JSON.stringify(emptyState()); const w = await ld.write(initial); if (!w || !w.ok) { AUTH.fileError = (w && w.error) || ''; } } // 처음이면 빈 데이터로 시작하고 파일부터 만든다
  const setStatus = (s, m = '') => { AUTH.status = s; AUTH.message = m; AUTH.onStatus(s, m); };
  const ad = makeFileAdapter(ld, initial, { savedStr: r.state === null ? initial : r.state, onStatus: setStatus });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') ad.flushSync(); }); window.addEventListener('pagehide', () => ad.flushSync()); window.addEventListener('beforeunload', () => { ad.flushSync(); });
  AUTH.mode = 'local'; AUTH.reason = 'file'; AUTH.user = null; AUTH.filePath = r.path || ''; AUTH.storage = ad; AUTH.fileAdapter = ad; return AUTH;
}
// 시작(로딩) 화면에 실제로 하고 있는 일을 알린다(js/splash.js)
const boot = step => { try { if (typeof window !== 'undefined' && window.mbBoot) window.mbBoot(step); } catch { /* 표시 실패는 무시 */ } };
export async function initAuth() {
  const images = loadImages(); // 그림 설정은 로그인 확인과 함께 받는다(기다리는 시간을 줄인다)
  { const ld0 = desktopFile(); if (ld0 && lsGet(STORAGE_KEY) === 'file') { boot('이 컴퓨터의 데이터를 읽는 중'); await images; return fileStart(ld0); } }
  boot('로그인 확인 중');
  // 지난번에 로그인해 쓰던 기기는 데이터도 동시에 요청한다(왕복 한 번 절약). 로그인이 풀렸으면 결과를 버린다.
  const early = lsGet('ms:splash') === '1' ? req('GET', '/api/state').catch(() => null) : null; // 이 컴퓨터에만 저장하기로 한 앱은 서버·로그인을 거치지 않는다
  let me;   try { me = await req('GET', '/api/me'); } catch (e) {
    if (e.offline) { const off = offlineStart(); if (off) return off; } // 인터넷이 없고 오프라인 사용을 켜 둔 기기: 이 기기의 복사본으로 연다
    AUTH.reason = e.missing ? 'api-missing' : 'offline'; AUTH.storage = localStorageSafe(); return AUTH;
  }
  await images;
  if (!me.configured) { AUTH.reason = 'not-configured'; AUTH.storage = localStorageSafe(); return AUTH; }
  if (!me.user) {
    const r = await showLogin(me.signup, { quick: me.quick, bootstrap: me.bootstrap });
    if (r === 'file') return fileStart(desktopFile());
    if (r === 'guest') { // 게스트: 서버·이 브라우저 어디에도 저장하지 않고 메모리의 가상 데이터로만 쓴다
      const m = new Map(); AUTH.mode = 'guest'; AUTH.user = { name: '게스트', email: '' }; AUTH.storage = { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; return AUTH;
    }
    me = await req('GET', '/api/me');
  }
  AUTH.mode = 'account'; AUTH.user = me.user; AUTH.signup = !!me.signup; AUTH.admin = !!me.admin; AUTH.teacher = !!me.teacher; AUTH.teacherUrl = typeof me.teacherUrl === 'string' ? me.teacherUrl : ''; AUTH.pending = me.pending || 0; AUTH.notice = me.notice || null;
  boot('사역 데이터를 불러오는 중');
  const st = (early && await early) || await req('GET', '/api/state'); AUTH.version = st.version;
  let initial = st.state ?? JSON.stringify(emptyState()); // 새 계정은 가상 데이터 없이 빈 상태로 시작
  // 지난번에 서버에 올리지 못한 변경이 이 기기에 남아 있으면: 서버가 그대로면 자동으로 되살리고, 그 사이 다른 기기가 저장했으면 내려받기만 권한다
  let restore = false; const ls = lsRaw(); const pend = ls ? readPending(ls, me.user.email) : null;
  if (pend) {
    let valid = false; try { validateState(JSON.parse(pend.state)); valid = true; } catch { /* 손상된 임시 보관은 버린다 */ }
    const act = valid ? pendingAction(pend, { state: st.state, version: st.version }) : 'none';
    if (act === 'restore') { initial = pend.state; restore = true; AUTH.pendingNote = `저장하지 못했던 변경(${new Date(pend.at).toLocaleString('ko-KR')})을 되살려 다시 저장해요.`; }
    else if (act === 'conflict') AUTH.pendingConflict = pend;
    else clearPending(ls, me.user.email);
  }
  // 컴퓨터 데이터를 새 계정으로 옮기기(설정에서 ‘서버 계정으로 옮기기’를 누른 뒤 첫 로그인): 서버가 비어 있을 때만 옮기고, 이미 있으면 건드리지 않는다
  const ldm = desktopFile(); if (ldm && lsGet(MIGRATE_KEY) === '1') {
    lsSet(MIGRATE_KEY, null); const fr = await ldm.read(); let fok = false; try { if (fr && fr.ok && fr.state) { validateState(JSON.parse(fr.state)); fok = true; } } catch { /* 깨진 파일은 옮기지 않는다 */ }
    if (fok && st.state === null && !restore) { initial = fr.state; restore = true; AUTH.pendingNote = '이 컴퓨터의 데이터를 내 계정으로 옮겼어요. 컴퓨터의 파일은 그대로 남아 있어요.'; }
    else if (fok) AUTH.pendingNote = '서버에 이미 데이터가 있어서 컴퓨터의 데이터를 옮기지 않았어요. 컴퓨터의 파일(내 문서\\목회비서)은 그대로예요. 필요하면 설정의 ‘가져오기’로 불러오세요.';
  }
  AUTH.storage = makeAdapter(initial, st.state); // 서버가 가진 내용과 같으면 올리지 않고, 되살린 변경처럼 다르면 올린다
  if (restore) AUTH.storage.setItem(KEY, initial); // 변경으로 취급해 서버에 다시 올린다
  else if (st.state) { const ls0 = lsRaw(); if (ls0 && offlineEnabled(ls0)) saveCopy(ls0, me.user, st.state, st.version); }
  return AUTH;
}
