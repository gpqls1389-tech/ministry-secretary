// 설정의 ‘가입 관리’(관리자만): 가입 신청 승인·거절과 가입자 목록
const day = t => (t ? new Date(t).toLocaleDateString('ko-KR') : '-');
export const signupSection = () => '<h2 style="margin-top:0">가입 관리</h2><div class="card" id="signupbox"><p class="mute small">확인 중…</p></div>';

export function signupHtml(d, esc) {
  const req = d.requests.map(r => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="sp"><b>${esc(r.name)}</b> <span class="mute small">${esc(r.email)}</span><br><span class="mute small">${esc([r.org, r.church ? `교회 코드: ${r.church}` : '', day(r.created_at) + ' 신청'].filter(Boolean).join(' · '))}</span></div><button class="pri sm" data-ok="${Number(r.id)}">승인</button><button class="dng sm" data-no="${Number(r.id)}">거절</button></div>`).join('');
  const users = d.users.map(u => `<tr><td>${esc(u.name || '-')}</td><td>${esc(u.email)}</td><td>${day(u.created_at)}</td><td>${day(u.updated_at)}</td></tr>`).join('');
  return `<h3 style="margin-top:0">승인 대기 ${d.requests.length}건</h3>${req || '<p class="mute small">대기 중인 신청이 없어요.</p>'}
    <p class="mute small">이메일 본인 확인은 하지 않아요. 아는 사람인지 확인한 뒤 승인하고, 승인 사실은 직접 알려 주세요. 30일 동안 처리하지 않은 신청은 지워져요.${d.open ? '' : ' <b>지금은 새 신청을 받지 않아요(SIGNUP_CLOSED).</b>'}</p>
    <details style="margin-top:12px"><summary>가입자 ${d.total}명${d.max ? ` / 최대 ${d.max}명` : ''}</summary><div style="overflow-x:auto"><table><thead><tr><th>이름</th><th>이메일</th><th>가입일</th><th>마지막 저장</th></tr></thead><tbody>${users}</tbody></table></div></details>`;
}

export async function paintSignups(api, { esc, ask, toast, onCount }) {
  const box = document.querySelector('#signupbox'); if (!box) return;
  let d; try { d = await api.signups(); } catch (e) { box.innerHTML = `<p class="mute small">${esc(e.message)}</p>`; return; }
  if (!box.isConnected) return;
  box.innerHTML = signupHtml(d, esc); onCount(d.requests.length);
  const act = (attr, fn) => box.querySelectorAll(`[data-${attr}]`).forEach(b => { b.onclick = () => fn(d.requests.find(r => String(r.id) === b.dataset[attr]), b); });
  const run = async (b, job) => { b.disabled = true; try { toast(await job()); } catch (e) { toast(e.message, true); } paintSignups(api, { esc, ask, toast, onCount }); };
  act('ok', async (r, b) => { if (await ask(`${r.name} (${r.email}) 님의 가입을 승인할까요?`, '승인')) run(b, async () => { const x = await api.signupApprove(r.id); return x.asked && !x.church ? '승인했어요. 교회 공간에는 참여하지 못했어요(인원이 찼거나 교회가 없어졌어요).' : '승인했어요. 이제 로그인할 수 있다고 알려 주세요.'; }); });
  act('no', async (r, b) => { if (await ask(`${r.name} (${r.email}) 님의 신청을 거절하고 지울까요?`, '거절')) run(b, async () => { await api.signupReject(r.id); return '신청을 지웠어요.'; }); });
}
