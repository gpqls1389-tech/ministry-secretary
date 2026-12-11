// 관리자 미리보기: 관리자 코드를 넣으면 가상(샘플) 반 자료로 모든 교사 화면을 둘러볼 수 있다.
// 실제 계정·교회·학생 정보에는 닿지 않는다(Pro로 요청을 보내지 않고, 이 사이트의 DB도 읽거나 쓰지 않는다). 쓰기는 모두 저장되지 않는다.
const PREVIEW_MS = 4 * 3600e3;
const enc = new TextEncoder();
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const PREVIEW_USER = { email: 'preview', name: '관리자 미리보기', preview: true };
export const previewOn = env => typeof env.PREVIEW_CODE === 'string' && env.PREVIEW_CODE.length >= 16;
export const normalizeCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const codeOk = (env, given) => { // 길이와 상관없이 같은 시간에 비교
  const a = enc.encode(normalizeCode(given)), b = enc.encode(normalizeCode(env.PREVIEW_CODE)); let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] || 0) ^ (b[i] || 0); return previewOn(env) && d === 0;
};
async function mac(env, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(normalizeCode(env.PREVIEW_CODE)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text))));
}
// 서명한 만료 시각만 담은 쿠키 값(서버에 저장하지 않는다). 코드를 바꾸면 모두 무효가 된다.
export async function previewToken(env, now) { const exp = now + PREVIEW_MS; return `${exp}.${await mac(env, `preview:${exp}`)}`; }
export async function previewValid(env, token, now) {
  if (!previewOn(env)) return false; const [exp, sig] = String(token || '').split('.'); const e = Number(exp);
  if (!Number.isSafeInteger(e) || e <= now || !sig) return false; const want = await mac(env, `preview:${e}`);
  return want.length === sig.length && [...want].every((c, i) => c === sig[i]);
}
export const PREVIEW_SECONDS = PREVIEW_MS / 1000;

const NAMES = ['김하늘', '이서준', '박지우', '최민서', '정하윤', '강도현', '윤서아', '임지호'];
const LESSONS = [['창조의 첫날', '창세기 1:1-5'], ['노아와 방주', '창세기 6:9-22'], ['아브라함의 믿음', '창세기 12:1-9'], ['요셉의 꿈', '창세기 37:1-11'], ['모세와 불붙은 떨기나무', '출애굽기 3:1-12'], ['다윗과 골리앗', '사무엘상 17:32-50'], ['다니엘과 사자굴', '다니엘 6:16-23'], ['요나의 순종', '요나 3:1-10']];
const kst = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
export function samplePacket(now) {
  const day = 864e5; const today = kst(now); const dow = new Date(today + 'T00:00:00Z').getUTCDay(); const thisSun = Date.parse(today + 'T00:00:00Z') + ((7 - dow) % 7) * day;
  const students = NAMES.map((name, i) => ({ id: 101 + i, name, birthday: i === 2 ? kst(now + 3 * day).slice(5) : `${String(1 + (i * 3) % 12).padStart(2, '0')}-${String(5 + i * 2).padStart(2, '0')}` }));
  const services = [];
  for (let w = -5; w <= 2; w++) {
    const date = kst(thisSun + w * 7 * day); const [title, scripture] = LESSONS[(w + 5) % LESSONS.length]; const attendance = {};
    if (date <= today) students.forEach((s, i) => { attendance[s.id] = !((i * 7 + w * 3 + 40) % 5 === 0 || (i === 1 && w >= -2 && w < 0)); }); // 이서준은 최근 2주 결석
    services.push({ id: 900 + w + 5, date, title: '샘플 주일예배', time: '09:30', place: '샘플 교육관', lesson: { title, scripture, memory: `${scripture.split(' ')[0]} 말씀을 함께 외워요`, activity: '말씀 퀴즈와 그림 그리기', supplies: '색연필, 도화지, 말씀 카드' }, attendance });
  }
  return { students, services, notices: [{ date: today, text: '샘플 공지입니다. 실제 교역자 공지는 이 자리에 나타나요.' }] };
}

const SAMPLE_PLANS = [
  { id: 9001, title: '다윗과 골리앗(샘플)', scripture: '사무엘상 17:32-50', age: '초등', minutes: 30, goal: '두려움 앞에서도 하나님을 의지하는 마음을 배운다.', intro: '"가장 무서웠던 순간"을 묻고 이야기 나누기', body: '골리앗 앞에 선 다윗의 고백을 읽고, 다윗이 의지한 것이 무엇인지 찾아본다.', closing: '오늘 말씀 한 문장을 따라 읽고 기도한다.', questions: '다윗은 왜 두렵지 않았을까?\n내게 골리앗은 무엇일까?', activity: '말씀 퀴즈, 물매 던지기 게임', supplies: '공, 말씀 카드', memo: '샘플 노트입니다.' },
  { id: 9002, title: '요나의 순종(샘플)', scripture: '요나 3:1-10', age: '유년', minutes: 25, goal: '순종하면 하나님이 일하심을 안다.', intro: '', body: '', closing: '', questions: '', activity: '', supplies: '', memo: '' },
];

// 미리보기 중에 열리는 교사·공과 노트 API. 읽기는 샘플, 쓰기는 받은 척만 하고 저장하지 않는다.
export function previewApi({ path, method, now, json }) {
  const blocked = () => json({ ok: false, error: '미리보기에서는 할 수 없어요.' }, 403); let m;
  if (path.startsWith('/api/plans')) {
    if (path === '/api/plans' && method === 'GET') return json({ ok: true, items: SAMPLE_PLANS.map(p => ({ id: p.id, title: p.title, scripture: p.scripture, age: p.age, updated: now })) });
    if (path === '/api/plans' && method === 'POST') return json({ ok: true, id: 9999, preview: true }, 201);
    if ((m = path.match(/^\/api\/plans\/(\d+)$/))) {
      const p = SAMPLE_PLANS.find(x => x.id === Number(m[1])); if (method === 'GET') return p ? json({ ok: true, id: p.id, updated: now, plan: p }) : json({ ok: false, error: '공과 노트를 찾을 수 없어요.' }, 404);
      return json({ ok: true, id: Number(m[1]), preview: true });
    }
    return json({ ok: false, error: '찾을 수 없습니다.' }, 404);
  }
  if (path === '/api/teacher/classes' && method === 'GET') return json({ ok: true, items: [{ id: 1, dept: '샘플부', className: '샘플반', role: 'lead', status: 'active', owner: '샘플 교역자' }] });
  if ((m = path.match(/^\/api\/teacher\/classes\/(\d+)$/)) && method === 'GET') return Number(m[1]) === 1 ? json({ ok: true, dept: '샘플부', className: '샘플반', revision: 1, sharedAt: now, packet: samplePacket(now) }) : json({ ok: false, error: '반을 찾을 수 없어요.' }, 404);
  if ((m = path.match(/^\/api\/teacher\/classes\/(\d+)\/records$/))) {
    if (method === 'GET') return json({ ok: true, items: [] });
    if (method === 'POST') return json({ ok: true, saved: 0, preview: true }, 201); // 받은 척만 한다(저장하지 않음)
  }
  return blocked();
}
