// 다른 포네 사이트(포네 티처)가 보낸 로그인 요청을 받는 화면. 모든 요청은 이 사이트 안(같은 출처)으로만 보낸다.
const $ = id => document.getElementById(id);
const q = new URLSearchParams(location.search);
const req = { client_id: q.get('client_id') || '', redirect_uri: q.get('redirect_uri') || '', state: q.get('state') || '', code_challenge: q.get('code_challenge') || '', code_challenge_method: q.get('code_challenge_method') || '' };
const api = async (method, path, body) => {
  const r = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) { const e = new Error(j.error || '요청을 처리하지 못했어요.'); e.code = j.code; throw e; } return j;
};
const fail = m => { $('err').textContent = m; };
const show = (id, on) => { $(id).hidden = !on; };

async function consent(name, user) {
  $('title').textContent = `${name}에 로그인`;
  $('lead').textContent = `${user.name || user.email} 계정으로 ${name}에 들어갑니다.`;
  show('login', false); show('consent', true);
  $('ok').onclick = async () => { $('ok').disabled = true; try { const r = await api('POST', '/api/oauth/approve', req); location.replace(r.redirect); } catch (e) { $('ok').disabled = false; fail(e.message); } };
  $('no').onclick = () => { try { const to = new URL(req.redirect_uri); to.searchParams.set('error', 'access_denied'); to.searchParams.set('state', req.state); location.replace(to.href); } catch { fail('돌아갈 주소가 올바르지 않아요.'); } };
}

(async () => {
  let name;
  try { name = (await api('GET', `/api/oauth/client?${new URLSearchParams({ client_id: req.client_id, redirect_uri: req.redirect_uri })}`)).name; }
  catch (e) { $('title').textContent = '로그인할 수 없어요'; fail(e.message); return; }
  const me = await api('GET', '/api/me').catch(() => ({}));
  if (me.user) return consent(name, me.user);
  $('title').textContent = `${name}에 로그인`; $('lead').textContent = '포네 계정으로 로그인해 주세요.'; show('login', true);
  $('login').onsubmit = async ev => {
    ev.preventDefault(); fail('');
    try { const r = await api('POST', '/api/login', { email: $('email').value, password: $('pw').value, code: $('code').value }); await consent(name, r.user); }
    catch (e) { if (e.code === 'totp') show('totp', true); fail(e.message); }
  };
})();
