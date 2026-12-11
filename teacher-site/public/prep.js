// 개인 공과 준비실: 교회 연결과 상관없이 교사가 자기 수업을 준비해 저장하는 곳. 서버는 /api/plans(로그인한 본인 것만).
// 화면 글자는 모두 esc()를 거친다. 학생 이름·연락처 같은 개인정보는 적지 않도록 안내한다.
export const AGES = ['유아', '유치', '유년', '초등', '중고등', '청년', '혼합'];
const FIELDS = [
  ['goal', '교육 목표', '이 수업이 끝나면 아이들이 무엇을 알고 느끼면 좋을까요?', 3],
  ['intro', '도입', '흥미를 끄는 질문이나 짧은 활동으로 시작해요.', 3],
  ['body', '전개', '본문을 어떻게 읽고 설명할지, 핵심 말씀과 이야기 흐름을 적어요.', 5],
  ['closing', '마무리', '오늘 말씀을 한 문장으로 정리하고 기도로 맺어요.', 3],
  ['questions', '나눔 질문', '한 줄에 질문 하나씩 적어요.', 4],
  ['activity', '활동·게임', '만들기, 게임, 퀴즈 같은 활동 아이디어.', 3],
  ['supplies', '준비물', '', 2],
  ['memo', '내 메모', '다음에 다시 쓸 때 기억할 점.', 3],
];

export function makePrep({ req, esc, say, paint, back, plain, setScreen }) {
  const P = { mode: 'list', items: [], id: 0, plan: {}, loading: false };
  const blank = () => ({ title: '', scripture: '', age: '', minutes: 0, goal: '', intro: '', body: '', closing: '', questions: '', activity: '', supplies: '', memo: '' });
  const when = t => new Date(t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });

  async function loadList() {
    P.loading = true; paint();
    try { P.items = (await req('GET', '/api/plans')).items; P.loading = false; paint(); } catch (e) { P.loading = false; say(e.message, true); }
  }

  const view = () => (P.mode === 'edit' ? editView() : listView());
  function listView() {
    const rows = P.items.map(x => `<button class="card plan" data-act="pedit" data-id="${x.id}"><b>${esc(x.title)}</b><span class="mute small">${esc([x.scripture, x.age && x.age + '부', when(x.updated)].filter(Boolean).join(' · '))}</span></button>`).join('');
    return plain(`<h1>내 공과 준비실</h1>
      <p class="mute small">교회와 연결하지 않아도 쓸 수 있어요. 학생 이름·연락처 같은 개인정보는 적지 마세요.</p>
      <button class="pri" data-act="pnew">새 공과 노트</button>
      ${P.loading ? '<p class="mute">불러오는 중…</p>' : rows || '<p class="mute">아직 저장한 공과 노트가 없어요.</p>'}
      <div class="row"><button class="link" data-act="pback">돌아가기</button></div>`);
  }
  function editView() {
    const p = P.plan; const area = ([k, label, ph, rows]) => `<label class="f">${label}<textarea name="${k}" rows="${rows}" maxlength="1200" placeholder="${esc(ph)}">${esc(p[k])}</textarea></label>`;
    return plain(`<h1>${P.id ? '공과 노트 고치기' : '새 공과 노트'}</h1>
      <form data-form="pplan" class="card">
        <label class="f">제목<input name="title" required maxlength="80" value="${esc(p.title)}" placeholder="예: 다윗과 골리앗"></label>
        <label class="f">본문<input name="scripture" maxlength="80" value="${esc(p.scripture)}" placeholder="예: 사무엘상 17:32-50"></label>
        <div class="row"><label class="f">대상<select name="age"><option value="">선택 안 함</option>${AGES.map(a => `<option value="${a}"${p.age === a ? ' selected' : ''}>${a}부</option>`).join('')}</select></label>
        <label class="f">수업 시간(분)<input name="minutes" type="number" min="5" max="180" inputmode="numeric" value="${p.minutes || ''}" placeholder="예: 30"></label></div>
        ${FIELDS.map(area).join('')}
        <button class="pri">저장</button>
      </form>
      <div class="row">${P.id ? '<button class="link" data-act="pdel">이 노트 지우기</button>' : ''}<button class="link" data-act="pcancel">목록으로</button></div>`);
  }

  const act = {
    prep: () => { P.mode = 'list'; setScreen('prep'); say(''); loadList(); },
    pback: () => back(),
    pnew: () => { P.mode = 'edit'; P.id = 0; P.plan = blank(); say(''); },
    pedit: async d => { try { const r = await req('GET', `/api/plans/${Number(d.id)}`); P.mode = 'edit'; P.id = r.id; P.plan = { ...blank(), ...r.plan }; say(''); } catch (e) { say(e.message, true); } },
    pcancel: () => { P.mode = 'list'; say(''); loadList(); },
    pdel: async () => {
      if (!window.confirm('이 공과 노트를 지울까요? 되돌릴 수 없어요.')) return;
      try { await req('DELETE', `/api/plans/${P.id}`); P.mode = 'list'; say('지웠어요.'); loadList(); } catch (e) { say(e.message, true); }
    },
  };
  const form = {
    pplan: async f => {
      const body = Object.fromEntries(f.entries()); body.minutes = Number(body.minutes) || 0;
      if (P.id) await req('PUT', `/api/plans/${P.id}`, body); else P.id = (await req('POST', '/api/plans', body)).id;
      P.plan = { ...blank(), ...body }; P.mode = 'list'; say('저장했어요.'); loadList();
    },
  };
  return { view, act, form, state: P };
}
