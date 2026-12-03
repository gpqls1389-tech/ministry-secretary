// 설교 작업대(MB12.18, MB12.40 확장): 설교 데이터의 정리·점검·시간 계산·문서 만들기. 화면은 sermon-view.js.
// 성경 본문은 앱이 만들어 넣지 않는다(설교자가 이용 권한이 있는 본문을 직접 확인해 입력).
import { parseRefs, rangeText, overlaps, parseRef, genreOf, recommendStructure, bookName } from './scripture.js';
import { OBSERVE_FIELDS, INTERPRET_FIELDS, RESEARCH_FIELDS, THEOLOGY_QUESTIONS, MESSAGE_FIELDS, AFTER_FIELDS, COMPARE_FIELDS, CARD_FIELDS, NOTE_KINDS, FORMS_GENRE, NATURES, STEPS, defaultForm } from './sermon-guides.js';

export const SERMON_MAX = 300;
export const BLOCK_MAX = 30;
export const REF_MAX = 20;
export const NOTE_MAX = 100;
export const PRACTICE_MAX = 5;
export const QUOTE_MAX = 300; // 직접 인용은 짧게
export const CPM = 300; // 분당 낭독 글자 수(공백 제외) 기본값. 연습 기록이 쌓이면 보정한다.
export const LIMITS = { passage: 3000, refTitle: 60, refSeries: 30, refPages: 30, refNote: 600, title: 80, scripture: 60, season: 20, study: 3000, core: 400, block: 40, memo: 4000, outline: 800, guide: 120, sources: 1500, field: 1500, theology: 1000, message: 600, card: 800, note: 600, compare: 1500, after: 800, purpose: 200, series: 60, topics: 200 };
export const AUDIENCES = { all: '세대통합', kid: '유치·유년', elem: '초등', teen: '중고등', youth: '청년', adult: '장년' };
export const SEASONS = ['', '대림절', '성탄절', '송구영신', '주현절', '사순절', '고난주간', '부활절', '성령강림절', '추수감사절', '어린이주일'];

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const keep = (v, n) => String(v ?? '').slice(0, n); // 입력 중인 줄바꿈·공백은 그대로
const rid = () => Math.random().toString(36).slice(2, 8);
const isId = v => /^[a-z0-9]{3,12}$/.test(String(v || ''));
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
const filled = v => !!String(v ?? '').trim();
// 정해진 칸만, 내용이 있는 것만 남긴다(저장 크기를 아낀다)
const pick = (raw, fields, n) => Object.fromEntries(fields.map(f => [f[0], keep(raw && raw[f[0]], n)]).filter(([, v]) => v.trim()));

// 직접 확인해야 하는 점검(자동으로 알 수 없는 것들)
export const MANUAL_CHECKS = [
  ['verse', '본문을 성경(개역개정 등)에서 직접 확인해 옮겼다(기억에 의존하지 않았다)'],
  ['context', '앞뒤 문맥에서 벗어나 본문을 끌어다 쓰지 않았다'],
  ['source', '예화·통계·인용마다 출처를 확인했다(없으면 쓰지 않았다)'],
  ['age', '듣는 연령에 맞는 낱말과 길이로 다듬었다'],
  ['wesley', '감리교(웨슬리안) 전통과 신앙고백에 어긋나지 않는지 살폈다'],
  ['debate', '신학적으로 논쟁이 있는 부분을 한쪽 입장으로만 단정하지 않았다'],
  ['privacy', '교인·학생의 사연은 익명으로 바꾸고 개인정보를 뺐다'],
  ['own', '다른 설교자의 원고나 책 문장을 그대로 옮기지 않았다'],
];
const MANUAL_KEYS = MANUAL_CHECKS.map(c => c[0]);

// 제목이 비어도 내용이 있으면 남긴다(MB12.40: 쓰던 원고가 사라지지 않게)
export const cleanBlocks = list => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.slice(0, BLOCK_MAX).map(x => {
    if (!x || typeof x !== 'object') return null; const title = clip(x.title, LIMITS.block); const memo = keep(x.memo, LIMITS.memo); const outline = keep(x.outline, LIMITS.outline);
    if (!title && !memo.trim() && !outline.trim()) return null;
    let id = isId(x.id) ? x.id : rid(); while (seen.has(id)) id = rid(); seen.add(id);
    return { id, title, min: int(x.min, 120), memo, guide: clip(x.guide, LIMITS.guide), ...(outline.trim() ? { outline } : {}) };
  }).filter(Boolean);
};
export const newBlock = (title = '', min = 0, guide = '') => ({ id: rid(), title, min, memo: '', guide });

export const scriptureText = s => { const { refs, errors } = parseRefs(s); return refs.length && !errors.length ? refs.map(rangeText).join('; ') : String(s || '').trim(); };
export function tempTitle(r) {
  const d = isDate(r.date) ? `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8))} ` : '';
  return clip(`${d}${String(r.scripture || '').trim() || '본문 미정'} 설교`, LIMITS.title);
}

function cleanRef(x, seen) {
  const title = clip(x && x.title, LIMITS.refTitle); if (!title) return null;
  let id = isId(x.id) ? x.id : rid(); while (seen.has(id)) id = rid(); seen.add(id);
  const o = { id, title, series: clip(x.series, LIMITS.refSeries), pages: clip(x.pages, LIMITS.refPages), note: keep(x.note, LIMITS.refNote) };
  for (const [k, n] of [['author', 60], ['publisher', 60], ['year', 10], ['docId', 64]]) if (filled(x[k])) o[k] = clip(x[k], n);
  const natures = (Array.isArray(x.natures) ? x.natures : []).filter(k => NATURES[k]).slice(0, 6); if (natures.length) o.natures = natures;
  const card = pick(x.card, CARD_FIELDS, LIMITS.card); if (Object.keys(card).length) o.card = card;
  if (x.compare === true) o.compare = true;
  return o;
}
function cleanNote(x, refIds, seen) {
  const kind = NOTE_KINDS[x && x.kind] ? x.kind : 'own'; const text = keep(x && x.text, kind === 'quote' ? QUOTE_MAX : LIMITS.note); if (!text.trim()) return null;
  let id = isId(x.id) ? x.id : rid(); while (seen.has(id)) id = rid(); seen.add(id);
  return { id, kind, ref: refIds.has(x.ref) ? x.ref : '', page: clip(x.page, LIMITS.refPages), text };
}
const cleanPractice = list => (Array.isArray(list) ? list : []).filter(p => p && isDate(p.at) && Number(p.total) > 0).slice(-PRACTICE_MAX).map(p => ({
  at: p.at, total: int(p.total, 36000), chars: int(p.chars, 200000),
  sections: (Array.isArray(p.sections) ? p.sections : []).slice(0, BLOCK_MAX).map(s => ({ title: clip(s && s.title, LIMITS.block), planned: int(s && s.planned, 120), sec: int(s && s.sec, 36000) })),
}));

export function cleanSermon(raw, fail = m => { throw new Error(m); }) {
  const r = raw || {}; const given = clip(r.title, LIMITS.title); const titleAuto = !given || r.titleAuto === true;
  const st = r.study || {}; const co = r.core || {}; const ck = r.checks || {};
  const date = isDate(r.date) ? r.date : '';
  const seenRef = new Set(); const refs = (Array.isArray(r.refs) ? r.refs : []).slice(0, REF_MAX).map(x => cleanRef(x, seenRef)).filter(Boolean);
  const seenNote = new Set(); const notes = (Array.isArray(r.notes) ? r.notes : []).slice(0, NOTE_MAX).map(x => cleanNote(x, seenRef, seenNote)).filter(Boolean);
  const out = {
    title: titleAuto ? tempTitle({ date, scripture: r.scripture }) : given, scripture: clip(r.scripture, LIMITS.scripture), audience: AUDIENCES[r.audience] ? r.audience : 'all',
    minutes: int(r.minutes, 120), season: SEASONS.includes(r.season) ? r.season : '',
    study: { context: keep(st.context, LIMITS.study), words: keep(st.words, LIMITS.study), background: keep(st.background, LIMITS.study), sources: keep(st.sources, LIMITS.sources) },
    core: { idea: keep(co.idea, LIMITS.core), apply: keep(co.apply, LIMITS.core), question: keep(co.question, LIMITS.core) },
    passage: keep(r.passage, LIMITS.passage), refs,
    blocks: cleanBlocks(r.blocks), checks: Object.fromEntries(MANUAL_KEYS.filter(k => ck[k] === true).map(k => [k, true])),
    uid: /^[a-z0-9]{6,20}$/.test(String(r.uid || '')) ? r.uid : rid() + rid(), mode: r.mode === 'expert' ? 'expert' : 'beginner',
  };
  for (const k of ['literary', 'hq']) if (filled(st[k])) out.study[k] = keep(st[k], LIMITS.study);
  if (titleAuto) out.titleAuto = true;
  if (date) out.date = date;
  for (const [k, n] of [['purpose', LIMITS.purpose], ['series', LIMITS.series], ['topics', LIMITS.topics]]) if (filled(r[k])) out[k] = clip(r[k], n);
  if (STEPS.some(s => s.key === r.step)) out.step = r.step;
  if (FORMS_GENRE[r.genre]) out.genre = r.genre;
  if (STRUCTURES[r.form]) out.form = r.form;
  if (filled(r.genreNotes)) out.genreNotes = keep(r.genreNotes, LIMITS.field);
  for (const [k, f, n] of [['observe', OBSERVE_FIELDS, LIMITS.field], ['interpret', INTERPRET_FIELDS, LIMITS.field], ['theology', THEOLOGY_QUESTIONS, LIMITS.theology], ['message', MESSAGE_FIELDS, LIMITS.message], ['compare', COMPARE_FIELDS, LIMITS.compare], ['after', [...AFTER_FIELDS, ['minutes'], ['date']], LIMITS.after]]) {
    const v = pick(r[k], f, n); if (Object.keys(v).length) out[k] = v;
  }
  if (notes.length) out.notes = notes;
  const practice = cleanPractice(r.practice); if (practice.length) out.practice = practice;
  if (JSON.stringify(out).length > 120_000) fail('설교 노트 한 편의 분량이 너무 커요. 원고나 연구 기록을 나눠 주세요.');
  return out;
}

export const totalMin = blocks => blocks.reduce((a, b) => a + (b.min || 0), 0);
export const manualDone = sm => MANUAL_KEYS.filter(k => sm.checks && sm.checks[k]).length;
export function blockTimes(blocks) { let acc = 0; return blocks.map(b => { const at = acc; acc += b.min || 0; return at; }); } // 시작 후 몇 분째
export const charCount = s => String(s || '').replace(/\s/g, '').length;
export const manuscriptChars = sm => sm.blocks.reduce((a, b) => a + charCount(b.memo), 0);
// 연습 기록으로 분당 글자 수를 서서히 보정한다(기본값에 5분 어치 무게)
export function readingSpeed(sermons) {
  let chars = 0, sec = 0, n = 0;
  for (const s of sermons || []) for (const p of s.practice || []) if (p.chars >= 200 && p.total >= 60) { const v = p.chars / (p.total / 60); if (v >= 120 && v <= 600) { chars += p.chars; sec += p.total; n++; } }
  return { cpm: Math.round((CPM * 5 + chars) / (5 + sec / 60)), samples: n };
}
export const readingMin = (chars, cpm = CPM) => Math.round((chars / cpm) * 10) / 10;
// 목표 시간을 지금 비율대로 나눈다(비어 있으면 똑같이). 합은 목표와 같고 각 블록은 1분 이상.
export function allocate(blocks, minutes) {
  const n = blocks.length; if (!n || !(minutes >= n)) return blocks.map(b => b.min || 0);
  const w = blocks.map(b => b.min || 1); const sum = w.reduce((a, x) => a + x, 0); const spare = minutes - n;
  const exact = w.map(x => (x / sum) * spare); const out = exact.map(Math.floor); let left = spare - out.reduce((a, x) => a + x, 0);
  exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out.map(x => x + 1);
}

// 주석 제목을 적은 것만으로는 ‘연구함’으로 보지 않는다: 쪽수와 내가 정리한 내용이 있어야 한다.
export const refStudied = (r, sm) => (filled(r.pages) && (filled(r.note) || Object.keys(r.card || {}).length > 0)) || (sm.notes || []).some(n => n.ref === r.id && filled(n.page));

// 작성 진행 점검. ok: true(됐음) / false(비어 있음) / null(참고). 신학적 정확성이나 설교의 질을 평가하지 않는다.
export function autoChecks(sm) {
  const tot = totalMin(sm.blocks); const done = sm.blocks.filter(b => filled(b.memo)).length; const out = [];
  const add = (key, ok, label, detail = '') => out.push({ key, ok, label, detail });
  const p = parseRefs(sm.scripture); const good = p.refs.length > 0 && !p.errors.length;
  add('scripture', good, '본문(장·절)을 정확히 적었다', good ? p.refs.map(rangeText).join('; ') : sm.scripture ? `확인 필요: ${p.errors.map(e => `‘${e.text}’ ${e.why}`).join(' ')}` : '‘설교 시작’ 단계에서 입력하세요.');
  add('observe', Object.keys(sm.observe || {}).length >= 2, '본문 관찰을 기록했다', `${Object.keys(sm.observe || {}).length}개 항목`);
  add('context', filled(sm.study.context) || filled(sm.observe && sm.observe.around), '앞뒤 문맥을 확인해 적었다');
  add('passage', filled(sm.passage), '본문 글귀를 직접 옮겨 두었다', filled(sm.passage) ? '' : '관찰 단계에서 이용 권한이 있는 성경 본문을 옮기면 낱말 확인에 쓰여요.');
  const studied = (sm.refs || []).filter(r => refStudied(r, sm)).length;
  add('refs', studied > 0, '주석을 실제로 살펴 기록했다(쪽수와 내용)', (sm.refs || []).length ? `등록 ${sm.refs.length}권 중 쪽수·내용 기록 ${studied}권` : '‘본문 연구’ 단계에서 주석을 담으세요.');
  const quotes = (sm.notes || []).filter(n => n.kind !== 'own'); const noPage = quotes.filter(n => !filled(n.page) || !n.ref).length;
  add('pages', quotes.length ? noPage === 0 : null, '인용·요약마다 자료와 쪽수가 있다', quotes.length ? (noPage ? `${noPage}건에 자료나 쪽수가 없어요.` : `${quotes.length}건`) : '인용·요약 기록이 없어요.');
  add('idea', filled(sm.core.idea), '전하려는 한 문장(중심 메시지)이 있다', filled(sm.core.idea) ? '' : '‘중심 메시지’ 단계에서 적어 보세요.');
  add('basis', filled(sm.core.idea) ? filled(sm.message && sm.message.basis) : null, '중심 메시지의 근거 본문(절)을 적었다');
  add('theology', Object.keys(sm.theology || {}).length > 0 || filled(sm.interpret && sm.interpret.judge), '신학적 해석과 판단을 적었다');
  add('apply', filled(sm.core.apply), '적용이 한 가지로 정리돼 있다', filled(sm.core.apply) ? '' : '‘중심 메시지’ 단계의 ‘적용 한 가지’');
  const min = sm.form === 'one' || sm.form === 'blank' ? 2 : 3;
  add('blocks', sm.blocks.length >= min, `구조 블록이 ${min}개 이상이다`, `현재 ${sm.blocks.length}개`);
  if (sm.form === 'three') { const k = sm.blocks.filter(b => /대지/.test(b.title)).length; add('form', k >= 3, '세 대지가 갖춰졌다', `‘대지’ 블록 ${k}개`); }
  if (sm.form === 'story' || sm.form === 'inductive') add('form', sm.blocks.some(b => /긴장|전환|질문|갈등/.test(`${b.title} ${b.outline || ''}`)), '긴장·질문에서 전환으로 이어지는 부분이 있다');
  if (sm.form === 'kids') add('form', sm.blocks.some(b => /질문|활동|따라|참여/.test(`${b.title} ${b.memo}`)) && (sm.minutes || tot) <= 15, '아이들이 참여하는 부분이 있고 15분 이내다');
  const unnamed = sm.blocks.filter(b => !b.title).length; if (unnamed) add('names', false, '모든 블록에 이름이 있다', `이름 없는 블록 ${unnamed}개`);
  add('draft', sm.blocks.length > 0 && done === sm.blocks.length, '모든 블록에 원고가 있다', sm.blocks.length ? `${done}/${sm.blocks.length}개 작성` : '');
  if (sm.minutes) add('time', tot >= sm.minutes * 0.8 && tot <= sm.minutes * 1.2, `시간이 목표(${sm.minutes}분) 안에 든다`, `블록 합계 ${tot}분${manuscriptChars(sm) ? ` · 원고 낭독 예상 약 ${readingMin(manuscriptChars(sm))}분` : ''}`);
  else add('time', null, '목표 시간을 정하지 않았다', '‘설교 시작’ 단계에서 목표 시간(분)을 정하면 점검해 드려요.');
  const mentions = sm.blocks.some(b => /예화|통계|인용|사례/.test(`${b.title} ${b.memo}`)); const src = filled(sm.study.sources) || (sm.refs || []).length > 0;
  add('sources', mentions ? src : null, '예화·인용이 있으면 출처 칸이 채워져 있다', mentions ? (src ? '' : '연구 단계의 ‘참고 자료·출처’에 적어 두세요.') : '예화·인용 표시가 없어요.');
  const personal = sm.blocks.some(b => /01\d[- ]?\d{3,4}[- ]?\d{4}|[\w.+-]+@[\w-]+\.\w+/.test(b.memo));
  add('personal', personal ? false : null, '원고에 연락처 같은 개인정보가 없다', personal ? '전화번호나 이메일로 보이는 글이 있어요.' : '전화번호·이메일 모양만 확인해요. 사연의 익명 처리는 직접 확인하세요.');
  const long = sm.blocks.flatMap(b => String(b.memo).split(/[.!?。\n]/)).filter(s => charCount(s) > (['kid', 'elem'].includes(sm.audience) ? 45 : 90)).length;
  add('language', null, '청중에 맞는 문장 길이', long ? `긴 문장이 ${long}곳 있어요(참고).` : '눈에 띄게 긴 문장은 없어요(참고).');
  return out;
}
export function progress(sm) {
  const has = {
    start: filled(sm.scripture), observe: Object.keys(sm.observe || {}).length > 0, research: (sm.refs || []).length > 0 || ['context', 'words', 'background', 'literary'].some(k => filled(sm.study[k])),
    theology: Object.keys(sm.theology || {}).length > 0 || filled(sm.interpret && sm.interpret.judge), message: filled(sm.core.idea), structure: sm.blocks.length > 0,
    write: sm.blocks.length > 0 && sm.blocks.every(b => filled(b.memo)), check: (sm.practice || []).length > 0 || manualDone(sm) >= 4, deliver: filled(sm.after && sm.after.date), after: Object.keys(sm.after || {}).some(k => !['date', 'minutes'].includes(k)),
  };
  return { has, done: Object.values(has).filter(Boolean).length, total: STEPS.length };
}

export const genreFor = sm => { if (sm.genre) return sm.genre; const r = parseRefs(sm.scripture).refs[0] || parseRef(sm.scripture); return r ? defaultForm(r.book, genreOf(r.book)) : ''; };
export function recommendForms(sm) {
  const r = parseRefs(sm.scripture).refs[0]; const out = []; const add = (key, reason) => { if (!out.some(x => x.key === key)) out.push({ key, reason }); };
  const first = recommendStructure({ book: r ? r.book : 0, audience: sm.audience, season: sm.season, minutes: sm.minutes }); add(first.key, first.reason);
  const g = genreFor(sm);
  if (['kid', 'elem'].includes(sm.audience)) add('kids', '어린 청중은 참여형이 잘 맞아요.');
  if (g === 'epistle' || g === 'law') add('expo', '논증과 단락의 흐름을 따라가기 좋아요.');
  if (['history', 'gospel', 'parable'].includes(g)) add('story', '이야기의 긴장과 해결이 있어요.');
  if (['psalm', 'wisdom'].includes(g)) add('inductive', '경험과 질문에서 들어가기 좋아요.');
  if (['teen', 'youth'].includes(sm.audience)) add('inductive', '질문에서 출발하면 함께 생각하기 쉬워요.');
  if (sm.minutes && sm.minutes <= 12) add('one', '짧은 시간에는 한 문장에 집중해요.');
  add('expo', '본문의 흐름을 그대로 따라가요.'); add('one', '메시지를 하나로 모을 때.');
  return out.slice(0, 3);
}

// 예배에서 가져올 기본값 / 서로 다른지
export const fromService = sv => ({ date: sv.date, scripture: sv.scripture || '', title: sv.sermon_title || '', titleAuto: !sv.sermon_title });
export function serviceMismatch(sm, sv) {
  if (!sv) return null; const m = {};
  const norm = s => { const p = parseRefs(s); return p.refs.length && !p.errors.length ? p.refs.map(rangeText).join(';') : String(s || '').replace(/\s/g, ''); };
  if (sv.scripture && sm.scripture && norm(sv.scripture) !== norm(sm.scripture)) m.scripture = [sm.scripture, sv.scripture];
  if (sv.sermon_title && !sm.titleAuto && sv.sermon_title !== sm.title) m.title = [sm.title, sv.sermon_title];
  if (sm.date && sv.date !== sm.date) m.date = [sm.date, sv.date];
  return Object.keys(m).length ? m : null;
}

// ----- 아카이브 검색 -----
export const sermonDate = sm => sm.date || sm.updated || '';
export function searchSermons(list, { q = '', audience = '', dept = '', season = '', series = '', book = 0, from = '', to = '' } = {}) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean); const asRef = parseRefs(q); const range = asRef.refs.length && !asRef.errors.length ? asRef.refs : null;
  return (list || []).filter(s => {
    if (audience && s.audience !== audience) return false; if (dept && String(s.dept_id) !== String(dept)) return false; if (season && s.season !== season) return false; if (series && s.series !== series) return false;
    if (book && !parseRefs(s.scripture).refs.some(r => r.book === Number(book))) return false;
    if (from && sermonDate(s) < from) return false; if (to && sermonDate(s) > to) return false;
    if (!words.length) return true;
    if (range && parseRefs(s.scripture).refs.some(a => range.some(b => overlaps(a, b)))) return true;
    const hay = [s.title, s.scripture, s.purpose, s.series, s.topics, s.season, AUDIENCES[s.audience], sermonDate(s), s.core.idea, ...Object.values(s.theology || {}), ...Object.values(s.message || {}), ...(s.refs || []).map(r => `${r.title} ${r.series} ${r.author || ''}`)].join(' ').toLowerCase();
    return words.every(w => hay.includes(w));
  }).sort((a, b) => sermonDate(b).localeCompare(sermonDate(a)) || b.id - a.id);
}
export function relatedSermons(list, sm) {
  const mine = parseRefs(sm.scripture).refs; if (!mine.length) return [];
  return (list || []).filter(s => s.id !== sm.id && parseRefs(s.scripture).refs.some(a => mine.some(b => overlaps(a, b)))).sort((a, b) => sermonDate(b).localeCompare(sermonDate(a))).slice(0, 5);
}
export const afterLine = sm => AFTER_FIELDS.map(([k, l]) => (filled(sm.after && sm.after[k]) ? `${l}: ${sm.after[k].trim().replace(/\n/g, ' ')}` : '')).filter(Boolean).join(' / ');

// ----- 글·문서 -----
export const refLine = r => `${r.author ? r.author + ', ' : ''}${r.title}${r.series ? ` (${r.series})` : ''}${r.publisher || r.year ? `, ${[r.publisher, r.year].filter(Boolean).join(' ')}` : ''}${r.pages ? ` ${r.pages}쪽` : ''}`;
// 인쇄·복사용 원고. 본문 글귀는 넣지 않고 장·절만 적는다.
export function sermonText(sm, audienceLabel = AUDIENCES[sm.audience]) {
  const at = blockTimes(sm.blocks); const L = [];
  L.push(sm.title, `본문: ${sm.scripture || '(미정)'} · 대상: ${audienceLabel}${sm.season ? ' · ' + sm.season : ''}${sm.minutes ? ` · 목표 ${sm.minutes}분` : ''}`);
  if (filled(sm.core.idea)) L.push('', `[전하려는 한 문장] ${sm.core.idea.trim()}`);
  if (filled(sm.core.apply)) L.push(`[적용 한 가지] ${sm.core.apply.trim()}`);
  if (filled(sm.core.question)) L.push(`[청중의 질문] ${sm.core.question.trim()}`);
  sm.blocks.forEach((b, i) => { L.push('', `${i + 1}. ${b.title || '(이름 없는 부분)'}${b.min ? ` (${b.min}분 · ${at[i]}분째)` : ''}`); if (filled(b.memo)) L.push(b.memo.trim()); else if (filled(b.outline)) L.push(b.outline.trim()); });
  if (filled(sm.study.sources) || (sm.refs || []).length) { L.push('', '[참고 자료·출처]'); if (filled(sm.study.sources)) L.push(sm.study.sources.trim()); for (const r of sm.refs || []) L.push(`- ${refLine(r)}${r.note ? ` — ${r.note.replace(/\n/g, ' ')}` : ''}`); }
  return L.join('\n');
}

export const DOC_KINDS = { manuscript: '설교 원고', outline: '설교 개요', pulpit: '강단용 원고', teacher: '교사용 설교 요약', research: '연구 노트', compare: '주석 비교 보고서', biblio: '참고 문헌 목록' };
// 인쇄 화면과 한글(HWPX) 내보내기가 함께 쓰는 블록 목록
export function docBlocks(kind, sm) {
  const B = []; const title = t => B.push({ t: 'title', text: t }); const h = t => B.push({ t: 'h', text: t }); const p = (t, o = {}) => { if (filled(t)) B.push({ t: 'p', text: String(t).trim(), ...o }); };
  const fields = (label, defs, obj) => { const rows = defs.filter(d => filled(obj && obj[d[0]])); if (!rows.length) return; h(label); for (const d of rows) p(`[${d[1]}] ${obj[d[0]].trim()}`); };
  const refs = sm.refs || []; const refName = id => { const r = refs.find(x => x.id === id); return r ? r.title : '자료 미지정'; };
  title(kind === 'manuscript' || kind === 'pulpit' ? sm.title : `${sm.title} — ${DOC_KINDS[kind]}`);
  p(`본문: ${sm.scripture || '(미정)'} · 대상: ${AUDIENCES[sm.audience]}${sm.date ? ' · ' + sm.date : ''}${sm.season ? ' · ' + sm.season : ''}${sm.minutes ? ` · 목표 ${sm.minutes}분` : ''}`, { align: 'center', small: true });
  const idea = () => { if (filled(sm.core.idea)) { h('중심 메시지'); p(sm.core.idea); } };
  const biblio = () => { if (!refs.length && !filled(sm.study.sources)) return; h('참고 문헌'); p(sm.study.sources); for (const r of refs) p(`- ${refLine(r)}`); };
  if (kind === 'manuscript' || kind === 'pulpit') {
    if (kind === 'manuscript') idea();
    sm.blocks.forEach((b, i) => { h(`${i + 1}. ${b.title || ''}${b.min ? ` (${b.min}분)` : ''}`); p(filled(b.memo) ? b.memo : b.outline); });
    if (kind === 'manuscript') biblio();
  } else if (kind === 'outline') {
    idea(); sm.blocks.forEach((b, i) => { h(`${i + 1}. ${b.title || ''}${b.min ? ` (${b.min}분)` : ''}`); p(filled(b.outline) ? b.outline : String(b.memo).split('\n').find(filled)); });
    if (filled(sm.core.apply)) { h('적용'); p(sm.core.apply); }
  } else if (kind === 'teacher') {
    idea(); h('말씀의 흐름'); p(sm.blocks.map((b, i) => `${i + 1}. ${b.title || ''}`).join('\n'));
    fields('청중에게 바라는 것', MESSAGE_FIELDS.filter(f => f[0] === 'know' || f[0] === 'respond'), sm.message);
    if (filled(sm.core.apply)) { h('이번 주 적용'); p(sm.core.apply); }
    if (filled(sm.core.question)) { h('함께 나눌 질문'); p(sm.core.question); }
  } else if (kind === 'research') {
    fields('본문 관찰', OBSERVE_FIELDS, sm.observe); fields('본문 연구', RESEARCH_FIELDS, sm.study); fields('해석', INTERPRET_FIELDS, sm.interpret); fields('신학적 해석', THEOLOGY_QUESTIONS, sm.theology); fields('중심 메시지 발견', MESSAGE_FIELDS, sm.message);
    for (const r of refs) if (filled(r.note) || r.card) { h(`주석: ${r.title}`); p(r.note); for (const [k, l] of CARD_FIELDS) if (r.card && r.card[k]) p(`[${l}] ${r.card[k]}`); }
    if ((sm.notes || []).length) { h('연구 기록'); for (const n of sm.notes) p(`(${NOTE_KINDS[n.kind]}${n.kind === 'own' ? '' : ` · ${refName(n.ref)}${n.page ? ` ${n.page}쪽` : ''}`}) ${n.kind === 'quote' ? `“${n.text.trim()}”` : n.text.trim()}`); }
    biblio();
  } else if (kind === 'compare') {
    const sel = refs.filter(r => r.compare); const list = sel.length ? sel : refs.filter(r => r.card);
    if (list.length) {
      for (const [k, l] of CARD_FIELDS) if (list.some(r => r.card && r.card[k])) B.push({ t: 'h', text: l }, { t: 'table', head: ['주석', l], rows: list.map(r => [r.title, (r.card && r.card[k]) || '-']), widths: [1, 3] });
    } else p('비교할 주석 기록이 아직 없어요.');
    fields('비교와 나의 판단', COMPARE_FIELDS, sm.compare);
    p('주석가의 주장은 사용자가 자료를 읽고 정리해 적은 것입니다.', { small: true });
    biblio();
  } else if (kind === 'biblio') { biblio(); if (!refs.length && !filled(sm.study.sources)) p('기록한 참고 문헌이 없어요.'); }
  return B;
}
export const bookLabel = bookName;

// ----- 시작 틀(질문 카드 guide 는 칸의 안내 글로만 쓴다) -----
const B = (title, min, guide) => ({ title, min, guide });
export const STRUCTURES = {
  one: { name: '한 문장 중심 설교', blocks: [B('한 문장 열기', 3, '기억했으면 하는 한 문장을 어떻게 처음 들려줄까?'), B('본문에서 확인', 7, '이 문장은 본문의 어디에서 나오나?'), B('삶의 장면', 6, '이 문장이 필요한 장면은?'), B('다시 한 문장', 3, '어떻게 되새기며 맺을까?')] },
  three: { name: '세 대지 설교', blocks: [B('도입', 3, '듣는 이의 삶에서 본문으로 들어가는 질문이나 장면은?'), B('본문 읽기와 배경', 4, '본문의 앞뒤 문맥과 기록된 상황은?'), B('첫째 대지', 6, '본문이 먼저 말하는 것은? 근거 절은?'), B('둘째 대지', 6, '본문이 이어서 말하는 것은?'), B('셋째 대지', 6, '본문이 마지막으로 말하는 것은?'), B('적용', 4, '이번 주에 할 수 있는 한 가지 응답은?'), B('맺음·기도', 2, '전하려는 한 문장을 어떻게 다시 들려줄까?')] },
  expo: { name: '강해 설교', blocks: [B('도입', 3, '이 본문 앞에서 품는 질문은?'), B('첫 단락 풀이', 8, '첫 단락은 무엇을 말하나? 근거 절은?'), B('가운데 단락 풀이', 8, '흐름이 어떻게 이어지나?'), B('끝 단락 풀이', 8, '어디에 이르나?'), B('오늘의 적용', 4, '본문 전체가 요청하는 응답은?'), B('맺음·기도', 2, '')] },
  story: { name: '이야기식 설교', blocks: [B('시작 이야기', 4, '어떤 장면으로 시작할까? (실제 사연은 익명으로)'), B('본문 속으로', 8, '본문 인물의 처지와 마음은?'), B('긴장과 전환', 5, '이야기가 바뀌는 지점은?'), B('복음의 응답', 6, '하나님이 하신 일은 무엇인가?'), B('삶으로', 4, '오늘 우리의 자리에서는?'), B('기도', 2, '')] },
  inductive: { name: '귀납적 설교', blocks: [B('삶의 장면', 4, '청중이 아는 경험은?'), B('질문', 3, '그 경험이 던지는 질문은?'), B('본문 탐색', 10, '본문에서 무엇이 보이나?'), B('발견', 6, '함께 이른 결론은?'), B('응답', 3, '')] },
  deductive: { name: '연역적 설교', blocks: [B('주장 밝히기', 3, '중심 문장을 먼저 말한다면?'), B('본문의 근거', 9, '어느 절이 뒷받침하나?'), B('설명과 예', 6, ''), B('적용', 5, ''), B('주장 재확인·기도', 2, '')] },
  kids: { name: '어린이 참여형 설교', blocks: [B('여는 질문', 2, '아이들이 손들고 답할 질문은?'), B('본문 이야기(참여)', 5, '함께 따라 할 말이나 동작은?'), B('기억할 한 가지', 2, '한 문장'), B('활동', 3, '어떤 활동으로 이어질까?'), B('따라 하는 기도', 1, '짧은 기도')] },
  topical: { name: '주제 설교', blocks: [B('주제와 질문', 3, ''), B('중심 본문', 8, '문맥 안에서 무엇을 말하나?'), B('보조 본문', 6, '각 본문의 문맥을 확인했나?'), B('종합', 5, ''), B('적용·기도', 4, '')] },
  short: { name: '짧은 말씀(어린이·청소년)', blocks: [B('시작 질문', 2, '아이들이 대답할 수 있는 쉬운 질문은?'), B('본문 이야기', 5, '쉬운 낱말로 다시 들려주면?'), B('한 가지 핵심', 3, '기억했으면 하는 한 문장은?'), B('활동 연결', 3, '공과·활동과 어떻게 이어질까?'), B('기도', 2, '따라 할 수 있는 짧은 기도는?')] },
  advent: { name: '절기 설교(대림·성탄)', blocks: [B('기다림의 자리', 4, '오늘 우리는 무엇을 기다리는가?'), B('본문 풀이', 8, '본문이 약속하고 선포하는 것은?'), B('임마누엘의 의미', 6, '하나님이 사람이 되어 우리와 함께하심은 무엇을 뜻하나?'), B('이웃에게', 4, '환대와 나눔으로 어떻게 응답할까?'), B('기도', 3, '')] },
  blank: { name: '사용자 정의 설교(빈 노트)', blocks: [] },
};
for (const s of Object.values(STRUCTURES)) for (const b of s.blocks) if (!b.guide) b.guide = '이 부분이 중심 문장과 어떻게 이어지나?';
export const starterBlocks = key => (STRUCTURES[key] || STRUCTURES.blank).blocks.map(b => ({ id: rid(), title: b.title, min: b.min, memo: '', guide: b.guide }));
// 구조를 바꿔도 쓴 내용은 남긴다: 같은 이름의 블록에 옮기고, 자리가 없는 내용은 뒤에 그대로 둔다.
export function applyStructure(blocks, key) {
  const next = starterBlocks(key); const rest = [];
  for (const old of blocks) {
    if (!filled(old.memo) && !filled(old.outline)) continue;
    const hit = next.find(b => b.title === old.title && !filled(b.memo) && !filled(b.outline));
    if (hit) { hit.memo = old.memo; if (old.outline) hit.outline = old.outline; if (old.min) hit.min = old.min; } else rest.push({ ...old });
  }
  const all = [...next, ...rest];
  for (let i = next.length - 1; i >= 0 && all.length > BLOCK_MAX; i--) if (!filled(all[i].memo) && !filled(all[i].outline)) all.splice(i, 1); // 넘치면 빈 틀 칸부터 뺀다
  return all;
}
