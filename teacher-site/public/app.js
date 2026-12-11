// 독립 교사 사이트의 첫 화면(뼈대): 로그인 여부만 확인한다. 기능 화면은 다음 단계에서 이전한다.
const app = document.getElementById('app');
const NOTE = { denied: '로그인을 취소했어요.', expired: '로그인 시간이 지났어요. 다시 시도해 주세요.', failed: '로그인하지 못했어요. 다시 시도해 주세요.', unavailable: '포네 서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.' };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
(async () => {
  const why = new URLSearchParams(location.search).get('login');
  let me = null; try { me = (await (await fetch('/api/me', { credentials: 'same-origin' })).json()).user; } catch { /* 오프라인 */ }
  app.replaceChildren();
  if (me) {
    app.append(el('h1', {}, '포네 티처'), el('p', {}, `${me.name || me.email} 선생님, 안녕하세요.`), el('p', { className: 'mute' }, '교사 화면은 곧 이곳으로 옮겨져요.'));
    const out = el('button', { className: 'btn line', type: 'button' }, '로그아웃');
    out.onclick = async () => { await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }); location.replace('/'); };
    app.append(out);
  } else {
    app.append(el('h1', {}, '포네 티처'), el('p', { className: 'mute' }, '교회학교 교사를 위한 출석·공과 도구예요. 포네 계정으로 로그인해 주세요.'));
    if (why && NOTE[why]) app.append(el('p', { className: 'err', role: 'alert' }, NOTE[why]));
    app.append(el('a', { className: 'btn', href: '/auth/login' }, '포네 계정으로 로그인'));
  }
})();
