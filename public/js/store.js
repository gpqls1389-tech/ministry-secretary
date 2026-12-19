// 포네 데이터 로직. 브라우저(localStorage)와 Node 테스트 양쪽에서 동작하도록 저장소를 주입받는다.
import { makeSeed } from './seed.js';
import { DEFAULT_CHECKS, MAX_CHECKS, NEWCOMER_STEPS, AWAY_REASONS, AWAY_EVERY, EXAM_TYPE, guessDeptKind, DEPT_KINDS, KIND_ORDER, DEPT_MAX, LEARNER_KINDS, SELF_CONTACT } from './ministry.js';
import { LESSON_KEYS, FIELD_MAX, MAX_LESSONS, MAX_CURRICULA, CURRICULUM_PRESETS, PICK_PRESETS, blankLessons, cleanLesson, sundaysBetween, lessonLabel } from './curriculum.js';
import { GOSPEL_LINES, buildGospel } from './gospel.js';
import { churchYear, EVENT_TEMPLATES, eventTaskDue, seasonTemplates, MONTH_THEMES, repeatDates, MAX_REPEAT, SCHEDULE_TYPES, VISIT_TYPES, ASSET_CATEGORIES, ASSET_STATUS } from './templates.js';
import { HANDOVER_FIELDS, HANDOVER_META, HANDOVER_MAX } from './handover.js';
import { planBulk, planPostpone } from './lessonbulk.js';
import { cleanInfo, mainPhone, birthdayDate, parseBirth, yearFromAge } from './people.js';
import { formByKey, blankValues, cleanValues, PRIVACY_ROWS } from './admin.js';
import { cleanOrder, orderText } from './order.js';
import { cleanSermon, SERMON_MAX, afterLine, sermonDate } from './sermon.js';
import { SHELF_MAX, cleanShelf } from './scripture.js';
import { eventColor } from './theme.js';
import { cleanSheet, SHEET_MAX, toServiceItems, fromServiceItems, cleanBlocks } from './worship.js';

function cleanRetro(r, t) {
  const rec = { good: t(r.good), change: t(r.change), voice: t(r.voice), next: t(r.next) };
  if (!rec.good && !rec.change && !rec.voice && !rec.next) throw new ValidationError('한 칸 이상 적어 주세요.');
  return rec;
}
export const RETRO_FIELDS = [['good', '좋았던 점'], ['change', '아쉬운 점'], ['voice', '교사 의견'], ['next', '다음에 개선할 사항']];
export const retroLine = r => RETRO_FIELDS.filter(([k]) => r[k]).map(([k, l]) => `${l}: ${r[k]}`).join(' / ');
const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const KEY = 'ministry-secretary:v1';
export class ValidationError extends Error {}

export const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
const reqDate = (s, l = '날짜') => { if (!isDate(s)) throw new ValidationError(`${l} 형식이 올바르지 않습니다(YYYY-MM-DD).`); return s; };
const reqText = (s, l) => { if (typeof s !== 'string' || !s.trim()) throw new ValidationError(`${l}을(를) 입력하세요.`); return s.trim(); };
export function reqMoney(n, l = '금액', allowZero = false) {
  if (typeof n === 'string' && /^\d+$/.test(n.trim())) n = Number(n);
  if (!Number.isSafeInteger(n) || n < 0 || (!allowZero && n === 0)) throw new ValidationError(`${l}은(는) ${allowZero ? '0 이상' : '1 이상'}의 정수(원)여야 합니다.`);
  return n;
}
const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

const isId = n => Number.isSafeInteger(n) && n > 0;
// 외부 사이트 주소 검사: http/https만, 계정 정보(user:pass@)·javascript: 등은 거부한다.
export function safeUrl(u) {
  let x; try { x = new URL(String(u || '').trim()); } catch { throw new ValidationError('사이트 주소가 올바르지 않아요(https://로 시작하는 전체 주소).'); }
  if (!['https:', 'http:'].includes(x.protocol) || x.username || x.password || !x.hostname.includes('.') || x.href.length > 300) throw new ValidationError('사이트 주소가 올바르지 않아요(https://로 시작하는 전체 주소, 300자 이하).');
  return x.href;
}
export const TODO_TIME = /^([01]\d|2[0-3]):[0-5]\d$/; // 할 일 알림 시간(HH:MM)
export const RECEIPT_ID = /^[A-Za-z0-9_-]{1,64}$/; // 영수증 사진 번호(서버: 32자리 16진수, 이 브라우저: l로 시작)
// 출석 저장 압축(MB12.67): 서버·기기에는 [예배, 사람, 표시(1=출석·2=교사 입력), 반, 부서] 배열로 저장하고 메모리에서는 객체로 쓴다.
// 모양이 다른 기록은 객체 그대로 두고, 이미 풀린 목록에 다시 적용해도 그대로다(검사 함수가 먼저 풀어 준다).
const ATT_KEYS = ['service_id', 'person_id', 'present', 'class_at', 'dept_at', 't'];
export function packAttendance(list) {
  return list.map(a => (a && typeof a === 'object' && !Array.isArray(a) && Object.keys(a).every(k => ATT_KEYS.includes(k)) && Number.isSafeInteger(a.service_id) && Number.isSafeInteger(a.person_id) && typeof a.present === 'boolean'
    && typeof a.class_at === 'string' && Number.isSafeInteger(a.dept_at) && (a.t === undefined || a.t === 1))
    ? [a.service_id, a.person_id, (a.present ? 1 : 0) | (a.t ? 2 : 0), a.class_at, a.dept_at] : a);
}
export function unpackAttendance(j) {
  if (!j || !Array.isArray(j.attendance) || !j.attendance.some(Array.isArray)) return;
  j.attendance = j.attendance.map(r => {
    if (!Array.isArray(r) || r.length !== 5 || !Number.isSafeInteger(r[0]) || !Number.isSafeInteger(r[1]) || !Number.isInteger(r[2]) || r[2] < 0 || r[2] > 3 || typeof r[3] !== 'string' || !Number.isSafeInteger(r[4])) return r;
    const a = { service_id: r[0], person_id: r[1], present: !!(r[2] & 1), class_at: r[3], dept_at: r[4] }; if (r[2] & 2) a.t = 1; return a;
  });
}
export function validateState(j) {
  const bad = m => { throw new ValidationError(`이 앱의 백업 파일이 아니거나 내용이 손상되었습니다. (${m})`); };
  if (!j || typeof j !== 'object' || j.version !== 1) bad('버전');
  unpackAttendance(j);
  for (const k of ['depts', 'people', 'events', 'tasks', 'participants', 'services', 'attendance', 'budgets', 'transactions', 'seasons']) if (!Array.isArray(j[k])) bad(`${k} 목록 없음`);
  if (!j.plans || typeof j.plans !== 'object' || Array.isArray(j.plans)) bad('plans');
  if (j.supplies !== undefined && !Array.isArray(j.supplies)) bad('준비물');
  if (j.schedules !== undefined && !Array.isArray(j.schedules)) bad('일정');
  if (j.todos !== undefined && (!Array.isArray(j.todos) || j.todos.length > 2000)) bad('할 일');
  for (const t of (j.todos || [])) if (!isId(t.id) || typeof t.title !== 'string' || t.title.length > 200 || !isDate(t.date) || !(t.time === '' || TODO_TIME.test(String(t.time))) || typeof t.done !== 'boolean') bad('할 일');
  for (const k of ['visits', 'assets', 'links']) if (j[k] !== undefined && !Array.isArray(j[k])) bad(k === 'visits' ? '심방 기록' : k === 'links' ? '내 사이트' : '비품');
  if (j.favLinks !== undefined && (!Array.isArray(j.favLinks) || j.favLinks.length > 100 || j.favLinks.some(u => typeof u !== 'string' || !/^https?:\/\//.test(u) || u.length > 500))) bad('즐겨찾기');
  if (!Number.isSafeInteger(j.nextId) || j.nextId < 1) bad('nextId');
  const dids = new Set(); for (const d of j.depts) { if (!isId(d.id) || typeof d.name !== 'string') bad('부서'); dids.add(d.id); }
  if (!dids.size) bad('부서 없음');
  const pids = new Set(); for (const p of j.people) { if (!isId(p.id) || typeof p.name !== 'string' || (p.dept_id != null && !dids.has(p.dept_id)) || (p.info != null && (typeof p.info !== 'object' || Array.isArray(p.info)))) bad('인원'); pids.add(p.id); }
  const eids = new Set(); for (const e of j.events) { if (!isId(e.id) || typeof e.title !== 'string' || !dids.has(e.dept_id) || !isDate(e.start_date) || !isDate(e.end_date)) bad('행사'); eids.add(e.id); }
  const sids = new Set(); for (const s of j.services) { if (!isId(s.id) || typeof s.title !== 'string' || !dids.has(s.dept_id) || !isDate(s.date)) bad('예배'); sids.add(s.id); }
  for (const v of (j.visits || [])) if (!isId(v.id) || !pids.has(v.person_id) || !isDate(v.date) || typeof v.note !== 'string') bad('심방 기록');
  for (const l of (j.links || [])) if (!isId(l.id) || typeof l.name !== 'string' || typeof l.url !== 'string' || !/^https?:\/\//.test(l.url) || !(l.dept_id === 0 || dids.has(l.dept_id))) bad('내 사이트');
  for (const a of (j.assets || [])) if (!isId(a.id) || typeof a.name !== 'string' || !dids.has(a.dept_id) || (a.repairs !== undefined && !Array.isArray(a.repairs))) bad('비품');
  for (const s of (j.schedules || [])) if (!isId(s.id) || typeof s.title !== 'string' || !(s.dept_id === 0 || dids.has(s.dept_id)) || !isDate(s.date)) bad('일정');
  for (const t of j.tasks) if (!isId(t.id) || !eids.has(t.event_id) || typeof t.title !== 'string') bad('준비 업무');
  for (const p of j.participants) if (!eids.has(p.event_id) || !pids.has(p.person_id) || !['applied', 'attended', 'cancelled'].includes(p.status)) bad('참가');
  for (const a of j.attendance) if (!sids.has(a.service_id) || !pids.has(a.person_id)) bad('출석');
  for (const b of j.budgets) if (!dids.has(b.dept_id) || !Number.isSafeInteger(b.amount) || b.amount < 0) bad('예산');
  for (const t of j.transactions) if (!isId(t.id) || !dids.has(t.dept_id) || !isDate(t.date) || !['income', 'expense'].includes(t.kind) || !Number.isSafeInteger(t.amount) || t.amount <= 0 || (t.event_id != null && !eids.has(t.event_id)) || (t.receipt != null && !RECEIPT_ID.test(String(t.receipt)))) bad('거래');
  for (const s of j.seasons) if (!dids.has(s.dept_id) || typeof s.name !== 'string') bad('절기');
  for (const s of j.services) if (s.roster !== undefined && (!Array.isArray(s.roster) || s.roster.length > 20000 || s.roster.some(x => !isId(x)))) bad('예배 재적');
  for (const p of j.people) if (p.member_id !== undefined && !isId(p.member_id)) bad('교인 번호');
  if (j.notSame !== undefined && (!Array.isArray(j.notSame) || j.notSame.length > 20000 || j.notSame.some(x => typeof x !== 'string'))) bad('중복 확인');
  if (j.reports !== undefined && (!Array.isArray(j.reports) || j.reports.length > 1000 || j.reports.some(r => !r || !isId(r.id) || !isDate(r.week) || !(r.dept_id === 0 || dids.has(r.dept_id)) || ['body', 'eval', 'special', 'plan'].some(k => typeof r[k] !== 'string' || r[k].length > 20000)))) bad('주간 보고');
  if (j.growth !== undefined && (!Array.isArray(j.growth) || j.growth.length > 50000)) bad('주간 체크');
  if (j.docs !== undefined && (!Array.isArray(j.docs) || j.docs.length > 500 || j.docs.some(d => !d || !isId(d.id) || typeof d.form !== 'string' || typeof d.values !== 'object' || d.values === null))) bad('행정 문서');
  for (const s of j.services) if (s.order_items !== undefined && !Array.isArray(s.order_items)) bad('예배 순서');
  if (j.orders !== undefined && (!Array.isArray(j.orders) || j.orders.length > SHEET_MAX)) bad('예배 순서지');
  for (const o of (j.orders || [])) if (!o || !isId(o.id) || typeof o.title !== 'string' || !Array.isArray(o.blocks) || o.blocks.length > 200 || !dids.has(o.dept_id) || (o.service_id != null && !sids.has(o.service_id))) bad('예배 순서지');
  if (j.sermons !== undefined && (!Array.isArray(j.sermons) || j.sermons.length > SERMON_MAX)) bad('설교 노트');
  for (const o of (j.sermons || [])) if (!o || !isId(o.id) || typeof o.title !== 'string' || !Array.isArray(o.blocks) || o.blocks.length > 100 || !dids.has(o.dept_id) || (o.service_id != null && !sids.has(o.service_id))) bad('설교 노트');
  if (j.shelf !== undefined && (!Array.isArray(j.shelf) || j.shelf.length > SHELF_MAX || j.shelf.some(x => !x || !isId(x.id) || typeof x.title !== 'string' || typeof x.series !== 'string' || !Array.isArray(x.books)))) bad('주석 서가');
  if (j.scheduleTypes !== undefined && (!Array.isArray(j.scheduleTypes) || j.scheduleTypes.length > 30 || j.scheduleTypes.some(x => typeof x !== 'string' || !x.trim() || x.length > 20))) bad('일정 구분');
  if (j.teacherBox !== undefined && (!Array.isArray(j.teacherBox) || j.teacherBox.length > TEACHER_BOX_MAX || j.teacherBox.some(x => !x || !isId(x.id) || !isId(x.rid) || typeof x.kind !== 'string' || typeof x.data !== 'object' || x.data === null))) bad('교사 기록함');
  if (j.teacherNotice !== undefined && (typeof j.teacherNotice !== 'object' || Array.isArray(j.teacherNotice) || j.teacherNotice === null)) bad('교사 공지');
  if (j.deptCfg !== undefined && (typeof j.deptCfg !== 'object' || Array.isArray(j.deptCfg) || j.deptCfg === null)) bad('부서 설정');
  if (j.curricula !== undefined && (!Array.isArray(j.curricula) || j.curricula.length > MAX_CURRICULA)) bad('교재');
  for (const c of (j.curricula || [])) if (!isId(c.id) || typeof c.name !== 'string' || !Number.isInteger(c.years) || c.years < 1 || c.years > 3 || !Array.isArray(c.lessons) || c.lessons.length > MAX_LESSONS || !(c.dept_id === 0 || dids.has(c.dept_id)) || c.lessons.some(l => !Number.isInteger(l.year) || !Number.isInteger(l.no) || LESSON_KEYS.some(k => typeof l[k] !== 'string' || l[k].length > FIELD_MAX[k]))) bad('교재');
  for (const s of j.services) if (s.lesson != null && (typeof s.lesson !== 'object' || LESSON_KEYS.some(k => typeof s.lesson[k] !== 'string' || s.lesson[k].length > FIELD_MAX[k]) || !Array.isArray(s.lesson.pick) || s.lesson.pick.some(k => !LESSON_KEYS.includes(k)))) bad('예배 공과');
  return j;
}

// 비어 있는 새 데이터(부서만 있음). 새 계정과 ‘실제 데이터로 시작’에서 사용
export function emptyState(todayStr = kstToday()) {
  const base = makeSeed(todayStr);
  return { version: 1, demo: false, nextId: 100, depts: base.depts, people: [], events: [], tasks: [], participants: [], services: [], attendance: [], budgets: [], transactions: [], plans: {}, seasons: [], supplies: [], schedules: [], visits: [], assets: [], links: [], todos: [], curricula: [] };
}

// 부서마다 종류(kid·teen·youth)를 붙이고, 중고등부가 없으면 아동부 다음에 만든다(MB12). 새 목록도 빈 배열로 채운다.
export function normalizeState(j) {
  for (const d of j.depts) if (!Object.hasOwn(DEPT_KINDS, d.kind)) d.kind = guessDeptKind(d.name, d.id);
  if (!j.depts.some(d => d.kind === 'teen') && !j.teenAdded) {
    const id = Math.max(...j.depts.map(d => d.id)) + 1; const at = j.depts.findIndex(d => d.kind === 'kid');
    j.depts.splice(at >= 0 ? at + 1 : j.depts.length, 0, { id, name: '중고등부', kind: 'teen' });
  }
  j.teenAdded = true; // 사용자가 중고등부를 지운 뒤에 다시 생기지 않게
  for (const k of ['schedules', 'visits', 'assets', 'links', 'todos', 'curricula', 'growth', 'docs', 'orders', 'sermons', 'shelf', 'scheduleTypes', 'notSame', 'reports', 'favLinks', 'teacherBox']) j[k] = j[k] || [];
  j.deptCfg = j.deptCfg || {};
  return j;
}

export const TEACHER_BOX_MAX = 300;
export function createStore(storage, today = kstToday) {
  let S = null; let rev = 0; let attCache = null;
  // 출석 기록 색인(예배 → 사람 → 기록). 저장할 때마다(rev) 다시 만들어, 화면마다 전체 기록을 거듭 훑지 않는다.
  const attIndex = () => {
    if (!attCache || attCache.S !== S || attCache.rev !== rev || attCache.len !== S.attendance.length) { const m = new Map(); for (const a of S.attendance) { let x = m.get(a.service_id); if (!x) m.set(a.service_id, (x = new Map())); x.set(a.person_id, a); } attCache = { S, rev, len: S.attendance.length, m }; }
    return attCache.m;
  };
  const save = () => { // 저장이 막히거나 공간이 부족하면 조용히 넘어가지 않고 알린다
    if (loadError) throw new ValidationError('저장된 데이터를 읽지 못해 저장을 멈췄어요(원본은 그대로예요). 복구 화면에서 먼저 해결해 주세요.');
    rev++;
    try { storage.setItem(KEY, JSON.stringify({ ...S, attendance: packAttendance(S.attendance) })); }
    catch { throw new ValidationError('저장 공간이 부족하거나 브라우저가 저장을 막아 저장하지 못했습니다. 지금 설정에서 ‘내보내기’로 백업해 두세요.'); }
  };
  const nid = () => S.nextId++;
  const activeIds = deptId => S.people.filter(p => p.dept_id === deptId && p.status === 'active').map(p => p.id);
  const keepRoster = (s, ids) => {
    if (!s.roster && s.date < today()) s.rosterLate = true;
    const set = new Set(s.roster || []); if (!s.roster || s.date >= today()) activeIds(s.dept_id).forEach(id => set.add(id));
    ids.forEach(id => set.add(id)); s.roster = [...set];
  };
  // 공과를 배치할 때 ‘예배의 본문·설교 제목이 비어 있으면 채우기’를 골랐다면 채우고, 공과를 옮기거나 지울 때 채웠던 값만 되돌린다
  const fill = sv => { const l = sv.lesson; if (!l || !l.fill) return; l.filled = {};
    if (!sv.scripture && l.scripture && l.pick.includes('scripture')) { sv.scripture = l.scripture; l.filled.scripture = true; }
    if (!sv.sermon_title && l.title && l.pick.includes('title')) { sv.sermon_title = l.title; l.filled.title = true; } };
  const unfill = sv => { const l = sv.lesson; if (!l || !l.filled) return;
    if (l.filled.scripture && sv.scripture === l.scripture) sv.scripture = ''; if (l.filled.title && sv.sermon_title === l.title) sv.sermon_title = ''; delete l.filled; };
  let loadError = null; // { raw, message }: 저장된 값을 읽지 못했을 때 원본을 들고 있다(저장은 막힘)
  function load() {
    let raw = null;
    try { raw = storage.getItem(KEY); if (raw) { const j = JSON.parse(raw); validateState(j); S = normalizeState(j); return S; } } catch (e) {
      // 저장된 값을 읽지 못한 경우: 절대 덮어쓰지 않는다(MB12.7). 가상 데이터는 메모리에만 두고 저장은 막은 채, 복구 화면에서 사용자가 고르게 한다.
      if (raw) { loadError = { raw, message: String((e && e.message) || e) }; S = normalizeState(makeSeed(today())); return S; }
    }
    S = normalizeState(makeSeed(today())); try { save(); } catch { /* 저장 불가 환경: 메모리만 사용 */ } return S;
  }
  load();
  // 불러오기 실패 복구: 검사에 걸리는 선택 항목(목록)만 비우고 열 수 있는지 시험한다. 이 함수는 저장하지 않는다.
  const SALVAGE = { teacherBox: '교사 기록함', docs: '행정 문서', orders: '예배 순서지', sermons: '설교 노트', shelf: '주석 서가', scheduleTypes: '일정 구분', curricula: '교재', growth: '주간 체크', schedules: '일정', visits: '심방 기록', assets: '비품', links: '내 사이트', todos: '할 일', supplies: '준비물', deptCfg: '부서 설정' };
  function salvageRaw(raw) {
    let j; try { j = JSON.parse(raw); } catch { return null; }
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const dropped = new Set(); const err = o => { try { validateState(o); return ''; } catch (e) { return e.message; } };
    for (const p of (Array.isArray(j.people) ? j.people : [])) if (p && p.info != null && (typeof p.info !== 'object' || Array.isArray(p.info))) { delete p.info; dropped.add('사람 상세 정보'); }
    for (const s of (Array.isArray(j.services) ? j.services : [])) if (s && s.order_items !== undefined && !Array.isArray(s.order_items)) { delete s.order_items; dropped.add('예배 순서'); }
    let msg = err(j);
    for (let n = 0; msg && n <= Object.keys(SALVAGE).length; n++) {
      let moved = false;
      for (const k of Object.keys(SALVAGE)) {
        if (j[k] === undefined || dropped.has(SALVAGE[k])) continue;
        const copy = { ...j, [k]: k === 'deptCfg' ? {} : [] }; const m2 = err(copy);
        if (!m2 || m2 !== msg) { j = copy; dropped.add(SALVAGE[k]); msg = m2; moved = true; break; } // 비우면 그 오류가 사라지거나 바뀌는 목록만
      }
      if (!moved) break;
    }
    return msg ? null : { state: j, dropped: [...dropped] };
  }
  const get = () => S;
  let lastSeries = { made: 1, skipped: 0 };
  // 반복 규칙(s.repeat, s.until)대로 같은 내용을 여러 날짜에 만든다. 반복일 때만 같은 부서·이름·날짜가 이미 있으면 건너뛴다.
  const addSeries = (list, rec, s) => {
    const rule = s.repeat && s.repeat !== 'none' ? s.repeat : 'none';
    if (rule !== 'none') { if (!s.until) throw new ValidationError('반복할 때는 ‘반복 종료일’을 입력하세요.'); reqDate(s.until, '반복 종료일'); if (s.until < rec.date) throw new ValidationError('반복 종료일이 시작 날짜보다 앞서요.'); }
    const dates = repeatDates(rec.date, rule, s.until);
    const have = new Set(rule === 'none' ? [] : list.filter(x => x.dept_id === rec.dept_id && x.title === rec.title).map(x => x.date));
    const todo = dates.filter(d => !have.has(d)); if (!todo.length) throw new ValidationError('같은 이름의 항목이 그 날짜들에 이미 있어요.');
    const series = todo.length > 1 ? nid() : undefined; let first = null;
    for (const d of todo) { const id = nid(); list.push({ id, ...rec, date: d, ...(series ? { series } : {}) }); if (first === null) first = id; }
    lastSeries = { made: todo.length, skipped: dates.length - todo.length, capped: dates.length >= MAX_REPEAT && s.until > dates[dates.length - 1] };
    save(); return first;
  };  const dept = id => S.depts.find(d => d.id === id);
  const person = id => S.people.find(p => p.id === id);
  const ev = id => S.events.find(e => e.id === id);

  const api = {
    get, save, KEY, lastSeries: () => lastSeries,
    // ----- 불러오기 실패(저장은 막혀 있고 원본은 그대로) -----
    loadFailure: () => (loadError ? { message: loadError.message, size: loadError.raw.length, canSalvage: !!salvageRaw(loadError.raw) } : null),
    loadFailureRaw: () => (loadError ? loadError.raw : null),
    // 문제가 된 항목을 비우고 연다(비운 항목 이름 목록을 돌려줌). 이때부터 저장하면 서버 데이터가 이 상태로 바뀐다.
    openSalvaged() {
      if (!loadError) return []; const r = salvageRaw(loadError.raw); if (!r) throw new ValidationError('자동으로 열 수 없는 데이터예요. 원본을 내려받아 보관하고, 서버 저장본으로 되돌리거나 새로 시작하세요.');
      const keep = loadError; loadError = null; const before = S; S = normalizeState(r.state);
      try { save(); } catch (e) { S = before; loadError = keep; throw e; } return r.dropped;
    },
    // 비어 있는 상태로 새로 시작한다. 이 브라우저에서는 원본을 ‘:broken’에 한 부 남긴다(로그인 모드는 서버 저장본 이력이 남는다).
    recoverStartFresh() {
      if (!loadError) return; try { storage.setItem(KEY + ':broken', loadError.raw); } catch { /* 무시 */ }
      const keep = loadError; loadError = null; const before = S; S = normalizeState(emptyState(today()));
      try { save(); } catch (e) { S = before; loadError = keep; throw e; }
    },
    resetDemo() { S = normalizeState(makeSeed(today())); save(); },
    startEmpty() { S = normalizeState(emptyState(today())); save(); },
    exportJson() { return JSON.stringify(S, null, 1); },
    // 가져오기: 구조가 하나라도 어긋나면 현재 데이터를 건드리지 않고 거부한다(일부만 반영되는 상황 방지)
    importJson(text) {
      let j; try { j = JSON.parse(text); } catch { throw new ValidationError('JSON 형식이 아닙니다.'); }
      validateState(j);
      normalizeState(j); const before = S; S = j;
      try { save(); } catch (e) { S = before; throw e; }
    },
    markExported() { S.lastExport = new Date().toISOString(); save(); },
    daysSinceExport() { return S.lastExport ? Math.floor((Date.now() - Date.parse(S.lastExport)) / 864e5) : null; },
    depts: () => S.depts, dept, person, ev,

    // ----- 일정·홈 -----
    // 공과: 예배를 함께 보면 예배 항목에 공과 이름(lesson)을 붙이고, 예배를 숨기면 공과만 따로 보여 준다(type 'lesson', id는 예배 id).
    calendar(deptId, from, to, { services = true, lessons = true, birthdays = false } = {}) {
      const out = []; const les = s => (s.lesson ? lessonLabel(s.lesson) : s.lesson_hold ? '공과 쉼' : '');
      for (const s of (S.schedules || [])) if ((!deptId || s.dept_id === deptId || s.dept_id === 0) && (s.end || s.date) >= from && s.date <= to) out.push({ type: 'schedule', id: s.id, date: s.date, end: s.end || s.date, title: s.title, time: s.time, dept_id: s.dept_id, kind: s.type, place: s.place, owner: s.owner, color: s.color || '' });
      if (services) for (const s of S.services) if ((!deptId || s.dept_id === deptId) && s.date >= from && s.date <= to) out.push({ type: 'service', id: s.id, date: s.date, end: s.date, title: s.title, time: s.time, dept_id: s.dept_id, lesson: lessons ? les(s) : '', place: s.place, owner: s.leader });
      if (!services && lessons) for (const s of S.services) if ((!deptId || s.dept_id === deptId) && s.date >= from && s.date <= to && (s.lesson || s.lesson_hold)) out.push({ type: 'lesson', id: s.id, date: s.date, end: s.date, title: les(s), time: s.time, dept_id: s.dept_id, hold: !s.lesson, cname: s.lesson ? s.lesson.cname : '' });
      for (const e of S.events) if ((!deptId || e.dept_id === deptId) && e.end_date >= from && e.start_date <= to && e.status !== 'cancelled') out.push({ type: 'event', id: e.id, date: e.start_date, end: e.end_date, title: e.title, dept_id: e.dept_id, place: e.place, owner: e.owner, color: e.color || '' });
      if (birthdays) { const seen = new Set(); for (const p of S.people) { const b = p.info && p.info.birth; if (!b || (p.status !== 'active' && p.status !== 'away') || (deptId && p.dept_id !== deptId)) continue; const who = p.member_id || p.id; if (seen.has(who)) continue; seen.add(who);
        for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) { const d = birthdayDate(b, y); if (d && d >= from && d <= to && d >= b) out.push({ type: 'birthday', id: p.id, date: d, end: d, title: `${p.name} 생일`, dept_id: p.dept_id, kind: '생일', color: 'pink' }); } } }
      return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
    },
    weekRange(t = today()) { const dow = new Date(t + 'T00:00:00Z').getUTCDay(); const mon = addDays(t, -((dow + 6) % 7)); return [mon, addDays(mon, 6)]; },
    home(deptId, t = today()) {
      const [from, to] = api.weekRange(t); const year = Number(t.slice(0, 4));
      const tasks = S.tasks.filter(k => k.status !== 'done').map(k => ({ ...k, event: ev(k.event_id) })).filter(k => k.event && k.event.status !== 'cancelled' && (!deptId || k.event.dept_id === deptId))
        .map(k => ({ ...k, overdue: !!k.due && k.due < t })).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
      return { today: t, from, to, week: api.calendar(deptId, from, to), tasks, budget: S.depts.filter(d => !deptId || d.id === deptId).map(d => ({ dept: d, ...api.deptSummary(d.id, year) })) };
    },

    // 행사 한 건의 준비 진행: 남은 업무·기한 지남·담당자 미배정 수, 다음 할 일(기한이 가장 이른 미완료 업무), 시작일까지 남은 날
    eventProgress(eventId, t = today()) {
      const e = ev(eventId); if (!e) return null; const open = S.tasks.filter(k => k.event_id === eventId && k.status !== 'done').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.id - b.id);
      return { open: open.length, overdue: open.filter(k => k.due && k.due < t).length, today: open.filter(k => k.due === t).length, unassigned: open.filter(k => !k.assignee).length, next: open[0] || null,
        days: Math.round((Date.parse(e.start_date + 'T00:00:00Z') - Date.parse(t + 'T00:00:00Z')) / 864e5) };
    },
    // 홈의 ‘이번 주 목회 브리핑’: 지금 챙길 일을 이유(날짜·상태)와 함께 우선순위 순으로 돌려준다. 완료·취소된 행사와 완료된 업무는 제외하고 부서 선택을 적용한다.
    briefing(deptId, t = today()) {
      const cards = []; const plus = n => new Date(Date.parse(t + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); const wk = plus(7);
      for (const e of S.events) {
        if (e.status !== 'planned' || (deptId && e.dept_id !== deptId)) continue; const p = api.eventProgress(e.id, t); if (!p.open) continue;
        if (p.overdue) cards.push({ pri: 1, kind: 'event', id: e.id, title: e.title, reason: `기한 지난 업무 ${p.overdue}건`, detail: p.next ? `${p.next.title} · 기한 ${p.next.due}` : '', go: `event/${e.id}` });
        else if (p.today) cards.push({ pri: 2, kind: 'event', id: e.id, title: e.title, reason: `오늘 마감 업무 ${p.today}건`, detail: p.next ? p.next.title : '', go: `event/${e.id}` });
        else if (p.days >= 0 && p.days <= 14) cards.push({ pri: 3, kind: 'event', id: e.id, title: e.title, reason: `D-${p.days} · 남은 업무 ${p.open}건`, detail: p.next ? `다음: ${p.next.title}${p.next.due ? ' · ' + p.next.due : ''}` : '', go: `event/${e.id}` });
      }
      for (const s of S.services) if (!s.cancelled && s.date >= t && s.date <= wk && (!deptId || s.dept_id === deptId) && !String(s.order_text || '').trim()) cards.push({ pri: 3, kind: 'service', id: s.id, title: s.title, reason: `${s.date} 예배 순서 미입력`, detail: '', go: `service/${s.id}` });
      const care = (S.visits || []).filter(v => v.follow_up && v.follow_up >= t && v.follow_up <= wk && (!deptId || (person(v.person_id) || {}).dept_id === deptId)).length;
      if (care) cards.push({ pri: 4, kind: 'care', id: 0, title: '돌봄 연락 예정', reason: `이번 주 ${care}건`, detail: '', go: 'people' });
      // 시험 기간과 겹치는 행사(중고등부 등)
      for (const e of S.events) { if (e.status !== 'planned' || (deptId && e.dept_id !== deptId) || e.end_date < t) continue; const x = api.examOverlap(e.dept_id, e.start_date, e.end_date)[0]; if (x) cards.push({ pri: 3, kind: 'event', id: e.id, title: e.title, reason: `시험 기간 ‘${x.title}’(${x.date}~${x.end || x.date})과 겹쳐요`, detail: '시험 기간에는 참석이 어려울 수 있어요', go: `event/${e.id}` }); }
      // 장기 부재 연락, 새가족 다음 단계
      const away = api.awayList(deptId, t).filter(a => a.due); if (away.length) cards.push({ pri: 4, kind: 'care', id: 0, title: '장기 부재 연락', reason: `연락할 때가 된 사람 ${away.length}명`, detail: away.slice(0, 3).map(a => a.person.name).join(', '), go: 'ministry' });
      const nc = api.newcomers(deptId, t).filter(n => n.next && n.days >= 7); if (nc.length) cards.push({ pri: 4, kind: 'care', id: 0, title: '새가족 정착', reason: `다음 단계가 남은 새가족 ${nc.length}명`, detail: nc.slice(0, 3).map(n => `${n.person.name}(${n.next[1]})`).join(', '), go: 'ministry' });
      return cards.sort((a, b) => a.pri - b.pri || a.title.localeCompare(b.title, 'ko'));
    },

    // 행사 시작일을 바꿀 때 마감일이 있는 미완료 업무를 days일 만큼 옮긴다(완료된 업무는 그대로).
    shiftEventTasks(eventId, days) {
      if (!ev(eventId) || !Number.isInteger(days)) throw new ValidationError('행사를 찾을 수 없습니다.');
      let n = 0; for (const k of S.tasks) if (k.event_id === eventId && k.status !== 'done' && k.due) { k.due = addDays(k.due, days); n++; } save(); return n;
    },
    // 행사 마무리: 결산 확인 표시, 회고(잘된 점 / 바꿀 점 / 다음 담당자가 언제 무엇부터)
    setSettled(eventId, on) { const e = ev(eventId); if (!e) throw new ValidationError('행사를 찾을 수 없습니다.'); e.settled = !!on; save(); },
    saveRetro(eventId, r) {
      const e = ev(eventId); if (!e) throw new ValidationError('행사를 찾을 수 없습니다.'); const t = x => String((r && x) || '').trim().slice(0, 600);
      e.retro = cleanRetro(r, t); save();
    },
    saveServiceRetro(serviceId, r) {
      const s = api.service(serviceId); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.'); s.retro = cleanRetro(r, x => String((r && x) || '').trim().slice(0, 600)); save();
    },
    // 다음 준비에 참고할 이전 평가: 같은 부서의 앞선 예배(같은 구분)·행사(같은 유형) 중 평가를 남긴 가장 최근 것
    previousRetro(kind, id) {
      const list = kind === 'service' ? S.services : S.events; const x = list.find(v => v.id === id); if (!x) return null; const day = v => v.date || v.start_date;
      const same = v => (kind === 'service' ? v.kind === x.kind : v.type === x.type);
      return list.filter(v => v.id !== id && v.dept_id === x.dept_id && v.retro && same(v) && day(v) < day(x)).sort((a, b) => day(b).localeCompare(day(a)))[0] || null;
    },

    // ----- 행사 -----
    saveEvent(e) {
      const rec = { dept_id: Number(e.dept_id), title: reqText(e.title, '행사명'), type: e.type || '행사', start_date: reqDate(e.start_date, '시작일'), end_date: reqDate(e.end_date || e.start_date, '종료일'), place: e.place || '', owner: e.owner || '', target_count: Number(e.target_count || 0), expected_budget: reqMoney(Number(e.expected_budget || 0), '예상 예산', true), note: e.note || '', status: e.status || 'planned', color: eventColor(e.color) };
      if (!dept(rec.dept_id)) throw new ValidationError('부서를 선택하세요.');
      if (rec.end_date < rec.start_date) throw new ValidationError('종료일이 시작일보다 앞섭니다.');
      if (e.id) { Object.assign(ev(e.id), rec); save(); return e.id; }
      const id = nid(); S.events.push({ id, ...rec }); save(); return id;
    },
    deleteEvent(id) {
      if (S.transactions.some(t => t.event_id === id) || S.participants.some(p => p.event_id === id)) throw new ValidationError('참가자나 거래가 연결된 행사는 삭제할 수 없습니다. 상태를 ‘취소’로 바꾸세요.');
      S.events = S.events.filter(e => e.id !== id); S.tasks = S.tasks.filter(t => t.event_id !== id); S.supplies = (S.supplies || []).filter(x => x.event_id !== id); save();
    },
    addTask(eventId, title, due, assignee = '') { if (due) reqDate(due, '마감일'); const id = nid(); S.tasks.push({ id, event_id: eventId, title: reqText(title, '업무'), due: due || null, assignee, status: 'todo', created_at: today() }); save(); return id; },
    setTaskStatus(id, status) { const k = S.tasks.find(t => t.id === id); k.status = status; if (status === 'done') k.done_at = today(); else delete k.done_at; save(); }, // done_at: 주간 보고의 ‘완료한 업무’
    supplies: eventId => (S.supplies || []).filter(x => x.event_id === eventId),
    addSupply(eventId, name) { S.supplies = S.supplies || []; const id = nid(); S.supplies.push({ id, event_id: eventId, name: reqText(name, '준비물'), done: false }); save(); return id; },
    toggleSupply(id, done) { const x = (S.supplies || []).find(v => v.id === id); if (x) { x.done = !!done; save(); } },
    deleteSupply(id) { S.supplies = (S.supplies || []).filter(x => x.id !== id); save(); },
    deleteTask(id) { S.tasks = S.tasks.filter(t => t.id !== id); save(); },
    // 참가: 같은 행사에 한 사람은 한 행(중복 없음)
    setParticipant(eventId, personId, status) {
      if (!['applied', 'attended', 'cancelled'].includes(status)) throw new ValidationError('참가 상태 오류');
      const p = S.participants.find(x => x.event_id === eventId && x.person_id === personId);
      if (p) p.status = status; else S.participants.push({ event_id: eventId, person_id: personId, status, first_time: false }); save();
    },
    addNewcomer(eventId, name, kind = 'child', className = '') {
      const e = ev(eventId); const pid = api.addPerson({ name, kind, dept_id: e.dept_id, class_name: className });
      S.participants.push({ event_id: eventId, person_id: pid, status: 'attended', first_time: true }); save(); return pid;
    },
    removeParticipant(eventId, personId) { S.participants = S.participants.filter(x => !(x.event_id === eventId && x.person_id === personId)); save(); },
    participants: eventId => S.participants.filter(p => p.event_id === eventId).map(p => ({ ...p, person: person(p.person_id) })),
    eventSummary(id) {
      const e = ev(id); const ps = S.participants.filter(p => p.event_id === id); const tx = S.transactions.filter(t => t.event_id === id && !t.voided);
      const income = tx.filter(t => t.kind === 'income').reduce((a, t) => a + t.amount, 0), expense = tx.filter(t => t.kind === 'expense').reduce((a, t) => a + t.amount, 0);
      const cnt = s => ps.filter(p => p.status === s).length;
      return { registered: cnt('applied') + cnt('attended'), attended: cnt('attended'), cancelled: cnt('cancelled'), first_time: ps.filter(p => p.first_time && p.status !== 'cancelled').length, income, expense, budget_remaining: e.expected_budget - expense, net: income - expense };
    },

    // ----- Phone-Teacher: 교사가 보낸 기록. 출석은 바로 반영하고, 나머지와 맞지 않는 것은 기록함에 모은다 -----
    teacherBox: () => (S.teacherBox || []).slice().sort((a, b) => b.at - a.at || b.id - a.id),
    teacherNotice: deptId => (S.teacherNotice || {})[deptId] || null,
    setTeacherNotice(deptId, text) {
      if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.'); const t = String(text || '').trim().slice(0, 400); S.teacherNotice = S.teacherNotice || {};
      if (t) S.teacherNotice[deptId] = { date: today(), text: t }; else delete S.teacherNotice[deptId]; save();
    },
    applyTeacherRecords(items) {
      const done = { attendance: 0, boxed: 0, held: 0 }; let changed = false; S.teacherBox = S.teacherBox || [];
      for (const r of items) {
        const old = S.teacherBox.find(x => x.rid === r.id); if (old && old.rev === r.rev) continue; // 이미 받은 기록
        const d = r.data || {}; let status = 'new';
        if (r.kind === 'attendance') {
          const s = api.service(d.service_id); const p = person(d.person_id);
          if (!s || !p || s.date !== d.date || p.name !== d.name) status = 'mismatch';
          else {
            const find = () => S.attendance.find(x => x.service_id === s.id && x.person_id === p.id); const a = find();
            if (a && a.present !== d.present && !a.t) status = 'conflict'; // 교역자가 직접 적은 값은 덮어쓰지 않는다
            else {
              if (!a) { api.setAttendance(s.id, p.id, d.present); find().t = 1; done.attendance++; changed = true; }
              else if (a.present !== d.present) { a.present = d.present; a.t = 1; done.attendance++; changed = true; }
              if (old) { S.teacherBox.splice(S.teacherBox.indexOf(old), 1); changed = true; }
              continue;
            }
          }
          done.held++;
        } else done.boxed++;
        const row = { id: old ? old.id : nid(), rid: r.id, rev: r.rev, kind: r.kind, teacher: r.teacher, dept: r.dept, className: r.className, data: { ...d }, at: r.at, status };
        if (old) S.teacherBox[S.teacherBox.indexOf(old)] = row; else S.teacherBox.push(row);
        changed = true;
      }
      while (S.teacherBox.length > TEACHER_BOX_MAX) { const i = S.teacherBox.findIndex(x => x.status === 'done'); S.teacherBox.splice(i < 0 ? 0 : i, 1); }
      if (changed) save(); return done;
    },
    // action: done(확인) · remove(지우기) · use(충돌: 교사 값 쓰기) · add(새 친구를 명단에 등록)
    resolveTeacherRecord(id, action) {
      const x = (S.teacherBox || []).find(v => v.id === id); if (!x) throw new ValidationError('기록을 찾을 수 없어요.');
      if (action === 'use') {
        if (x.status !== 'conflict') throw new ValidationError('고를 수 있는 기록이 아니에요.');
        api.setAttendance(x.data.service_id, x.data.person_id, x.data.present); S.attendance.find(a => a.service_id === x.data.service_id && a.person_id === x.data.person_id).t = 1;
      }
      if (action === 'add') {
        if (x.kind !== 'newfriend' || x.status === 'done') throw new ValidationError('등록할 수 있는 기록이 아니에요.');
        const d = S.depts.find(v => v.name === x.dept); if (!d) throw new ValidationError(`‘${x.dept}’ 부서를 찾을 수 없어요.`);
        if (S.people.some(p => p.dept_id === d.id && p.status === 'active' && p.name === x.data.name)) throw new ValidationError('이 부서에 같은 이름이 이미 있어요. 명단을 확인한 뒤 ‘확인’을 눌러 주세요.');
        const k = api.deptKind(d.id); api.addPerson({ name: x.data.name, kind: ['teen', 'youth', 'adult'].includes(k) ? k : 'child', dept_id: d.id, class_name: x.className, info: x.data.memo ? { memo: x.data.memo } : undefined });
      }
      if (action === 'remove' || action === 'use') S.teacherBox.splice(S.teacherBox.indexOf(x), 1); else x.status = 'done';
      save();
    },

    // ----- 인원 -----
    addPerson(p) {
      const info = p.info ? cleanInfo(p.info, m => { throw new ValidationError(m); }) : {}; // 틀린 값이면 아무것도 저장하지 않는다
      const name = reqText(p.name, '이름'); const id = nid();
      S.people.push({ id, ...(Object.keys(info).length ? { info } : {}), name, kind: ['child', 'teen', 'youth', 'adult', 'teacher', 'volunteer'].includes(p.kind) ? p.kind : 'child', dept_id: Number(p.dept_id) || null, class_name: p.class_name || '', birth_year: p.birth_year ? Number(p.birth_year) : info.birth ? Number(info.birth.slice(0, 4)) : null, status: 'active' }); save(); return id;
    },
    // 명단 한꺼번에 등록: 먼저 검사만 하고(planPeopleImport) 사용자가 확인한 뒤 한 번에 저장한다(addPeopleBulk).
    // rows: [{ name, kind, dept, class_name, birth_year }] (kind는 아동/청년/교사/봉사자, dept는 부서 이름. 비우면 기본값)
    planPeopleImport(rows, defaultDeptId) {
      if (rows.length > 500) throw new ValidationError('한 번에 500명까지 등록할 수 있어요. 파일을 나눠서 올려 주세요.');
      const KINDS = { 아동: 'child', 청소년: 'teen', 학생: 'teen', teen: 'teen', 청년: 'youth', 장년: 'adult', 성인: 'adult', 성도: 'adult', 교사: 'teacher', 봉사자: 'volunteer', child: 'child', youth: 'youth', teacher: 'teacher', volunteer: 'volunteer' };
      const key = p => `${p.name}|${p.dept_id}|${p.birth_year || ''}|${p.class_name || ''}`; const have = new Set(S.people.filter(p => p.status !== 'inactive').map(key)); const seen = new Set();
      const ok = [], dup = [], errors = [];
      rows.forEach((r, i) => {
        const line = r.line || i + 2; const name = String(r.name || '').trim(); if (!name) { errors.push({ line, msg: '이름이 비어 있어요.' }); return; }
        if (name.length > 40) { errors.push({ line, msg: `이름이 너무 길어요(${name.slice(0, 8)}…).` }); return; }
        const kindTxt = String(r.kind || '').trim(); const kind = kindTxt ? KINDS[kindTxt] : (['youth', 'adult'].includes(api.deptKind(defaultDeptId)) ? api.deptKind(defaultDeptId) : 'child'); if (!kind) { errors.push({ line, msg: `‘${kindTxt}’은(는) 알 수 없는 구분이에요(아동/청년/교사/봉사자).` }); return; }
        const dtxt = String(r.dept || '').trim(); const d = dtxt ? S.depts.find(x => x.name === dtxt) : dept(defaultDeptId); if (!d) { errors.push({ line, msg: `‘${dtxt}’ 부서를 찾을 수 없어요(${S.depts.map(x => x.name).join('/')}).` }); return; }
        const birth = parseBirth(r.birth); if (birth === null) { errors.push({ line, msg: `생일 ‘${String(r.birth).trim()}’은(는) 2018-03-05처럼 적어 주세요.` }); return; }
        const byTxt = String(r.birth_year || '').trim() || birth.slice(0, 4); const by = yearFromAge(byTxt, today()); if (Number.isNaN(by)) { errors.push({ line, msg: `나이 ‘${byTxt}’이(가) 올바르지 않아요(예: 9).` }); return; }
        const p = { name, kind, dept_id: d.id, class_name: String(r.class_name || '').trim().slice(0, 30), birth_year: by, ...(birth ? { info: { birth } } : {}) };
        if (have.has(key(p)) || seen.has(key(p))) { dup.push({ line, name }); return; } seen.add(key(p)); ok.push(p);
      });
      return { ok, dup, errors };
    },
    addPeopleBulk(list) { for (const p of list) S.people.push({ id: nid(), ...(p.info && p.info.birth ? { info: { birth: p.info.birth } } : {}), name: reqText(p.name, '이름'), kind: p.kind, dept_id: p.dept_id, class_name: p.class_name || '', birth_year: p.birth_year || null, status: 'active' }); save(); return list.length; },
    // 여러 명을 한 번에 이동(className이 비어 있으면 반·조는 그대로)·명단 제외/복귀
    movePeople(ids, deptId, className) {
      if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.'); const set = new Set(ids); let n = 0;
      for (const p of S.people) if (set.has(p.id)) { p.dept_id = deptId; if (className) p.class_name = String(className).trim().slice(0, 30); n++; }
      if (!n) throw new ValidationError('선택한 사람이 없습니다.'); save(); return n;
    },
    setPeopleStatus(ids, status) { if (!['active', 'graduated', 'inactive', 'away'].includes(status)) throw new ValidationError('상태 오류'); const set = new Set(ids); let n = 0; for (const p of S.people) if (set.has(p.id)) { p.status = status; n++; } if (!n) throw new ValidationError('선택한 사람이 없습니다.'); save(); return n; },

    // ----- 심방·돌봄 기록 (민감 정보는 적지 않도록 화면에서 안내) -----
    addVisit(v) {
      if (!person(Number(v.person_id))) throw new ValidationError('사람을 찾을 수 없습니다.');
      const note = reqText(v.note, '내용'); if (note.length > 300) throw new ValidationError('내용은 300자 이하로 적어 주세요.');
      const rec = { person_id: Number(v.person_id), date: reqDate(v.date), type: VISIT_TYPES.includes(v.type) ? v.type : '기타', note, follow_up: v.follow_up ? reqDate(v.follow_up, '다음 연락일') : null };
      S.visits = S.visits || []; if (v.id) { const x = S.visits.find(a => a.id === v.id); if (!x) throw new ValidationError('기록을 찾을 수 없습니다.'); Object.assign(x, rec); save(); return v.id; }
      const id = nid(); S.visits.push({ id, ...rec }); save(); return id;
    },
    deleteVisit(id) { S.visits = (S.visits || []).filter(v => v.id !== id); save(); },
    visit: id => (S.visits || []).find(v => v.id === id),
    visits({ personId, deptId } = {}) {
      return (S.visits || []).filter(v => (!personId || v.person_id === personId) && (!deptId || (person(v.person_id) || {}).dept_id === deptId)).map(v => ({ ...v, person: person(v.person_id) })).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    },
    // 현재 명단의 사람별 마지막 심방일(없으면 null)과 다음 연락 예정일
    visitSummary(deptId, t = today()) {
      const last = new Map(), next = new Map(); for (const v of (S.visits || [])) { if (!last.has(v.person_id) || v.date > last.get(v.person_id)) last.set(v.person_id, v.date); if (v.follow_up && v.follow_up >= t && (!next.has(v.person_id) || v.follow_up < next.get(v.person_id))) next.set(v.person_id, v.follow_up); }
      return S.people.filter(p => p.status === 'active' && (!deptId || p.dept_id === deptId)).map(p => ({ person: p, last: last.get(p.id) || null, next: next.get(p.id) || null, days: last.has(p.id) ? Math.round((Date.parse(t + 'T00:00:00Z') - Date.parse(last.get(p.id) + 'T00:00:00Z')) / 864e5) : null }));
    },

    // ----- 오늘 할 일(개인 메모. 시간을 정하면 그 시간에 알림) -----
    // 날짜 없는 항목은 만들지 않고, 시간은 비우거나 HH:MM. 완료한 지 30일이 넘은 항목은 자리가 모자랄 때만 정리한다.
    todos() { return (S.todos || []).slice().sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99:99').localeCompare(b.time || '99:99') || a.id - b.id); },
    saveTodo(t) {
      const title = reqText(t.title, '할 일').slice(0, 120); const date = t.date ? reqDate(t.date, '날짜') : today(); const time = String(t.time || '').trim();
      if (time && !TODO_TIME.test(time)) throw new ValidationError('시간은 시:분(예: 09:30)으로 입력하세요.');
      S.todos = S.todos || [];
      if (t.id) { const x = S.todos.find(v => v.id === t.id); if (!x) throw new ValidationError('할 일을 찾을 수 없습니다.'); Object.assign(x, { title, date, time }); save(); return t.id; }
      if (S.todos.length >= 500) { const cut = addDays(today(), -30); S.todos = S.todos.filter(v => !(v.done && v.date < cut)); }
      if (S.todos.length >= 500) throw new ValidationError('할 일이 너무 많아요(500개). 완료한 항목을 지워 주세요.');
      const id = nid(); S.todos.push({ id, title, date, time, done: false }); save(); return id;
    },
    setTodoDone(id, done) { const x = (S.todos || []).find(v => v.id === id); if (!x) throw new ValidationError('할 일을 찾을 수 없습니다.'); x.done = !!done; save(); },
    moveTodoToToday(id) { const x = (S.todos || []).find(v => v.id === id); if (!x) throw new ValidationError('할 일을 찾을 수 없습니다.'); x.date = today(); save(); },
    deleteTodo(id) { S.todos = (S.todos || []).filter(v => v.id !== id); save(); },

    // ----- 내가 추가한 사이트(자료실) -----
    saveLink(l) {
      const dept_id = Number(l.dept_id) || 0; if (dept_id && !dept(dept_id)) throw new ValidationError('부서를 선택하세요.');
      const rec = { dept_id, name: reqText(l.name, '사이트 이름').slice(0, 60), url: safeUrl(l.url), category: String(l.category || '내 사이트').slice(0, 20), sub: String(l.sub || '').slice(0, 20), tags: String(l.tags || '').slice(0, 120), note: String(l.note || '').slice(0, 120) };
      S.links = S.links || []; if (l.id) { const x = S.links.find(v => v.id === l.id); if (!x) throw new ValidationError('사이트를 찾을 수 없습니다.'); Object.assign(x, rec); save(); return l.id; }
      const id = nid(); S.links.push({ id, ...rec }); save(); return id;
    },
    link: id => (S.links || []).find(l => l.id === id),
    favLinks: () => S.favLinks || [],
    toggleFavLink(url) { const u = safeUrl(url); const list = S.favLinks || []; if (!list.includes(u) && list.length >= 100) throw new ValidationError('즐겨찾기는 100개까지 담을 수 있어요.'); S.favLinks = list.includes(u) ? list.filter(x => x !== u) : [...list, u]; save(); },
    deleteLink(id) { S.links = (S.links || []).filter(l => l.id !== id); save(); },
    links(deptId) { return (S.links || []).filter(l => !deptId || l.dept_id === 0 || l.dept_id === deptId).sort((a, b) => a.category.localeCompare(b.category, 'ko') || a.name.localeCompare(b.name, 'ko')); },
    // ----- 비품 -----
    saveAsset(a) {
      const qty = a.qty === '' || a.qty == null ? 1 : Number(a.qty); if (!Number.isInteger(qty) || qty < 0 || qty > 99999) throw new ValidationError('수량은 0 이상의 정수여야 합니다.');
      const rec = { dept_id: Number(a.dept_id), name: reqText(a.name, '품목 이름'), category: ASSET_CATEGORIES.includes(a.category) ? a.category : '기타', place: a.place || '', qty, status: ASSET_STATUS.includes(a.status) ? a.status : '사용 중', note: a.note || '' };
      if (!dept(rec.dept_id)) throw new ValidationError('부서를 선택하세요.'); S.assets = S.assets || [];
      if (a.id) { const x = S.assets.find(v => v.id === a.id); if (!x) throw new ValidationError('비품을 찾을 수 없습니다.'); Object.assign(x, rec); save(); return a.id; }
      const id = nid(); S.assets.push({ id, ...rec, repairs: [] }); save(); return id;
    },
    asset: id => (S.assets || []).find(a => a.id === id),
    assets(deptId) { return (S.assets || []).filter(a => !deptId || a.dept_id === deptId).sort((a, b) => a.category.localeCompare(b.category, 'ko') || a.name.localeCompare(b.name, 'ko')); },
    deleteAsset(id) { S.assets = (S.assets || []).filter(a => a.id !== id); save(); },
    addRepair(assetId, r) {
      const a = (S.assets || []).find(v => v.id === assetId); if (!a) throw new ValidationError('비품을 찾을 수 없습니다.');
      a.repairs = a.repairs || []; a.repairs.push({ id: nid(), date: reqDate(r.date), note: reqText(r.note, '수리 내용'), cost: r.cost === '' || r.cost == null ? 0 : reqMoney(Number(r.cost), '수리비', true) }); save();
    },
    deleteRepair(assetId, repairId) { const a = (S.assets || []).find(v => v.id === assetId); if (a) { a.repairs = (a.repairs || []).filter(r => r.id !== repairId); save(); } },

    // ----- 월 결산 보고서 (부서 하나 또는 전체) -----
    monthlyReport(deptId, year, month) {
      const mm = String(month).padStart(2, '0'); const rows = api.transactions({ deptId, year, month });
      const upto = S.transactions.filter(t => !t.voided && (!deptId || t.dept_id === deptId) && t.date.startsWith(String(year)) && t.date.slice(5, 7) <= mm);
      const sum = (arr, k) => arr.filter(t => t.kind === k).reduce((a, t) => a + t.amount, 0);
      const cats = new Map(); const get = c => { if (!cats.has(c)) cats.set(c, { category: c, budget: 0, month: 0, ytd: 0 }); return cats.get(c); };
      for (const b of S.budgets) if (b.year === year && (!deptId || b.dept_id === deptId)) get(b.category).budget += b.amount;
      for (const t of rows) if (t.kind === 'expense') get(t.category || '(항목 없음)').month += t.amount;
      for (const t of upto) if (t.kind === 'expense') get(t.category || '(항목 없음)').ytd += t.amount;
      const exp = rows.filter(t => t.kind === 'expense'); const noRc = exp.filter(t => !t.receipt);
      return { year, month, deptId, rows, income: sum(rows, 'income'), expense: sum(rows, 'expense'), net: sum(rows, 'income') - sum(rows, 'expense'), ytdExpense: sum(upto, 'expense'),
        categories: [...cats.values()].map(c => ({ ...c, remaining: c.budget - c.ytd })).sort((a, b) => b.ytd - a.ytd || a.category.localeCompare(b.category, 'ko')),
        receipts: { with: exp.length - noRc.length, without: noRc.length, withoutAmount: noRc.reduce((a, t) => a + t.amount, 0) } };
    },
    movePerson(id, deptId, className) { const p = person(id); p.dept_id = deptId; p.class_name = className || ''; save(); },
    setPersonStatus(id, status) { person(id).status = status; save(); }, // 명단 제외 ≠ 기록 삭제
    people({ deptId, status = 'active', className } = {}) {
      const dup = {}; S.people.forEach(p => (dup[p.name] = (dup[p.name] || 0) + 1));
      return S.people.filter(p => (!deptId || p.dept_id === deptId) && (status === 'all' || p.status === status) && (!className || p.class_name === className))
        .map(p => ({ ...p, display: dup[p.name] > 1 ? `${p.name} (${[p.birth_year ? p.birth_year + '년생' : '', p.class_name].filter(Boolean).join('·') || '#' + p.id})` : p.name }))
        .sort((a, b) => a.class_name.localeCompare(b.class_name, 'ko') || a.name.localeCompare(b.name, 'ko'));
    },
    deletePerson(id) {
      if (S.attendance.some(a => a.person_id === id) || S.participants.some(a => a.person_id === id) || (S.visits || []).some(v => v.person_id === id)) throw new ValidationError('출석·참가·심방 기록이 있는 사람은 삭제할 수 없습니다. 명단에서 제외하세요.');
      S.people = S.people.filter(p => p.id !== id); S.growth = (S.growth || []).filter(g => g.person_id !== id); save();
    },

    // ----- 교인 식별: 같은 사람의 부서별 기록을 member_id(교인 번호)로 묶는다. 출석 기록은 기록마다 그대로 둔다 -----
    linkPeople(ids) {
      const picked = ids.map(person); if (picked.length < 2 || picked.some(p => !p)) throw new ValidationError('두 사람 이상을 골라 주세요.');
      const groups = new Set(picked.map(p => p.member_id).filter(Boolean)); const all = S.people.filter(p => ids.includes(p.id) || groups.has(p.member_id));
      const no = Math.min(...all.map(p => p.member_id || p.id)); all.forEach(p => { p.member_id = no; }); save(); return no;
    },
    unlinkPerson(id) {
      const p = person(id); if (!p || !p.member_id) return; const no = p.member_id; delete p.member_id;
      const rest = S.people.filter(x => x.member_id === no); S.notSame = S.notSame || []; rest.forEach(x => S.notSame.push(pairKey(id, x.id))); if (rest.length === 1) delete rest[0].member_id; save();
    },
    dismissDuplicate(ids) { S.notSame = S.notSame || []; for (const a of ids) for (const b of ids) if (a < b && !S.notSame.includes(pairKey(a, b))) S.notSame.push(pairKey(a, b)); save(); },
    addMembership(personId, deptId) {
      const p = person(personId); if (!p) throw new ValidationError('사람을 찾을 수 없습니다.'); if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.');
      if (S.people.some(x => x.dept_id === deptId && (x.id === p.id || (p.member_id && x.member_id === p.member_id)))) throw new ValidationError('이미 그 부서에 소속돼 있어요.');
      const id = nid(); const no = p.member_id || p.id; p.member_id = no;
      S.people.push({ id, member_id: no, ...(p.info ? { info: { ...p.info } } : {}), name: p.name, kind: p.kind, dept_id: deptId, class_name: '', birth_year: p.birth_year || null, status: 'active' }); save(); return id;
    },

    // ----- 주간 사역 보고(임시 저장·확정) -----
    reports: () => (S.reports || []).slice().sort((a, b) => b.week.localeCompare(a.week) || a.dept_id - b.dept_id),
    report: (week, deptId = 0) => (S.reports || []).find(r => r.week === week && r.dept_id === deptId) || null,
    saveReport(r) {
      const week = reqDate(r.week, '보고 주간'); const dept_id = Number(r.dept_id) || 0; if (dept_id && !dept(dept_id)) throw new ValidationError('부서를 선택하세요.');
      const t = (v, n) => String(v || '').slice(0, n); S.reports = S.reports || []; let x = api.report(week, dept_id);
      if (x && x.status === 'final' && r.status !== 'draft') throw new ValidationError('확정한 보고서예요. 먼저 확정을 풀어 주세요.');
      if (!x) { x = { id: nid(), week, dept_id }; S.reports.push(x); }
      Object.assign(x, { body: t(r.body, 20000), eval: t(r.eval, 3000), special: t(r.special, 3000), plan: t(r.plan, 3000), status: r.status === 'final' ? 'final' : 'draft', updated: today() }); save(); return x.id;
    },
    deleteReport(id) { S.reports = (S.reports || []).filter(r => r.id !== id); save(); },

    // ----- 예배·출석 -----
    saveService(s) {
      const rec = { dept_id: Number(s.dept_id), title: reqText(s.title, '예배명'), date: reqDate(s.date), time: s.time || '', place: s.place || '', scripture: s.scripture || '', sermon_title: s.sermon_title || '', leader: s.leader || '', order_text: s.order_text || '', kind: s.kind === 'special' ? 'special' : 'regular' }; if (Array.isArray(s.order_items)) rec.order_items = cleanOrder(s.order_items);
      if (!dept(rec.dept_id)) throw new ValidationError('부서를 선택하세요.');
      if (s.id) { const x = S.services.find(v => v.id === s.id); if (x.dept_id !== rec.dept_id) { delete x.roster; delete x.rosterLate; } Object.assign(x, rec); save(); return s.id; }
      return addSeries(S.services, rec, s);
    },
    // 반복해서 만든 예배·일정을 묶음(series)으로 지운다: fromDate 이후(포함)만. 출석 기록이 있어도 함께 지워지므로 화면에서 먼저 확인한다.
    seriesCount(kind, id) { const list = kind === 'service' ? S.services : S.schedules; const x = list.find(v => v.id === id); return x && x.series ? list.filter(v => v.series === x.series && v.date >= x.date).length : 1; },
    deleteSeries(kind, id) {
      const list = kind === 'service' ? S.services : S.schedules; const x = list.find(v => v.id === id); if (!x) return 0;
      const gone = new Set(list.filter(v => v.id === id || (x.series && v.series === x.series && v.date >= x.date)).map(v => v.id));
      if (kind === 'service') { S.attendance = S.attendance.filter(a => !gone.has(a.service_id)); S.services = S.services.filter(v => !gone.has(v.id)); for (const o of [...(S.orders || []), ...(S.sermons || [])]) if (gone.has(o.service_id)) o.service_id = null; } else S.schedules = S.schedules.filter(v => !gone.has(v.id));
      save(); return gone.size;
    },
    // ----- 일정(교사 기도회·회의 등. 예배·행사와 별도) -----
    // 일정 구분: 기본 목록 + 내가 추가한 구분(최대 30개, 20자). 기본 구분은 지울 수 없다.
    scheduleTypes() { const base = SCHEDULE_TYPES.filter(x => x !== '기타'); return [...base, ...(S.scheduleTypes || []), '기타']; },
    customScheduleTypes: () => (S.scheduleTypes || []).slice(),
    addScheduleType(name) {
      const n = String(name || '').replace(/\s+/g, ' ').trim(); if (!n) throw new ValidationError('구분 이름을 입력하세요.'); if (n.length > 20) throw new ValidationError('구분 이름은 20자까지예요.');
      if (api.scheduleTypes().includes(n)) return n; S.scheduleTypes = S.scheduleTypes || []; if (S.scheduleTypes.length >= 30) throw new ValidationError('내 구분은 30개까지 만들 수 있어요. 안 쓰는 것을 지워 주세요.');
      S.scheduleTypes.push(n); save(); return n;
    },
    removeScheduleType(name) { S.scheduleTypes = (S.scheduleTypes || []).filter(x => x !== name); save(); },
    saveSchedule(s) {
      const prev = s.id ? (S.schedules || []).find(x => x.id === s.id) : null; // 고치는 일정은 지금 구분(지운 내 구분 포함)을 유지할 수 있다
      const rec = { dept_id: Number(s.dept_id), title: reqText(s.title, '일정 이름'), type: api.scheduleTypes().includes(s.type) || (prev && prev.type === s.type) ? s.type : '기타', date: reqDate(s.date), time: s.time || '', place: s.place || '', owner: String(s.owner || '').slice(0, 40), note: s.note || '', end: s.end ? reqDate(s.end, '끝나는 날') : '', color: eventColor(s.color) };
      if (rec.end && rec.end < rec.date) throw new ValidationError('끝나는 날이 시작보다 앞서요.'); if (rec.end === rec.date) rec.end = '';
      if (rec.dept_id !== 0 && !dept(rec.dept_id)) throw new ValidationError('부서를 선택하세요.'); // 0 = 교회 공통 일정
      S.schedules = S.schedules || [];
      if (s.id) { Object.assign(S.schedules.find(x => x.id === s.id), rec); save(); return s.id; }
      return addSeries(S.schedules, rec, s);
    },
    // PDF 등에서 가져온 후보를 한 번에 등록한다. items: [{ kind: 'event'|'schedule'|'service', dept_id, title, date, end, time, type }]
    // 같은 부서·이름·날짜가 이미 있으면 건너뛰고, 하나라도 형식이 틀리면 아무것도 등록하지 않는다.
    importPlanItems(items) {
      if (!Array.isArray(items) || !items.length) throw new ValidationError('등록할 항목이 없어요.'); if (items.length > 300) throw new ValidationError('한 번에 300개까지 등록할 수 있어요.');
      const rows = items.map((it, i) => {
        const n = `${i + 1}번째 항목`; const kind = ['event', 'schedule', 'service'].includes(it.kind) ? it.kind : null; if (!kind) throw new ValidationError(`${n}: 구분을 고르세요.`);
        if (!dept(Number(it.dept_id))) throw new ValidationError(`${n}: 부서를 선택하세요.`);
        const title = reqText(it.title, `${n} 이름`); if (title.length > 80) throw new ValidationError(`${n}: 이름이 너무 길어요.`);
        const date = reqDate(it.date, `${n} 날짜`); const end = it.end ? reqDate(it.end, `${n} 끝 날짜`) : date; if (end < date) throw new ValidationError(`${n}: 끝 날짜가 시작보다 빨라요.`);
        return { kind, dept_id: Number(it.dept_id), title, date, end, time: /^\d{2}:\d{2}$/.test(it.time || '') ? it.time : '', type: api.scheduleTypes().includes(it.type) ? it.type : '기타', scripture: String(it.scripture || '').slice(0, 60) };
      });
      S.schedules = S.schedules || []; const snap = JSON.stringify(S); const made = { event: 0, schedule: 0, service: 0 }; let skipped = 0;
      try {
        for (const r of rows) {
          const dup = r.kind === 'event' ? S.events.some(e => e.dept_id === r.dept_id && e.title === r.title && e.start_date === r.date) : r.kind === 'service' ? S.services.some(e => e.dept_id === r.dept_id && e.title === r.title && e.date === r.date) : S.schedules.some(e => e.dept_id === r.dept_id && e.title === r.title && e.date === r.date);
          if (dup) { skipped++; continue; }
          if (r.kind === 'event') S.events.push({ id: nid(), dept_id: r.dept_id, title: r.title, type: '행사', start_date: r.date, end_date: r.end, place: '', owner: '', target_count: 0, expected_budget: 0, note: '', status: 'planned' });
          else if (r.kind === 'service') S.services.push({ id: nid(), dept_id: r.dept_id, title: r.title, date: r.date, time: r.time, place: '', scripture: r.scripture, sermon_title: '', leader: '', order_text: '', kind: 'regular' });
          else S.schedules.push({ id: nid(), dept_id: r.dept_id, title: r.title, type: r.type, date: r.date, time: r.time, place: '', note: '' });
          made[r.kind]++;
        }
        save();
      } catch (e) { S = JSON.parse(snap); throw e; }
      return { made, skipped };
    },
    // ----- PDF 등에서 가져온 후보를 한 번에 등록하는 함수들(모두: 먼저 전부 검사 → 하나라도 틀리면 아무것도 저장하지 않음) -----
    importTransactions(deptId, rows) {
      if (!dept(Number(deptId))) throw new ValidationError('부서를 선택하세요.'); if (!Array.isArray(rows) || !rows.length) throw new ValidationError('등록할 거래가 없어요.'); if (rows.length > 500) throw new ValidationError('한 번에 500개까지 등록할 수 있어요.');
      const recs = rows.map((r, i) => { const n = `${i + 1}번째 거래`; if (!['income', 'expense'].includes(r.kind)) throw new ValidationError(`${n}: 수입/지출을 고르세요.`); return { dept_id: Number(deptId), date: reqDate(r.date, `${n} 날짜`), kind: r.kind, amount: reqMoney(Number(r.amount), `${n} 금액`), category: String(r.category || '').slice(0, 40), memo: String(r.memo || '').slice(0, 80), event_id: null, receipt: null, voided: false }; });
      const have = new Set(S.transactions.filter(t => !t.voided).map(t => `${t.dept_id}|${t.date}|${t.kind}|${t.amount}|${t.memo}`)); const snap = JSON.stringify(S); let made = 0, skipped = 0;
      try { for (const r of recs) { const k = `${r.dept_id}|${r.date}|${r.kind}|${r.amount}|${r.memo}`; if (have.has(k)) { skipped++; continue; } have.add(k); S.transactions.push({ id: nid(), ...r }); made++; } save(); } catch (e) { S = JSON.parse(snap); throw e; }
      return { made, skipped };
    },
    importBudgets(deptId, year, rows) {
      if (!dept(Number(deptId))) throw new ValidationError('부서를 선택하세요.'); if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new ValidationError('연도가 올바르지 않아요.'); if (!Array.isArray(rows) || !rows.length) throw new ValidationError('등록할 예산 항목이 없어요.');
      const recs = rows.map((r, i) => ({ category: reqText(r.category, `${i + 1}번째 항목 이름`).slice(0, 40), amount: reqMoney(Number(r.amount), `${i + 1}번째 예산액`, true) })); const snap = JSON.stringify(S); let added = 0, updated = 0;
      try { for (const r of recs) { const b = S.budgets.find(x => x.dept_id === Number(deptId) && x.year === year && x.category === r.category); if (b) { b.amount = r.amount; updated++; } else { S.budgets.push({ id: nid(), dept_id: Number(deptId), year, category: r.category, amount: r.amount }); added++; } } save(); } catch (e) { S = JSON.parse(snap); throw e; }
      return { added, updated };
    },
    importAssets(deptId, rows) {
      if (!dept(Number(deptId))) throw new ValidationError('부서를 선택하세요.'); if (!Array.isArray(rows) || !rows.length) throw new ValidationError('등록할 비품이 없어요.'); if (rows.length > 500) throw new ValidationError('한 번에 500개까지 등록할 수 있어요.');
      S.assets = S.assets || [];
      const recs = rows.map((a, i) => { const qty = a.qty === '' || a.qty == null ? 1 : Number(a.qty); if (!Number.isInteger(qty) || qty < 0 || qty > 99999) throw new ValidationError(`${i + 1}번째 수량은 0 이상의 정수여야 해요.`); return { dept_id: Number(deptId), name: reqText(a.name, `${i + 1}번째 품목 이름`).slice(0, 40), category: ASSET_CATEGORIES.includes(a.category) ? a.category : '기타', place: String(a.place || '').slice(0, 40), qty, status: '사용 중', note: '' }; });
      const have = new Set(S.assets.map(a => `${a.dept_id}|${a.name}|${a.place}`)); const snap = JSON.stringify(S); let made = 0, skipped = 0;
      try { for (const r of recs) { const k = `${r.dept_id}|${r.name}|${r.place}`; if (have.has(k)) { skipped++; continue; } have.add(k); S.assets.push({ id: nid(), ...r, repairs: [] }); made++; } save(); } catch (e) { S = JSON.parse(snap); throw e; }
      return { made, skipped };
    },
    importMonthThemes(deptId, year, themes) { // themes: { 1: '주제', ... } — 선택한 달의 주제를 덮어쓴다
      if (!dept(Number(deptId))) throw new ValidationError('부서를 선택하세요.'); const ks = Object.keys(themes || {}); if (!ks.length) throw new ValidationError('등록할 주제가 없어요.');
      const p = api.plan(Number(deptId), year); const next = { ...p.themes }; for (const k of ks) { const m = Number(k); if (!Number.isInteger(m) || m < 1 || m > 12) throw new ValidationError('달은 1~12여야 해요.'); next[m] = reqText(themes[k], `${m}월 주제`).slice(0, 60); }
      S.plans[`${Number(deptId)}-${year}`] = { ...p, goal: p.goal, themes: next }; save(); return ks.length;
    },    schedule: id => (S.schedules || []).find(s => s.id === id),
    schedules(deptId) { return (S.schedules || []).filter(s => !deptId || s.dept_id === deptId || s.dept_id === 0).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')); },
    deleteSchedule(id) { S.schedules = (S.schedules || []).filter(s => s.id !== id); save(); },
    setServiceCancelled(id, on) { const x = S.services.find(v => v.id === id); if (!x) throw new ValidationError('예배를 찾을 수 없습니다.'); if (on) x.cancelled = true; else delete x.cancelled; save(); },
    cloneService(id, newDate) { const s = S.services.find(x => x.id === id); return api.saveService({ ...s, id: undefined, date: newDate }); }, // 순서·담당만 복제, 출석은 복제 안 함
    service: id => S.services.find(s => s.id === id),
    services(deptId) { return S.services.filter(s => !deptId || s.dept_id === deptId).sort((a, b) => b.date.localeCompare(a.date)); },
    // 예배의 재적(그때의 명단)과 출석 현황. 기록할 때 s.roster에 남겨, 뒤에 명단이 바뀌어도 지난 통계가 달라지지 않게 한다.
    // 스냅샷이 없는 예전 기록, 지난 예배를 나중에 처음 기록한 경우는 estimated(지금 명단 기준 추정)이다.
    serviceStat(serviceId, members) {
      const s = api.service(serviceId); if (!s) return null; const rows = attIndex().get(serviceId) || new Map();
      const live = !s.roster || s.date >= today(); const enrolled = new Set(s.roster || []);
      if (live) for (const id of (members ? members.get(s.dept_id) || [] : activeIds(s.dept_id))) enrolled.add(id);
      const present = new Set(), recorded = new Set(); for (const [id, a] of rows) { enrolled.add(id); recorded.add(id); if (a.present) present.add(id); }
      return { enrolled, recorded, present, estimated: s.date < today() && (!s.roster || !!s.rosterLate) };
    },
    activeMembers() { const m = new Map(); for (const p of S.people) if (p.status === 'active') { if (!m.has(p.dept_id)) m.set(p.dept_id, []); m.get(p.dept_id).push(p.id); } return m; },
    setAttendance(serviceId, personId, present) { // 한 회차에 한 사람은 한 행: 중복 집계 불가
      if (!api.service(serviceId) || !person(personId)) throw new ValidationError('예배 또는 사람을 찾을 수 없습니다.');
      const p = person(personId); const a = S.attendance.find(x => x.service_id === serviceId && x.person_id === personId);
      keepRoster(api.service(serviceId), [personId]);
      if (a) { a.present = !!present; delete a.t; } else S.attendance.push({ service_id: serviceId, person_id: personId, present: !!present, class_at: p.class_name, dept_at: p.dept_id }); save();
    },
    // 여러 사람을 한 번에 기록하고 한 번만 저장한다(전원 출석·출석 마감). onlyUnrecorded면 이미 기록한 사람은 건드리지 않는다.
    setAttendanceBulk(serviceId, personIds, present, { onlyUnrecorded = false } = {}) {
      if (!api.service(serviceId)) throw new ValidationError('예배를 찾을 수 없습니다.');
      const mine = new Map(attIndex().get(serviceId) || []); let n = 0;
      if (personIds.every(id => person(id))) keepRoster(api.service(serviceId), personIds);
      for (const id of personIds) { const p = person(id); if (!p) throw new ValidationError('사람을 찾을 수 없습니다.'); const a = mine.get(id);
        if (a) { if (onlyUnrecorded || a.present === !!present) continue; a.present = !!present; delete a.t; } else { const row = { service_id: serviceId, person_id: id, present: !!present, class_at: p.class_name, dept_at: p.dept_id }; S.attendance.push(row); mine.set(id, row); }
        n++; }
      if (n) save(); return n;
    },
    today: () => today(),
    rev: () => rev,
    attendanceOf: serviceId => attIndex().get(serviceId) || new Map(),
    attendanceCount(serviceId) { let present = 0, recorded = 0; for (const a of (attIndex().get(serviceId) || new Map()).values()) { recorded++; if (a.present) present++; } return { present, recorded }; },
    // 출석부: 행=사람, 열=최근 회차. 부서 이동·명단 제외 후에도 과거 기록이 있는 사람은 포함한다.
    attendanceMatrix(deptId, { last = 8 } = {}) {
      const svcs = S.services.filter(s => s.dept_id === deptId && s.kind === 'regular' && s.date <= today()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, last).reverse(); // 공과 배치로 미리 만든 앞날 예배는 빼고 오늘까지
      const idx = attIndex(); const ids = new Set(svcs.map(s => s.id)); const involved = new Set(S.attendance.filter(a => ids.has(a.service_id)).map(a => a.person_id));
      const rows = S.people.filter(p => (p.dept_id === deptId && p.status === 'active') || involved.has(p.id)).map(p => {
        const cells = svcs.map(s => { const m = idx.get(s.id); const a = m && m.get(p.id); return a ? (a.present ? 1 : 0) : null; });
        const rec = cells.filter(c => c !== null); return { person: p, cells, present: rec.filter(c => c === 1).length, rate: rec.length ? Math.round(rec.filter(c => c === 1).length / rec.length * 100) : null, former: !(p.dept_id === deptId && p.status === 'active') };
      }).sort((a, b) => a.person.class_name.localeCompare(b.person.class_name, 'ko') || a.person.name.localeCompare(b.person.name, 'ko'));
      return { services: svcs, rows, totals: svcs.map(s => api.attendanceCount(s.id).present) };
    },

    // ----- 회계 -----
    saveBudget(deptId, year, category, amount) {
      reqMoney(amount, '예산액', true); const b = S.budgets.find(x => x.dept_id === deptId && x.year === year && x.category === category);
      if (b) b.amount = amount; else S.budgets.push({ id: nid(), dept_id: deptId, year, category: reqText(category, '항목'), amount }); save();
    },
    addTransaction(t) {
      const rec = { dept_id: Number(t.dept_id), date: reqDate(t.date), kind: t.kind, amount: reqMoney(t.amount), category: t.category || '', memo: t.memo || '', event_id: t.event_id ? Number(t.event_id) : null, receipt: t.receipt ? String(t.receipt) : null };
      if (rec.receipt && !RECEIPT_ID.test(rec.receipt)) throw new ValidationError('영수증 사진 번호가 올바르지 않습니다.');
      if (!['income', 'expense'].includes(rec.kind)) throw new ValidationError('수입/지출 구분이 필요합니다.');
      if (!dept(rec.dept_id)) throw new ValidationError('부서를 선택하세요.');
      if (rec.event_id) { const e = ev(rec.event_id); if (!e) throw new ValidationError('연결할 행사를 찾을 수 없습니다.'); if (e.dept_id !== rec.dept_id) throw new ValidationError('행사와 부서가 다릅니다.'); }
      const id = nid(); S.transactions.push({ id, ...rec, voided: false }); save(); return id;
    },
    voidTransaction(id) { S.transactions.find(t => t.id === id).voided = true; save(); },
    transactions({ deptId, year, month, eventId } = {}) {
      return S.transactions.filter(t => !t.voided && (!deptId || t.dept_id === deptId) && (!year || t.date.startsWith(String(year))) && (!month || t.date.slice(5, 7) === String(month).padStart(2, '0')) && (!eventId || t.event_id === eventId)).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    },
    // 부서 집계는 거래 한 행에서 계산 → 행사 지출이 부서 합계에 두 번 더해지지 않는다.
    deptSummary(deptId, year) {
      const tx = api.transactions({ deptId, year }); const sum = (k, f = () => true) => tx.filter(t => t.kind === k && f(t)).reduce((a, t) => a + t.amount, 0);
      const budgets = S.budgets.filter(b => b.dept_id === deptId && b.year === year); const budget = budgets.reduce((a, b) => a + b.amount, 0);
      const income = sum('income'), expense = sum('expense');
      return { budget, income, expense, budget_remaining: budget - expense, net: income - expense, event_expense: sum('expense', t => t.event_id), non_event_expense: sum('expense', t => !t.event_id),
        byCategory: budgets.map(b => { const spent = sum('expense', t => t.category === b.category); return { category: b.category, budget: b.amount, spent, remaining: b.amount - spent }; }) };
    },
    monthly(deptId, year) {
      return Array.from({ length: 12 }, (_, i) => { const tx = api.transactions({ deptId, year, month: i + 1 }); const income = tx.filter(t => t.kind === 'income').reduce((a, t) => a + t.amount, 0), expense = tx.filter(t => t.kind === 'expense').reduce((a, t) => a + t.amount, 0); return { month: i + 1, income, expense, net: income - expense }; });
    },

    // ----- 부서별 사역(MB12) -----
    deptKind: id => ((dept(id) || {}).kind) || guessDeptKind((dept(id) || {}).name, id),
    // ----- 예배 순서 칸(담당·시간·준비물·메모) -----
    setServiceOrder(id, items, start) { const s = api.service(id); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.'); const v = cleanOrder(items); if (v.length) { s.order_items = v; s.order_text = orderText(v, start || s.time); } else { delete s.order_items; } save(); return v; },

    // ----- 예배 순서지(MB12.16): 블록·파트로 짠 순서를 날짜와 상관없이 보관하고, 원하면 예배 하나에 붙여 그 예배의 순서로 쓴다 -----
    orders(deptId, type) { return (S.orders || []).filter(o => (!deptId || o.dept_id === deptId) && (!type || o.type === type)).sort((a, b) => String(b.updated).localeCompare(String(a.updated)) || b.id - a.id); },
    order: id => (S.orders || []).find(o => o.id === id),
    saveOrder(raw) {
      S.orders = S.orders || []; const c = cleanSheet(raw, m => { throw new ValidationError(m); }); const dept_id = Number(raw.dept_id);
      if (!dept(dept_id)) throw new ValidationError('부서를 찾을 수 없습니다.');
      const sid = raw.service_id == null || raw.service_id === '' ? null : Number(raw.service_id);
      if (sid != null && !api.service(sid)) throw new ValidationError('연결할 예배를 찾을 수 없습니다.');
      let o = raw.id ? S.orders.find(x => x.id === Number(raw.id)) : null;
      if (!o) { if (S.orders.length >= SHEET_MAX) throw new ValidationError(`순서지는 ${SHEET_MAX}개까지 만들 수 있어요. 안 쓰는 것을 지워 주세요.`); o = { id: nid() }; S.orders.push(o); }
      if (sid != null) for (const x of S.orders) if (x !== o && x.service_id === sid) x.service_id = null; // 예배 하나에는 순서지 하나만
      Object.assign(o, c, { dept_id, service_id: sid, updated: today() });
      if (sid != null) api.setServiceOrder(sid, toServiceItems(c.blocks), c.time); else save();
      return o.id;
    },
    deleteOrder(id) { S.orders = (S.orders || []).filter(o => o.id !== id); save(); },
    duplicateOrder(id) { const o = api.order(id); if (!o) throw new ValidationError('순서지를 찾을 수 없습니다.'); return api.saveOrder({ ...o, id: undefined, service_id: null, title: `${o.title} (복사)`.slice(0, 60), blocks: cleanBlocks(o.blocks).map(b => ({ ...b, id: undefined })) }); },
    orderOfService: sid => (S.orders || []).find(o => o.service_id === sid) || null,
    // 예배의 기존 순서(칸 또는 글)에서 순서지를 만들어 그 예배에 연결한다. 이미 있으면 그대로 돌려준다.
    orderForService(sid, blocks) {
      const have = api.orderOfService(sid); if (have) return have.id; const s = api.service(sid); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.');
      const bl = s.order_items && s.order_items.length ? fromServiceItems(s.order_items) : blocks || [];
      return api.saveOrder({ title: `${s.date.slice(5).replace('-', '/')} ${s.title}`.slice(0, 60), type: s.kind === 'special' ? 'special' : 'regular', dept_id: s.dept_id, service_id: sid, time: s.time, blocks: bl });
    },

    // ----- 부서 관리(MB12.26): 기본 부서는 그대로 두고, 설정에서 부서를 더하고 이름을 고치고 지운다 -----
    deptUsage(id) {
      const n = (arr, f) => (arr || []).filter(f).length; const p = n(S.people, x => x.dept_id === id); const e = n(S.events, x => x.dept_id === id); const sv = n(S.services, x => x.dept_id === id); const tx = n(S.transactions, x => x.dept_id === id);
      const b = n(S.budgets, x => x.dept_id === id); const sc = n(S.schedules, x => x.dept_id === id); const o = n(S.orders, x => x.dept_id === id) + n(S.sermons, x => x.dept_id === id); const as = n(S.assets, x => x.dept_id === id); const v = n(S.visits, x => (api.person(x.person_id) || {}).dept_id === id);
      return { people: p, events: e, services: sv, transactions: tx, budgets: b, schedules: sc, notes: o, assets: as, visits: v, total: p + e + sv + tx + b + sc + o + as + v };
    },
    addDept(name, kind) {
      const n = String(name || '').replace(/\s+/g, ' ').trim(); if (!n) throw new ValidationError('부서 이름을 입력하세요.'); if (n.length > 12) throw new ValidationError('부서 이름은 12자까지예요.');
      if (!Object.hasOwn(DEPT_KINDS, kind)) throw new ValidationError('부서 종류를 고르세요.'); if (S.depts.length >= DEPT_MAX) throw new ValidationError(`부서는 ${DEPT_MAX}개까지 만들 수 있어요.`);
      if (S.depts.some(d => d.name === n)) throw new ValidationError('같은 이름의 부서가 이미 있어요.');
      const id = nid(); const rank = k => KIND_ORDER.indexOf(k); let at = S.depts.length; for (let i = 0; i < S.depts.length; i++) if (rank(S.depts[i].kind) > rank(kind)) { at = i; break; }
      S.depts.splice(at, 0, { id, name: n, kind, custom: true }); save(); return id;
    },
    renameDept(id, name) {
      const d = dept(id); if (!d) throw new ValidationError('부서를 찾을 수 없습니다.'); const n = String(name || '').replace(/\s+/g, ' ').trim(); if (!n) throw new ValidationError('부서 이름을 입력하세요.'); if (n.length > 12) throw new ValidationError('부서 이름은 12자까지예요.');
      if (S.depts.some(x => x.id !== id && x.name === n)) throw new ValidationError('같은 이름의 부서가 이미 있어요.'); d.name = n; save(); return n;
    },
    // 기본 부서와, 기록(인원·행사·예배·회계 등)이 하나라도 있는 부서는 지우지 않는다(기록이 사라지지 않게)
    deleteDept(id) {
      const d = dept(id); if (!d) throw new ValidationError('부서를 찾을 수 없습니다.'); if (!d.custom) throw new ValidationError('기본 부서는 지울 수 없어요.');
      const u = api.deptUsage(id); if (u.total) throw new ValidationError(`이 부서에 기록이 있어 지울 수 없어요(인원 ${u.people} · 행사 ${u.events} · 예배 ${u.services} · 회계 ${u.transactions + u.budgets} · 일정 ${u.schedules}). 기록을 먼저 옮기거나 지워 주세요.`);
      S.depts = S.depts.filter(x => x.id !== id); if (S.deptCfg) delete S.deptCfg[id]; save();
    },
    // 두 부서를 하나로 합친다(MB12.62). keepId 부서가 새 이름·종류를 갖고, otherId 부서의 기록을 모두 옮긴 뒤 otherId를 없앤다.
    // 중간에 문제가 생기면 합치기 전 상태로 되돌린다. 같은 교인 번호로 두 부서에 속한 사람은 한 줄로 합친다.
    mergeDepts(keepId, otherId, name, kind) {
      const A = dept(keepId), B = dept(otherId); if (!A || !B) throw new ValidationError('합칠 두 부서를 골라 주세요.'); if (A.id === B.id) throw new ValidationError('서로 다른 두 부서를 골라 주세요.');
      const n = String(name || '').replace(/\s+/g, ' ').trim(); if (!n) throw new ValidationError('새 부서 이름을 입력하세요.'); if (n.length > 12) throw new ValidationError('부서 이름은 12자까지예요.');
      if (S.depts.some(d => d.id !== A.id && d.id !== B.id && d.name === n)) throw new ValidationError('같은 이름의 부서가 이미 있어요.');
      const k = kind || A.kind; if (!Object.hasOwn(DEPT_KINDS, k)) throw new ValidationError('부서 종류를 고르세요.');
      const before = JSON.stringify(S);
      try {
        const t = today(); const oldNames = [A.name, B.name]; const mine = x => x.dept_id === A.id || x.dept_id === B.id;
        // 지난 예배의 재적은 합치기 전 명단으로 고정한다(옮겨 온 사람 때문에 지난 출석률이 달라지지 않게)
        for (const s of S.services) if (mine(s) && !s.roster && s.date < t) { const ids = new Set(activeIds(s.dept_id)); for (const a of S.attendance) if (a.service_id === s.id) ids.add(a.person_id); s.roster = [...ids]; s.rosterLate = true; }
        // 두 부서에 모두 속한 같은 교인(교인 번호가 같음)
        const swap = new Map();
        for (const q of S.people.filter(p => p.dept_id === B.id && p.member_id)) {
          const p = S.people.find(x => x.dept_id === A.id && x.member_id === q.member_id && ![...swap.values()].includes(x.id)); if (!p) continue;
          swap.set(q.id, p.id); const info = { ...(q.info || {}), ...(p.info || {}) }; if (Object.keys(info).length) p.info = info;
          p.class_name = p.class_name || q.class_name || ''; p.birth_year = p.birth_year || q.birth_year || null; if (q.status === 'active') p.status = 'active';
        }
        if (swap.size) {
          const to = id => (swap.has(id) ? swap.get(id) : id);
          const dedupe = (list, key, merge) => { const m = new Map(); const out = []; for (const x of list) { const k2 = key(x); const had = m.get(k2); if (had) merge(had, x); else { m.set(k2, x); out.push(x); } } return out; };
          for (const key of ['attendance', 'participants', 'growth', 'visits']) for (const x of (S[key] || [])) if (swap.has(x.person_id)) x.person_id = to(x.person_id);
          S.attendance = dedupe(S.attendance, x => `${x.service_id}|${x.person_id}`, (a, b) => { a.present = a.present || b.present; });
          S.participants = dedupe(S.participants, x => `${x.event_id}|${x.person_id}`, (a, b) => { if (b.status === 'attended' || a.status === 'cancelled') a.status = b.status; });
          S.growth = dedupe(S.growth || [], x => `${x.service_id}|${x.person_id}`, (a, b) => { a.items = [...new Set([...a.items, ...b.items])]; });
          for (const s of S.services) if (s.roster) s.roster = [...new Set(s.roster.map(to))];
          for (const x of (S.teacherBox || [])) if (x.data && swap.has(x.data.person_id)) x.data.person_id = to(x.data.person_id);
          S.people = S.people.filter(p => !swap.has(p.id));
        }
        // 회계 예산: 같은 해·항목은 더한다
        for (const b of S.budgets.filter(x => x.dept_id === B.id)) { const had = S.budgets.find(x => x.dept_id === A.id && x.year === b.year && x.category === b.category); if (had) { had.amount += b.amount; S.budgets.splice(S.budgets.indexOf(b), 1); } else b.dept_id = A.id; }
        // 절기 계획: 내용까지 똑같은 것만 하나로
        const sig = x => { const { id, dept_id, ...rest } = x; return JSON.stringify(rest); };
        const have = new Set(S.seasons.filter(x => x.dept_id === A.id).map(sig)); S.seasons = S.seasons.filter(x => !(x.dept_id === B.id && have.has(sig(x))));
        // 주간 보고: 같은 주가 둘 다 있으면 글을 이어 붙이고 ‘작성 중’으로 둔다
        const join = (x, y, max) => { const a = String(x || '').trim(), b = String(y || '').trim(); if (!a || !b || a === b) return a || b; return `[${oldNames[0]}]\n${a}\n\n[${oldNames[1]}]\n${b}`.slice(0, max); };
        for (const r of (S.reports || []).filter(x => x.dept_id === B.id)) { const had = S.reports.find(x => x.dept_id === A.id && x.week === r.week); if (!had) { r.dept_id = A.id; continue; } for (const [f, max] of [['body', 20000], ['eval', 3000], ['special', 3000], ['plan', 3000]]) had[f] = join(had[f], r[f], max); had.status = 'draft'; had.updated = t; S.reports.splice(S.reports.indexOf(r), 1); }
        // 연간 계획(목표·월별 주제·평가)
        for (const key of Object.keys(S.plans)) {
          const m = /^(\d+)-(\d{4})$/.exec(key); if (!m || Number(m[1]) !== B.id) continue; const dest = `${A.id}-${m[2]}`; const x = S.plans[dest], y = S.plans[key];
          if (!x) S.plans[dest] = y; else { const themes = { ...(x.themes || {}) }; for (const [mo, v] of Object.entries(y.themes || {})) themes[mo] = themes[mo] && themes[mo] !== v ? `${themes[mo]} / ${v}` : v; S.plans[dest] = { ...y, ...x, goal: join(x.goal, y.goal, 3000), themes, ...(x.review || y.review ? { review: join(x.review, y.review, 3000) } : {}) }; }
          delete S.plans[key];
        }
        // 부서 설정(주간 체크 항목·인수인계서)
        const ca = S.deptCfg[A.id], cb = S.deptCfg[B.id];
        if (ca || cb) {
          const out = { ...(cb || {}), ...(ca || {}) };
          if ((ca && ca.checks) || (cb && cb.checks)) { const base = api.checks(A.id); out.checks = [...base, ...api.checks(B.id).filter(c => !base.some(x => x.key === c.key || x.label === c.label))]; }
          const ha = ca && ca.handover, hb = cb && cb.handover;
          if (ha && hb) { const fields = { ...hb.fields }; for (const [f, v] of Object.entries(ha.fields || {})) fields[f] = join(v, (hb.fields || {})[f], HANDOVER_MAX); out.handover = { ...ha, fields, updated: t }; }
          S.deptCfg[A.id] = out;
        }
        delete S.deptCfg[B.id];
        if (S.teacherNotice && S.teacherNotice[B.id]) { if (!S.teacherNotice[A.id] || S.teacherNotice[A.id].date < S.teacherNotice[B.id].date) S.teacherNotice[A.id] = S.teacherNotice[B.id]; delete S.teacherNotice[B.id]; }
        // 나머지 기록은 부서 번호만 바꾼다
        for (const key of ['people', 'events', 'services', 'transactions', 'seasons', 'schedules', 'assets', 'links', 'curricula', 'orders', 'sermons', 'docs']) for (const x of (S[key] || [])) if (x.dept_id === B.id) x.dept_id = A.id;
        for (const x of (S.teacherBox || [])) if (oldNames.includes(x.dept)) x.dept = n;
        S.depts = S.depts.filter(d => d.id !== B.id); A.name = n; A.kind = k; if (!A.custom || !B.custom) delete A.custom; S.teenAdded = true;
        validateState(S); save(); return { id: A.id, joined: swap.size };
      } catch (e) { S = JSON.parse(before); rev++; throw e; }
    },
    // 장년부 속회(‘반·조’ 칸)별 현황: 인원, 최근 출석률, 마지막 심방
    groupSummary(deptId) {
      const M = api.attendanceMatrix(deptId, { last: 8 }); const vis = api.visits({ deptId }); const groups = new Map();
      for (const p of S.people.filter(x => x.dept_id === deptId && x.status === 'active')) { const k = p.class_name || ''; if (!groups.has(k)) groups.set(k, { name: k, members: [], leaders: [] }); const g = groups.get(k); (p.kind === 'teacher' ? g.leaders : g.members).push(p); }
      return [...groups.values()].map(g => { const ids = new Set(g.members.map(m => m.id)); const rows = M.rows.filter(r => ids.has(r.person.id) && r.rate !== null); const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.rate, 0) / rows.length) : null;
        const last = vis.filter(v => v.person && ids.has(v.person.id)).map(v => v.date).sort().pop() || ''; return { name: g.name, leaders: g.leaders.map(x => x.name), count: g.members.length, rate: avg, low: rows.filter(r => r.rate < 50).length, lastVisit: last }; })
        .sort((a, b) => (!a.name) - (!b.name) || a.name.localeCompare(b.name, 'ko'));
    },
    // 유치부 안전·돌봄: 알레르기·건강 주의, 보호자 연락처가 없는 아이, 이번 달 생일
    careSummary(deptId, ym) {
      const kids = S.people.filter(x => x.dept_id === deptId && x.status === 'active' && x.kind !== 'teacher' && x.kind !== 'volunteer');
      return { total: kids.length, health: kids.filter(p => p.info && p.info.health).map(p => ({ name: p.name, class_name: p.class_name, health: p.info.health })), noGuardian: kids.filter(p => !(p.info && (p.info.guardian_phone || p.info.phone))).map(p => p.name), birthdays: kids.filter(p => p.info && p.info.birth && p.info.birth.slice(5, 7) === String(ym).slice(5, 7)).map(p => ({ name: p.name, day: Number(p.info.birth.slice(8)) })).sort((a, b) => a.day - b.day) };
    },

    // ----- 설교 노트(MB12.18): 본문·연구·핵심·구조 블록·점검을 한 편으로 보관. 예배에 연결하면 그 예배의 본문·설교 제목이 비어 있을 때 채운다 -----
    sermons(deptId) { return (S.sermons || []).filter(o => !deptId || o.dept_id === deptId).sort((a, b) => String(b.updated).localeCompare(String(a.updated)) || b.id - a.id); },
    sermon: id => (S.sermons || []).find(o => o.id === id),
    saveSermon(raw) {
      S.sermons = S.sermons || []; const c = cleanSermon(raw, m => { throw new ValidationError(m); }); const dept_id = Number(raw.dept_id);
      if (!dept(dept_id)) throw new ValidationError('부서를 찾을 수 없습니다.');
      const sid = raw.service_id == null || raw.service_id === '' ? null : Number(raw.service_id); const sv = sid != null ? api.service(sid) : null;
      if (sid != null && !sv) throw new ValidationError('연결할 예배를 찾을 수 없습니다.');
      let o = raw.id ? S.sermons.find(x => x.id === Number(raw.id)) : null;
      if (!o) { if (S.sermons.length >= SERMON_MAX) throw new ValidationError(`설교 노트는 ${SERMON_MAX}개까지 만들 수 있어요. 안 쓰는 것을 지워 주세요.`); o = { id: nid() }; S.sermons.push(o); }
      if (sid != null) for (const x of S.sermons) if (x !== o && x.service_id === sid) x.service_id = null; // 예배 하나에는 설교 노트 하나만
      for (const k of Object.keys(o)) if (k !== 'id') delete o[k]; // 지운 선택 항목이 남지 않게
      Object.assign(o, c, { dept_id, service_id: sid, updated: today() });
      // 예배의 빈 칸만 채운다. 임시 제목은 예배에 쓰지 않는다.
      if (sv) { if (!sv.scripture && c.scripture) sv.scripture = c.scripture; if (!sv.sermon_title && !c.titleAuto) sv.sermon_title = c.title; }
      save(); return o.id;
    },
    // 설교와 연결한 예배의 본문·제목이 다를 때 사용자가 고른 쪽으로 맞춘다
    pushSermonToService(id) { const o = api.sermon(id); const sv = o && o.service_id != null ? api.service(o.service_id) : null; if (!sv) throw new ValidationError('연결한 예배가 없습니다.'); if (o.scripture) sv.scripture = o.scripture; if (!o.titleAuto) sv.sermon_title = o.title; save(); },
    deleteSermon(id) { S.sermons = (S.sermons || []).filter(o => o.id !== id); save(); },
    duplicateSermon(id) { const o = api.sermon(id); if (!o) throw new ValidationError('설교 노트를 찾을 수 없습니다.'); return api.saveSermon({ ...o, id: undefined, uid: undefined, service_id: null, title: `${o.title} (복사)`.slice(0, 80), titleAuto: false, date: '', checks: {}, practice: [], after: {}, blocks: o.blocks.map(b => ({ ...b, id: undefined })) }); },
    sermonOfService: sid => (S.sermons || []).find(o => o.service_id === sid) || null,
    sermonForService(sid, blocks, extra = {}) { const have = api.sermonOfService(sid); if (have) return have.id; const s = api.service(sid); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.'); return api.saveSermon({ audience: 'all', ...extra, title: s.sermon_title || '', date: s.date, scripture: s.scripture, dept_id: s.dept_id, service_id: sid, blocks: blocks || [] }); },

    // ----- 주석 서가(MB12.19, MB12.40): 서지 정보·분류만 보관한다(책 내용과 파일은 이 저장소에 넣지 않는다) -----
    shelf: () => (S.shelf || []).slice(),
    addShelf(items) {
      S.shelf = S.shelf || []; const have = new Set(S.shelf.map(x => `${x.series}|${x.title}`)); let added = 0, skipped = 0;
      for (const x of items || []) {
        const c = cleanShelf(x); if (!c) continue; const key = `${c.series}|${c.title}`;
        if (have.has(key)) { skipped++; continue; } if (S.shelf.length >= SHELF_MAX) throw new ValidationError(`서가는 ${SHELF_MAX}권까지 담을 수 있어요. 안 쓰는 항목을 지워 주세요.`);
        S.shelf.push({ id: nid(), ...c }); have.add(key); added++;
      }
      save(); return { added, skipped, total: S.shelf.length };
    },
    updateShelf(id, patch) {
      const i = (S.shelf || []).findIndex(x => x.id === id); if (i < 0) throw new ValidationError('서가 항목을 찾을 수 없습니다.');
      const c = cleanShelf({ ...S.shelf[i], ...patch }); if (!c) throw new ValidationError('책 제목을 입력하세요.'); S.shelf[i] = { id, ...c }; save();
    },
    deleteShelf(id) { S.shelf = (S.shelf || []).filter(x => x.id !== id); save(); },
    clearShelf() { S.shelf = []; save(); },

    // ----- 행정 문서: 서식으로 쓴 문서를 저장(부서별) -----
    docs(deptId) { return (S.docs || []).filter(d => !deptId || d.dept_id === deptId).sort((a, b) => (b.updated || '').localeCompare(a.updated || '') || b.id - a.id); },
    doc(id) { return (S.docs || []).find(d => d.id === id) || null; },
    saveDoc(d) {
      const f = formByKey(d.form); if (!f) throw new ValidationError('서식을 찾을 수 없습니다.'); const deptId = Number(d.dept_id) || 0; if (deptId && !dept(deptId)) throw new ValidationError('부서를 선택하세요.');
      const values = cleanValues(f, d.values || {});
      const rec = { form: f.key, dept_id: deptId, title: String(d.title || f.name).trim().slice(0, 80) || f.name, values, ctx: d.ctx && typeof d.ctx === 'object' ? { event_id: Number(d.ctx.event_id) || undefined, year: Number(d.ctx.year) || undefined, month: /^\d{4}-\d{2}$/.test(d.ctx.month || '') ? d.ctx.month : undefined } : {}, updated: today() };
      S.docs = S.docs || [];
      if (d.id) { const x = S.docs.find(v => v.id === d.id); if (!x) throw new ValidationError('문서를 찾을 수 없습니다.'); Object.assign(x, rec); save(); return d.id; }
      if (S.docs.length >= 500) throw new ValidationError('문서는 500개까지 저장할 수 있어요. 오래된 문서를 지워 주세요.');
      const id = nid(); S.docs.push({ id, created: today(), ...rec }); save(); return id;
    },
    deleteDoc(id) { S.docs = (S.docs || []).filter(d => d.id !== id); save(); },

    // 서식 초안: 포네 기록으로 칸을 미리 채운다(ctx: { event_id, year, month, date })
    formDraft(key, deptId, ctx = {}, t = today()) {
      const f = formByKey(key); if (!f) throw new ValidationError('서식을 찾을 수 없습니다.'); const d = dept(deptId) || { name: '' }; const v = blankValues(f);
      const won = n => Math.round(n || 0).toLocaleString('ko-KR'); const mdd = x => `${Number(x.slice(5, 7))}/${Number(x.slice(8))}`;
      const active = S.people.filter(p => p.dept_id === deptId && p.status === 'active'); const learners = active.filter(p => LEARNER_KINDS.includes(p.kind)); const staff = active.filter(p => p.kind === 'teacher' || p.kind === 'volunteer');
      const fillRows = (k, rows) => { const n = Math.max(v[k].length, rows.length); v[k] = Array.from({ length: n }, (_, i) => rows[i] || v[k][0].map(() => '')); };
      if ('dept' in v) v.dept = d.name; if ('church' in v) v.church = d.name;
      const e = ctx.event_id ? S.events.find(x => x.id === Number(ctx.event_id)) : null;
      if (e) { const when = e.start_date === e.end_date ? e.start_date : `${e.start_date} ~ ${e.end_date}`; for (const [k, val] of [['title', e.title], ['when', when], ['place', e.place], ['owner', e.owner], ['target', d.name], ['expected', e.target_count ? `${e.target_count}명` : ''], ['budgetPlan', e.expected_budget ? won(e.expected_budget) : ''], ['purpose', e.note]]) if (k in v) v[k] = val || '';
        const tasks = S.tasks.filter(k => k.event_id === e.id);
        if ('roles' in v) v.roles = tasks.filter(k => k.assignee).map(k => `- ${k.title}: ${k.assignee}`).join('\n');
        if (key === 'eventPlan' && e.expected_budget) fillRows('budget', [['행사비', '예상 예산', won(e.expected_budget)]]);
        if (key === 'eventReport') { const sm = api.eventSummary(e.id); v.count = sm.attended ? `${sm.attended}명(신청 ${sm.registered}명)` : sm.registered ? `신청 ${sm.registered}명` : '';
          fillRows('money', S.transactions.filter(x => x.event_id === e.id && x.kind === 'expense' && !x.voided).map(x => [`${x.date.slice(5)} ${x.category || x.memo || ''}`.trim(), won(x.amount), x.memo || '']));
          const spent = S.transactions.filter(x => x.event_id === e.id && x.kind === 'expense' && !x.voided); if (spent.length) v.spent = won(spent.reduce((a, x) => a + x.amount, 0));
          if (e.retro) { v.good = e.retro.good || ''; v.next = e.retro.change || ''; } }
        if (key === 'safety' && 'checker' in v) v.checker = e.owner || ''; }
      if (key === 'annual') { const Y = Number(ctx.year) || Number(t.slice(0, 4)) + (Number(t.slice(5, 7)) >= 10 ? 1 : 0); v.year = `${Y}년`;
        const P = api.plan(deptId, Y), prev = api.plan(deptId, Y - 1); v.goals = P.goal || ''; v.review = prev.review || '';
        const lessons = S.services.filter(x => x.dept_id === deptId && x.lesson && String(x.date).startsWith(String(Y))); const cn = [...new Set(lessons.map(x => `${x.lesson.cname}${x.lesson.years > 1 ? ` ${x.lesson.year}년차` : ''}`))];
        v.curriculum = cn.join(', ') || (S.curricula || []).filter(c => c.dept_id === deptId).map(c => c.name).join(', ');
        const cy = churchYear(Y); let evs = S.events.filter(x => x.dept_id === deptId && x.status !== 'cancelled' && x.start_date.startsWith(String(Y))).map(x => ({ date: x.start_date, title: x.title }));
        if (!evs.length) { try { evs = api.annualReport(deptId, Y - 1, t).draft.events.map(x => ({ date: x.date, title: x.title })); } catch { evs = []; } }
        const mine = api.seasons(deptId, Y);
        v.months = Array.from({ length: 12 }, (_, i) => { const mm = String(i + 1).padStart(2, '0'); const a = `${Y}-${mm}-01`, z = `${Y}-${mm}-31`;
          const ss = [...new Set([...cy.filter(c => c.start <= z && c.end >= a).map(c => c.name), ...mine.filter(c => (c.start || '') <= z && (c.end || c.start || '') >= a).map(c => c.name)])];
          return [`${i + 1}월`, ss.join(', '), (P.themes || {})[i + 1] || '', evs.filter(x => x.date.slice(5, 7) === mm).map(x => `${mdd(x.date)} ${x.title}`).join(', '), '']; });
        const classes = [...new Set(learners.map(x => x.class_name).filter(Boolean))];
        if (classes.length) fillRows('org', classes.map(c => [c, staff.filter(x => x.class_name === c).map(x => x.name).join(', '), String(learners.filter(x => x.class_name === c).length), '']));
        const bs = S.budgets.filter(b => b.dept_id === deptId && b.year === Y);
        let brows = bs.map(b => [b.category, won(b.amount), b.note || '']);
        if (!brows.length) { try { brows = api.annualReport(deptId, Y - 1, t).draft.budget.map(b => [b.category, won(b.suggest), `지난해 지출 ${won(b.spent)}원`]); } catch { brows = []; } }
        if (brows.length) fillRows('budget', brows); }
      if (key === 'monthly') { const M = ctx.month || (() => { const x = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 2, 1)); return x.toISOString().slice(0, 7); })(); v.month = `${Number(M.slice(0, 4))}년 ${Number(M.slice(5))}월`;
        const svs = S.services.filter(x => x.dept_id === deptId && x.kind === 'regular' && x.date.startsWith(M)).sort((a, b) => a.date.localeCompare(b.date));
        fillRows('att', svs.map(x => { const c = api.attendanceCount(x.id); return [mdd(x.date), String(learners.length), c.recorded ? String(c.present) : '', '', x.lesson ? (x.lesson.title || '') : '']; }));
        fillRows('events', S.events.filter(x => x.dept_id === deptId && x.status !== 'cancelled' && x.start_date.startsWith(M)).map(x => [mdd(x.start_date), x.title, x.retro && x.retro.good ? x.retro.good : '']));
        const tx = api.transactions({ deptId, year: Number(M.slice(0, 4)), month: Number(M.slice(5)) }); const inc = tx.filter(x => x.kind === 'income').reduce((a, x) => a + x.amount, 0), exp = tx.filter(x => x.kind === 'expense').reduce((a, x) => a + x.amount, 0);
        const ms = api.deptSummary(deptId, Number(M.slice(0, 4)));
        fillRows('money', [['수입', won(inc), ''], ['지출', won(exp), `${tx.filter(x => x.kind === 'expense').length}건`], ['연 예산 잔액', ms.budget ? won(ms.budget_remaining) : '', ms.budget ? '' : '등록한 예산 없음']]);
        const vis = (S.visits || []).filter(x => x.date.startsWith(M) && (person(x.person_id) || {}).dept_id === deptId); v.care = vis.length ? `심방·연락 ${vis.length}건` : '';
        const nm = new Date(Date.UTC(Number(M.slice(0, 4)), Number(M.slice(5)), 1)).toISOString().slice(0, 7); v.next = S.events.filter(x => x.dept_id === deptId && x.status !== 'cancelled' && x.start_date.startsWith(nm)).map(x => `- ${mdd(x.start_date)} ${x.title}`).join('\n'); }
      if (key === 'settle') { const Y = Number(ctx.year) || Number(t.slice(0, 4)); v.period = `${Y}년 1월 ~ ${Y}년 12월`; const m = api.deptSummary(deptId, Y);
        const known = n => (n ? won(n) : '');
        fillRows('summary', [['예산', known(m.budget)], ['수입', won(m.income)], ['지출', won(m.expense)], ['예산 잔액', m.budget ? won(m.budget_remaining) : '']]);
        fillRows('cats', m.byCategory.map(c => [c.category, known(c.budget), won(c.spent), c.budget ? won(c.remaining) : ''])); }
      if (key === 'meeting') { v.date = ctx.date || t; v.attend = staff.map(x => x.name).join(', '); }
      if (key === 'expense' || key === 'newcomer' || key === 'visit') { if ('date' in v) v.date = t; }
      if (key === 'privacy') v.table = PRIVACY_ROWS.map(r => r.slice());
      // 교회에 맞게 고친 개인정보 안내는 같은 부서의 최근 같은 서식에서 이어 쓴다
      const last = (S.docs || []).filter(x => x.form === key && x.dept_id === deptId).sort((a, b) => b.id - a.id)[0];
      if (last) for (const x of f.fields) { const rows = x.remember && last.values[x.k]; if (rows && rows.some(r => r.some(Boolean))) v[x.k] = rows.map(r => r.slice()); }
      return v;
    },
    // 지금 쓰면 좋은 서식 추천(이유와 함께)
    recommendForms(deptId, t = today()) {
      const out = []; const add = (key, reason, ctx = {}, pri = 5) => { if (!out.some(x => x.key === key && JSON.stringify(x.ctx) === JSON.stringify(ctx))) out.push({ key, reason, ctx, pri }); };
      const docs = (S.docs || []).filter(x => x.dept_id === deptId); const hasDoc = (key, ctx = {}) => docs.some(x => x.form === key && (!ctx.event_id || (x.ctx || {}).event_id === ctx.event_id) && (!ctx.year || (x.ctx || {}).year === ctx.year) && (!ctx.month || (x.ctx || {}).month === ctx.month));
      const mm = Number(t.slice(5, 7)), Y = Number(t.slice(0, 4)); const kind = api.deptKind(deptId);
      for (const e of S.events.filter(x => x.dept_id === deptId && x.status !== 'cancelled')) {
        const days = Math.round((Date.parse(e.start_date) - Date.parse(t)) / 864e5), after = Math.round((Date.parse(t) - Date.parse(e.end_date)) / 864e5); const ctx = { event_id: e.id };
        if (days >= 0 && days <= 45 && !hasDoc('eventPlan', ctx)) add('eventPlan', `‘${e.title}’까지 ${days}일 남았어요. 계획서로 결재를 받아 두세요.`, ctx, 1);
        const away = e.end_date > e.start_date || /수련회|캠프|소풍|성경학교|여행|봉사/.test(e.title + e.type);
        if (days >= 0 && days <= 30 && away && !SELF_CONTACT.has(kind) && !hasDoc('consentEvent', ctx)) add('consentEvent', `‘${e.title}’ — 외부·숙박 행사예요. 보호자 동의서를 받으세요.`, ctx, 1);
        if (days >= 0 && days <= 10 && away && !hasDoc('safety', ctx)) add('safety', `‘${e.title}’ 안전 점검을 1주 전에 해 두세요.`, ctx, 2);
        if (after >= 0 && after <= 30 && !hasDoc('eventReport', ctx)) add('eventReport', `‘${e.title}’ 행사가 끝났어요. 2주 안에 결과 보고서를 남기세요.`, ctx, 2);
      }
      if (mm >= 10 && !hasDoc('annual', { year: Y + 1 })) add('annual', `${Y + 1}년 연간 교육 계획서를 준비할 때예요(보통 11~1월).`, { year: Y + 1 }, mm >= 11 ? 1 : 3);
      if (mm <= 1 && !hasDoc('annual', { year: Y })) add('annual', `${Y}년 연간 교육 계획서가 아직 없어요.`, { year: Y }, 2);
      if ((mm === 12 || mm <= 2) && !hasDoc('settle', { year: mm === 12 ? Y : Y - 1 })) add('settle', `${mm === 12 ? Y : Y - 1}년 결산 보고서를 정리할 때예요.`, { year: mm === 12 ? Y : Y - 1 }, 2);
      const pm = new Date(Date.UTC(Y, mm - 2, 1)).toISOString().slice(0, 7); if (Number(t.slice(8)) <= 10 && !hasDoc('monthly', { month: pm })) add('monthly', `${Number(pm.slice(5))}월 월간 사역 보고서를 쓸 때예요.`, { month: pm }, 3);
      if (mm >= 11) add('teacher', '새해 교사 모집 때 봉사 신청서를 쓰세요.', {}, 4);
      const noConsent = S.people.filter(p => p.dept_id === deptId && p.status === 'active' && ['child', 'teen'].includes(p.kind) && p.info && !p.info.consent).length;
      if (noConsent) add('privacy', `상세 정보를 적었지만 동의 기록이 없는 학생 ${noConsent}명이 있어요.`, {}, 2);
      if (api.newcomers(deptId, t).length) add('newcomer', '정착 중인 새친구가 있어요. 등록 카드로 정보를 받아 두세요.', {}, 4);
      if ((S.schedules || []).some(x => x.dept_id === deptId && /회의/.test(x.title + x.type) && x.date >= addDays(t, -3) && x.date <= addDays(t, 7))) add('meeting', '이번 주 교사 회의가 있어요. 회의록을 남기세요.', { date: t }, 3);
      return out.sort((a, b) => a.pri - b.pri).slice(0, 8);
    },

    // ----- 주간 가정 메시지·교사 브리핑에 쓸 자료 모으기 -----
    weeklyData(serviceId, t = today()) {
      const s = api.service(serviceId); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.'); const deptId = s.dept_id; const kind = api.deptKind(deptId);
      const [mon, sun] = api.weekRange(addDays(s.date, -1)); // 주일이 끝인 그 주(월~주일)
      const next = S.services.filter(x => x.dept_id === deptId && x.kind === 'regular' && x.date > s.date && x.lesson).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
      const events = S.events.filter(e => e.dept_id === deptId && e.status !== 'cancelled' && e.end_date >= s.date && e.start_date <= addDays(s.date, 28)).sort((a, b) => a.start_date.localeCompare(b.start_date));
      const evMap = new Map(S.events.filter(e => e.dept_id === deptId && e.status !== 'cancelled' && e.end_date >= t).map(e => [e.id, e])); // 이미 끝난 행사의 남은 업무는 빼기
      const tasks = S.tasks.filter(k => k.status !== 'done' && evMap.has(k.event_id) && (!k.due || k.due <= addDays(s.date, 14))).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
        .slice(0, 12).map(k => ({ title: k.title, due: k.due, assignee: k.assignee || '', event: evMap.get(k.event_id).title, overdue: !!(k.due && k.due < t) }));
      const schedules = (S.schedules || []).filter(x => x.dept_id === deptId && x.date >= mon && x.date <= sun).sort((a, b) => a.date.localeCompare(b.date));
      const active = S.people.filter(p => p.dept_id === deptId && p.status === 'active'); const learners = active.filter(p => LEARNER_KINDS.includes(p.kind));
      const M = api.attendanceMatrix(deptId, { last: 8 }); const low = M.rows.filter(r => !r.former && r.rate !== null && r.rate < 50 && LEARNER_KINDS.includes(r.person.kind)).map(r => r.person.name);
      const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)); const birthdays = [];
      for (const p of active) { const b = p.info && p.info.birth; if (!b) continue; const day = days.find(d => d.slice(5) === b.slice(5)); if (day) birthdays.push({ name: p.name, date: day }); }
      const health = active.filter(p => p.info && p.info.health).map(p => ({ name: p.name, health: p.info.health }));
      const newcomers = api.newcomers(deptId, t).map(n => ({ name: n.person.name, next: n.next ? n.next[1] : '' }));
      const prev = S.services.filter(x => x.dept_id === deptId && x.kind === 'regular' && x.date < s.date).sort((a, b) => b.date.localeCompare(a.date)).find(x => api.attendanceCount(x.id).recorded > 0);
      const lastAtt = prev ? { date: prev.date, present: api.attendanceCount(prev.id).present } : null;
      // 같은 번호(형제·자매)는 한 사람으로 묶는다: 문자도 한 번만 보내고 이름은 ‘가온·나래’처럼 붙인다
      const phoneKey = x => String(x || '').split(/[,/]/)[0].replace(/\D/g, ''); const groups = new Map();
      for (const p of learners) { const i = p.info || {}; const phone = SELF_CONTACT.has(kind) ? (i.phone || '') : (i.guardian_phone || i.phone || ''); const key = phoneKey(phone) || 'p' + p.id;
        const who = SELF_CONTACT.has(kind) ? '' : (i.guardian ? `${i.guardian}${i.guardian_rel ? '(' + i.guardian_rel + ')' : ''}` : '보호자'); const g = groups.get(key);
        if (g) { g.ids.push(p.id); g.names.push(p.name); } else groups.set(key, { id: p.id, ids: [p.id], names: [p.name], phone, who }); }
      const recipients = [...groups.values()].map(g => ({ id: g.id, ids: g.ids, name: g.names.join('·'), phone: g.phone, who: g.who }));
      return { service: s, dept: dept(deptId), kind, next, events, tasks, schedules, low, birthdays, health, newcomers, lastAtt, recipients };
    },
    // 다가오는(오늘 이후 첫) 정기예배: 브리핑·가정 메시지의 기본값
    upcomingService(deptId, t = today()) { return S.services.filter(s => s.dept_id === deptId && s.kind === 'regular' && s.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0] || null; },
    // ----- 인수인계: 부서마다 인수인계서(칸별 글)를 저장하고, 기록에서 초안을 만든다 -----
    handover(deptId) { const h = (S.deptCfg[deptId] || {}).handover; return h && typeof h === 'object' ? h : { meta: {}, fields: {} }; },
    saveHandover(deptId, h) {
      if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.');
      const clip = (v, n) => String(v ?? '').slice(0, n);
      const meta = Object.fromEntries(HANDOVER_META.map(([k]) => [k, clip((h.meta || {})[k], k === 'date' ? 10 : 40).trim()])); if (meta.date) reqDate(meta.date, '인계일');
      const fields = Object.fromEntries(HANDOVER_FIELDS.map(f => [f.k, clip((h.fields || {})[f.k], HANDOVER_MAX)]));
      S.deptCfg[deptId] = { ...(S.deptCfg[deptId] || {}), handover: { meta, fields, updated: today() } }; save(); return S.deptCfg[deptId].handover;
    },
    // 기록에서 가져온 사실(칸별 문장 목록). 앱 안에서 인수자에게 넘기는 문서라 교사 연락처·돌봄이 필요한 사람 이름·건강 주의도 넣는다.
    handoverDraft(deptId, t = today()) {
      const d = dept(deptId); if (!d) throw new ValidationError('부서를 선택하세요.'); const year = Number(t.slice(0, 4)); const won = n => `${Math.round(n).toLocaleString('ko-KR')}원`;
      const until = addDays(t, 92); const active = S.people.filter(p => p.dept_id === deptId && p.status === 'active');
      const learners = active.filter(p => LEARNER_KINDS.includes(p.kind)); const staff = active.filter(p => p.kind === 'teacher' || p.kind === 'volunteer');
      const regular = S.services.filter(s => s.dept_id === deptId && s.kind === 'regular' && s.date <= t).sort((a, b) => b.date.localeCompare(a.date));
      const rec = regular.slice(0, 8).map(s => api.attendanceCount(s.id)).filter(c => c.recorded > 0); const avg = rec.length ? Math.round(rec.reduce((a, c) => a + c.present, 0) / rec.length * 10) / 10 : null;
      const last = regular[0]; const goal = api.plan(deptId, year).goal;
      const out = { overview: [], people: [], worship: [], schedule: [], money: [], assets: [], care: [], accounts: [], pending: [] };
      out.overview.push(`${d.name}: 학생 ${learners.length}명, 교사·봉사자 ${staff.length}명${avg !== null ? `, 최근 ${rec.length}주 평균 출석 ${avg}명` : ''}.`);
      if (last) out.overview.push(`주일예배: ${last.title}${last.time ? ' ' + last.time : ''}${last.place ? ', ' + last.place : ''}.`);
      if (goal) out.overview.push(`올해 목표: ${goal}`);
      if (staff.length) out.people.push(...staff.map(p => `${p.name} (${p.kind === 'teacher' ? '교사' : '봉사자'}${p.class_name ? ', ' + p.class_name : ''}${p.info && p.info.role ? ', ' + p.info.role : ''})${mainPhone(p.info) ? ' ' + mainPhone(p.info) : ''}`));
      const hp = learners.filter(p => p.info && p.info.health); if (hp.length) out.care.push(...hp.map(p => `건강 주의 — ${p.name}: ${p.info.health}`));
      const classes = [...new Set(learners.map(p => p.class_name).filter(Boolean))]; if (classes.length) out.people.push(`반: ${classes.join(', ')}`);
      if (learners.length) out.people.push(`학생 명단·연락처: 포네 ‘인원·출석 → 명단’(${learners.length}명 중 연락처를 적은 사람 ${learners.filter(p => mainPhone(p.info)).length}명).`);
      const upLessons = api.lessonPlan(deptId, t, until).filter(s => s.lesson); const doneLessons = api.lessonPlan(deptId, `${year}-01-01`, addDays(t, -1)).filter(s => s.lesson);
      if (doneLessons.length) { const x = doneLessons[doneLessons.length - 1].lesson; out.worship.push(`공과: ‘${x.cname}’ ${lessonLabel(x)}까지 진행(${doneLessons.length}주).`); }
      if (upLessons.length) out.worship.push(`다음 공과: ${upLessons.slice(0, 3).map(s => `${s.date.slice(5).replace('-', '/')} ${lessonLabel(s.lesson)}`).join(', ')}`);
      const lastRetro = regular.concat(S.services.filter(s => s.dept_id === deptId && s.kind !== 'regular' && s.date <= t)).filter(s => s.retro).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
      for (const s of lastRetro) out.worship.push(`예배 평가(${s.date.slice(5).replace('-', '/')} ${s.title}): ${retroLine(s.retro)}`);
      for (const m of (S.sermons || []).filter(m => m.dept_id === deptId && afterLine(m)).sort((a, b) => sermonDate(b).localeCompare(sermonDate(a))).slice(0, 2)) out.worship.push(`설교 뒤 기록(${sermonDate(m).slice(5).replace('-', '/')} ${m.title}): ${afterLine(m)}`);
      for (const e of S.events.filter(e => e.dept_id === deptId && e.retro && e.end_date <= t).sort((a, b) => b.end_date.localeCompare(a.end_date)).slice(0, 3)) out.schedule.push(`지난 행사 평가(${e.title}): ${retroLine(e.retro)}`);
      if (last && last.order_text) out.worship.push('예배 순서는 포네 ‘예배’ 화면에 저장되어 있어요.');
      const evs = S.events.filter(e => e.dept_id === deptId && e.status !== 'cancelled' && e.end_date >= t && e.start_date <= until).sort((a, b) => a.start_date.localeCompare(b.start_date));
      for (const e of evs) { const open = S.tasks.filter(k => k.event_id === e.id && k.status !== 'done'); out.schedule.push(`${e.start_date.slice(5).replace('-', '/')} ${e.title}${open.length ? ` — 남은 준비 ${open.length}개(${open.slice(0, 3).map(k => k.title).join(', ')}${open.length > 3 ? ' 등' : ''})` : ' — 준비 업무 모두 끝남'}`); }
      const sch = (S.schedules || []).filter(s => s.dept_id === deptId && s.date >= t && s.date <= until); const byType = {}; sch.forEach(s => (byType[s.title] = (byType[s.title] || 0) + 1));
      Object.entries(byType).filter(([, n]) => n >= 2).forEach(([k, n]) => out.schedule.push(`반복 모임: ${k} (앞으로 3달 동안 ${n}번)`));
      const m = api.deptSummary(deptId, year);
      if (m.budget || m.expense || m.income) out.money.push(`${year}년 예산 ${won(m.budget)}, 지출 ${won(m.expense)}, 수입 ${won(m.income)}, 예산 잔액 ${won(m.budget_remaining)}.`);
      const noRcpt = api.transactions({ deptId, year }).filter(x => x.kind === 'expense' && !x.receipt && !(x.receipts && x.receipts.length)).length; if (noRcpt) out.money.push(`영수증이 연결되지 않은 지출 ${noRcpt}건 — 인계 전에 확인하세요.`);
      const as = (S.assets || []).filter(a => a.dept_id === deptId); if (as.length) { out.assets.push(`비품 ${as.length}종(포네 ‘비품’ 목록).`); const fix = as.filter(a => a.status === '수리 중'); if (fix.length) out.assets.push(`수리 중: ${fix.map(a => a.name).join(', ')}`); }
      const nc = api.newcomers(deptId, t), away = api.awayList(deptId, t); if (nc.length) out.care.push(`정착 중인 새가족: ${nc.map(n => n.person.name + (n.next ? `(다음: ${n.next[1]})` : '')).join(', ')}`); if (away.length) out.care.push(`장기 부재로 연락 중: ${away.map(a => `${a.person.name}(${a.person.away ? a.person.away.reason : ''})`).join(', ')}`);
      const vis = (S.visits || []).filter(v => v.follow_up && v.follow_up >= t && (person(v.person_id) || {}).dept_id === deptId); if (vis.length) out.care.push(`다음 연락할 심방: ${vis.map(v => `${(person(v.person_id) || {}).name} ${v.follow_up.slice(5).replace('-', '/')}`).join(', ')}`);
      const cm = learners.filter(p => p.info && p.info.care); if (cm.length) out.care.push(...cm.map(p => `돌봄 메모 — ${p.name}: ${p.info.care}`));
      const noConsent = learners.filter(p => p.info && Object.keys(p.info).some(k => k !== 'consent') && !p.info.consent).length; if (noConsent) out.pending.push(`상세 정보를 적었지만 개인정보 수집 동의가 기록되지 않은 사람 ${noConsent}명 — 동의를 확인해 주세요.`);
      return out;
    },
    checks(deptId) { const c =(S.deptCfg[deptId] || {}).checks; return Array.isArray(c) ? c : (DEFAULT_CHECKS[api.deptKind(deptId)] || []); },
    saveChecks(deptId, list) {
      if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.'); const seen = new Set();
      const out = (list || []).map(c => ({ key: String(c.key || '').replace(/[^a-z0-9]/gi, '').slice(0, 16) || 'c' + Math.random().toString(36).slice(2, 7), label: String(c.label || '').trim().slice(0, 20), points: Math.max(0, Math.min(100, Math.trunc(Number(c.points)) || 0)) })).filter(c => c.label && !seen.has(c.key) && seen.add(c.key));
      if (out.length > MAX_CHECKS) throw new ValidationError(`체크 항목은 ${MAX_CHECKS}개까지 둘 수 있어요.`);
      S.deptCfg[deptId] = { ...(S.deptCfg[deptId] || {}), checks: out }; save(); return out;
    },
    growthOf(serviceId) { const m = new Map(); for (const g of S.growth) if (g.service_id === serviceId) m.set(g.person_id, g.items); return m; },
    setGrowth(serviceId, personId, key, on) {
      const sv = api.service(serviceId); if (!sv || !person(personId)) throw new ValidationError('예배 또는 사람을 찾을 수 없습니다.');
      if (!api.checks(sv.dept_id).some(c => c.key === key)) throw new ValidationError('없는 체크 항목이에요.');
      let g = S.growth.find(x => x.service_id === serviceId && x.person_id === personId); if (!g) { g = { service_id: serviceId, person_id: personId, items: [] }; S.growth.push(g); }
      g.items = on ? [...new Set([...g.items, key])] : g.items.filter(k => k !== key); if (!g.items.length) S.growth = S.growth.filter(x => x !== g); save();
    },
    // 기간 동안 사람별 체크 횟수와 달란트 합계(가나다순. 순위를 매기지 않는다)
    growthTotals(deptId, from, to) {
      const checks = api.checks(deptId); const pts = Object.fromEntries(checks.map(c => [c.key, c.points])); const svc = new Map(S.services.filter(s => s.dept_id === deptId && s.date >= from && s.date <= to).map(s => [s.id, s]));
      const rows = new Map(); for (const g of S.growth) { if (!svc.has(g.service_id)) continue; const r = rows.get(g.person_id) || { person: person(g.person_id), counts: {}, points: 0 }; for (const k of g.items) { if (!(k in pts)) continue; r.counts[k] = (r.counts[k] || 0) + 1; r.points += pts[k]; } rows.set(g.person_id, r); }
      for (const p of S.people) if (p.dept_id === deptId && p.status === 'active' && !rows.has(p.id)) rows.set(p.id, { person: p, counts: {}, points: 0 });
      return { checks, services: svc.size, rows: [...rows.values()].filter(r => r.person).sort((a, b) => (a.person.class_name || '').localeCompare(b.person.class_name || '', 'ko') || a.person.name.localeCompare(b.person.name, 'ko')) };
    },
    examPeriods(deptId, from = '0000-01-01', to = '9999-12-31') { return (S.schedules || []).filter(s => s.type === EXAM_TYPE && (!deptId || s.dept_id === deptId || s.dept_id === 0) && (s.end || s.date) >= from && s.date <= to).sort((a, b) => a.date.localeCompare(b.date)); },
    examOverlap(deptId, from, to) { return api.examPeriods(deptId, from, to); },
    // 장기 부재: 사유·기간·연락 주기. 마지막 연락은 심방·돌봄 기록에서 찾는다.
    setAway(personId, a) {
      const p = person(personId); if (!p) throw new ValidationError('사람을 찾을 수 없습니다.'); const reason = AWAY_REASONS.includes(a.reason) ? a.reason : '기타';
      const start = reqDate(a.start || today(), '시작일'); const until = a.until ? reqDate(a.until, '돌아올 예정일') : ''; if (until && until < start) throw new ValidationError('돌아올 예정일이 시작보다 앞서요.');
      const every = Math.max(7, Math.min(180, Math.trunc(Number(a.every)) || AWAY_EVERY[reason]));
      p.away = { reason, start, until, every, note: String(a.note || '').slice(0, 120) }; p.status = 'away'; save();
    },
    returnFromAway(personId) { const p = person(personId); if (!p) return; p.status = 'active'; if (p.away) p.away.back = today(); save(); },
    awayList(deptId, t = today()) {
      const last = new Map(); for (const v of (S.visits || [])) if (!last.has(v.person_id) || v.date > last.get(v.person_id)) last.set(v.person_id, v.date);
      return S.people.filter(p => p.status === 'away' && p.away && (!deptId || p.dept_id === deptId)).map(p => { const l = last.get(p.id) && last.get(p.id) >= p.away.start ? last.get(p.id) : null; const base = l || p.away.start; const next = addDays(base, p.away.every);
        return { person: p, last: l, next, due: next <= t, back: p.away.until && p.away.until <= addDays(t, 30) }; }).sort((a, b) => a.next.localeCompare(b.next));
    },
    // 새가족 정착: 등록일과 단계별 완료일. 다음 단계와 등록 후 지난 날을 돌려준다.
    startNewcomer(personId, date = today()) { const p = person(personId); if (!p) throw new ValidationError('사람을 찾을 수 없습니다.'); p.newcomer = { reg: reqDate(date), steps: {} }; save(); },
    setNewcomerStep(personId, key, on) {
      const p = person(personId); if (!p || !p.newcomer) throw new ValidationError('새가족으로 등록된 사람이 아니에요.'); if (!NEWCOMER_STEPS.some(([k]) => k === key)) throw new ValidationError('없는 단계예요.');
      if (on) p.newcomer.steps[key] = today(); else delete p.newcomer.steps[key]; save();
    },
    endNewcomer(personId) { const p = person(personId); if (p && p.newcomer) { p.newcomer.done = today(); save(); } },
    newcomers(deptId, t = today()) {
      return S.people.filter(p => p.newcomer && !p.newcomer.done && p.status === 'active' && (!deptId || p.dept_id === deptId)).map(p => ({ person: p, next: NEWCOMER_STEPS.find(([k]) => !p.newcomer.steps[k]) || null, days: Math.round((Date.parse(t + 'T00:00:00Z') - Date.parse(p.newcomer.reg + 'T00:00:00Z')) / 864e5) })).sort((a, b) => a.person.newcomer.reg.localeCompare(b.person.newcomer.reg));
    },

    // ----- 교재(공과): 교재 틀 → 주일예배에 한 과씩 배치, 중간에 다른 예배가 들어오면 한 주씩 밀기 -----
    curricula() { return (S.curricula || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'ko')); },
    curriculum: id => (S.curricula || []).find(c => c.id === id),
    saveCurriculum(c) {
      const years = Number(c.years); if (!Number.isInteger(years) || years < 1 || years > 3) throw new ValidationError('주기는 1~3년 중에서 고르세요.');
      const dept_id = Number(c.dept_id) || 0; if (dept_id && !dept(dept_id)) throw new ValidationError('부서를 선택하세요.');
      const lessons = (c.lessons || []).filter(l => Number(l.year) >= 1 && Number(l.year) <= years).map(l => ({ year: Number(l.year), no: Math.max(1, Math.min(200, Math.trunc(Number(l.no)) || 1)), ...cleanLesson(l) })).sort((a, b) => a.year - b.year || a.no - b.no);
      if (lessons.length > MAX_LESSONS) throw new ValidationError(`교재 하나에는 ${MAX_LESSONS}과까지 넣을 수 있어요.`);
      const rec = { name: reqText(c.name, '교재 이름').slice(0, 60), publisher: String(c.publisher || '').trim().slice(0, 60), dept_id, years, lessons, note: String(c.note || '').slice(0, 400), source: String(c.source || '').slice(0, 400) };
      S.curricula = S.curricula || [];
      if (c.id) { const x = S.curricula.find(v => v.id === c.id); if (!x) throw new ValidationError('교재를 찾을 수 없습니다.'); Object.assign(x, rec); save(); return c.id; }
      if (S.curricula.length >= MAX_CURRICULA) throw new ValidationError(`교재는 ${MAX_CURRICULA}개까지 만들 수 있어요.`);
      const id = nid(); S.curricula.push({ id, ...rec }); save(); return id;
    },
    // 교재 틀(출판사 구성)로 빈 교재를 만든다. 과 제목·본문은 비어 있다.
    curriculumFromPreset(key, o = {}) {
      const p = CURRICULUM_PRESETS.find(x => x.key === key); if (!p) throw new ValidationError('교재 틀을 찾을 수 없습니다.');
      const years = Number(o.years) || p.years, per = Number(o.perYear) || p.perYear;
      if (!Number.isInteger(per) || per < 1 || per > 60) throw new ValidationError('한 해 과 수는 1~60 사이로 적어 주세요.');
      return api.saveCurriculum({ name: o.name || p.name, publisher: p.publisher, dept_id: o.dept_id, years, lessons: blankLessons(years, per), note: p.note, source: p.source || '' });
    },
    // 가스펠 프로젝트 목차를 새 교재로 넣는다. picks[i] = { line, dept_id(0=모든 부서, 'new'=부서 새로 만들기) }.
    // 있던 교재는 바꾸지 않고(같은 이름이면 번호를 붙임), 하나라도 실패하면 아무것도 바꾸지 않는다.
    addGospel(picks, codes) {
      if (!(picks || []).length) throw new ValidationError('넣을 연령을 하나 이상 고르세요.');
      const built = picks.map(p => { const c = buildGospel(p.line, codes); if (!c) throw new ValidationError('넣을 권을 하나 이상 고르세요.'); return c; });
      if ((S.curricula || []).length + built.length > MAX_CURRICULA) throw new ValidationError(`교재는 ${MAX_CURRICULA}개까지 만들 수 있어요. 안 쓰는 교재를 지운 뒤 다시 넣어 주세요.`);
      const backup = JSON.stringify({ curricula: S.curricula || [], depts: S.depts });
      try {
        return built.map((c, i) => {
          let dId = picks[i].dept_id;
          if (dId === 'new') { const line = GOSPEL_LINES.find(l => l.key === picks[i].line); const had = S.depts.find(d => d.name === line.dept); dId = had ? had.id : api.addDept(line.dept, line.kind); }
          let name = c.name; for (let n = 2; (S.curricula || []).some(x => x.name === name); n++) name = `${c.name} ${n}`;
          const id = api.saveCurriculum({ ...c, name, dept_id: Number(dId) || 0 });
          return { id, name, dept_id: Number(dId) || 0, years: c.years, lessons: c.lessons.length };
        });
      } catch (e) { const b = JSON.parse(backup); S.curricula = b.curricula; S.depts = b.depts; save(); throw e; }
    },
    // 목차 붙여 넣기 등: 한 해(year) 분량의 과를 통째로 바꾼다
    setCurriculumYear(id, year, rows) {
      const c = api.curriculum(id); if (!c) throw new ValidationError('교재를 찾을 수 없습니다.'); if (!rows.length) throw new ValidationError('넣을 과가 없어요.');
      return api.saveCurriculum({ ...c, lessons: [...c.lessons.filter(l => l.year !== year), ...rows.map(r => ({ ...r, year }))] });
    },
    // 교재 파일(JSON): 교회 안에서 교재 목차를 나눠 쓰기. 형식이 맞지 않으면 아무것도 바꾸지 않는다.
    importCurriculum(obj) {
      if (!obj || obj.type !== 'mokhoe-curriculum' || !Array.isArray(obj.lessons)) throw new ValidationError('포네 교재 파일이 아니에요.');
      return api.saveCurriculum({ name: obj.name, publisher: obj.publisher, dept_id: 0, years: obj.years, lessons: obj.lessons, note: obj.note, source: obj.source });
    },
    exportCurriculum(id) { const c = api.curriculum(id); if (!c) throw new ValidationError('교재를 찾을 수 없습니다.'); return { type: 'mokhoe-curriculum', version: 1, name: c.name, publisher: c.publisher, years: c.years, note: c.note, source: c.source, lessons: c.lessons }; },
    deleteCurriculum(id) { S.curricula = (S.curricula || []).filter(c => c.id !== id); save(); }, // 이미 배치한 예배의 공과 내용은 그대로 남는다
    // 연간 배치: year(몇 년차)의 과를 start~until 주일예배에 차례로 넣는다.
    // 그 주일에 특별예배만 있으면 넘어가고(다음 주로 밀림), ‘공과 쉼’으로 표시한 주일도 넘어간다.
    applyCurriculum(o) {
      const c = api.curriculum(Number(o.cid)); if (!c) throw new ValidationError('교재를 찾을 수 없습니다.');
      const deptId = Number(o.dept_id); if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.'); const year = Number(o.year) || 1;
      reqDate(o.start, '시작 주일'); reqDate(o.until, '마지막 날짜'); if (o.until < o.start) throw new ValidationError('마지막 날짜가 시작보다 앞서요.');
      const lessons = c.lessons.filter(l => l.year === year).sort((a, b) => a.no - b.no); if (!lessons.length) throw new ValidationError(`${year}년차에 과가 없어요. 교재에서 과를 먼저 만들어 주세요.`);
      const pick = (PICK_PRESETS[o.pick] || PICK_PRESETS.basic).pick; const dates = sundaysBetween(o.start, o.until); if (!dates.length) throw new ValidationError('그 기간에 주일이 없어요.');
      const tpl = S.services.filter(s => s.dept_id === deptId && s.kind === 'regular').sort((a, b) => b.date.localeCompare(a.date))[0] || {};
      const r = { assigned: 0, created: 0, special: 0, hold: 0, missing: 0, fifth: 0, leftover: 0, first: null, last: null }; let i = 0;
      for (const d of dates) {
        if (i >= lessons.length) break;
        if (o.skip5 === 'yes' && Number(d.slice(8)) > 28) { r.fifth++; continue; } // 매달 다섯째 주일은 복습·특별 프로그램으로 비운다
        let reg = S.services.find(s => s.dept_id === deptId && s.date === d && s.kind === 'regular');
        if (!reg) {
          if (S.services.some(s => s.dept_id === deptId && s.date === d)) { r.special++; continue; }
          if (o.create !== 'yes') { r.missing++; continue; }
          reg = { id: nid(), dept_id: deptId, title: tpl.title || '주일예배', date: d, time: tpl.time || '', place: tpl.place || '', scripture: '', sermon_title: '', leader: tpl.leader || '', order_text: tpl.order_text || '', kind: 'regular' }; S.services.push(reg); r.created++;
        }
        if (reg.lesson_hold) { r.hold++; continue; }
        unfill(reg); reg.lesson = { cid: c.id, cname: c.name, year, years: c.years, no: lessons[i].no, ...cleanLesson(lessons[i]), pick: pick.slice(), fill: o.fill === 'yes' };
        fill(reg); i++; r.assigned++; r.first = r.first || d; r.last = d;
      }
      r.leftover = lessons.length - i; save(); return r;
    },
    // 통째로 넣기: 교재 여러 개를 한 번에 만들고(같은 이름·출판사 교재가 있으면 과를 새 것으로 바꿈) 부서마다 연간 배치한다.
    // plan[i] = { dept_id(0이면 교재만 넣기), year, skip5 }. 하나라도 실패하면 아무것도 바꾸지 않는다.
    installCurricula(items, o = {}) {
      const plan = o.plan || []; const used = new Set();
      items.forEach((c, i) => { const p = plan[i] || {}; const dId = Number(p.dept_id) || 0; if (!dId || p.skip) return;
        if (!dept(dId)) throw new ValidationError('부서를 선택하세요.');
        if (used.has(dId)) throw new ValidationError(`‘${(dept(dId) || {}).name}’에 교재 두 개를 같은 기간에 배치할 수 없어요. 하나는 ‘배치 안 함’으로 바꾸세요.`); used.add(dId);
        if (Number(p.year) > Number(c.years)) throw new ValidationError(`‘${c.name}’에는 ${p.year}년차가 없어요.`); });
      const backup = JSON.stringify({ curricula: S.curricula || [], services: S.services });
      try {
        return items.map((c, i) => { const p = plan[i] || {}; if (p.skip) return null; const dId = Number(p.dept_id) || 0;
          const same = (S.curricula || []).find(x => x.name === String(c.name).trim().slice(0, 60) && x.publisher === String(c.publisher || '').trim().slice(0, 60));
          const id = api.saveCurriculum({ ...(same || {}), name: c.name, publisher: c.publisher, dept_id: dId || (same ? same.dept_id : 0), years: c.years, lessons: c.lessons, note: c.note, source: c.source });
          const out = { id, name: (api.curriculum(id) || {}).name, replaced: !!same, dept_id: dId, year: Number(p.year) || 1 };
          if (dId) Object.assign(out, api.applyCurriculum({ cid: id, dept_id: dId, year: out.year, start: o.start, until: o.until, pick: o.pick || 'basic', create: o.create || 'yes', fill: o.fill || 'yes', skip5: p.skip5 || 'no' }));
          return out; }).filter(Boolean);
      } catch (e) { const b = JSON.parse(backup); S.curricula = b.curricula; S.services = b.services; save(); throw e; }
    },
    // 이 주일에 다른 예배·행사가 들어와서 공과를 쉰다: 이 주일의 공과부터 뒤로 한 주씩 민다(교체하지 않음).
    // 밀리는 범위는 공과가 이어진 주일까지이고, 비어 있는 첫 주일(없으면 새로 만든 다음 주일)이 마지막 공과를 받는다.
    shiftLesson(serviceId) {
      const s = api.service(serviceId); if (!s || !s.lesson) throw new ValidationError('이 예배에 배치된 공과가 없어요.');
      const slots = S.services.filter(x => x.dept_id === s.dept_id && x.kind === 'regular' && x.date > s.date && !x.lesson_hold).sort((a, b) => a.date.localeCompare(b.date));
      const chain = []; let gap = null; for (const x of slots) { if (x.lesson) chain.push(x); else { gap = x; break; } }
      if (!gap) { // 마지막 공과를 받을 주일예배를 새로 만든다
        let d = addDays((chain[chain.length - 1] || s).date, 7); d = addDays(d, (7 - new Date(d + 'T00:00:00Z').getUTCDay()) % 7);
        while (S.services.some(x => x.dept_id === s.dept_id && x.date === d && x.kind === 'regular')) d = addDays(d, 7);
        gap = { id: nid(), dept_id: s.dept_id, title: s.title, date: d, time: s.time || '', place: s.place || '', scripture: '', sermon_title: '', leader: s.leader || '', order_text: s.order_text || '', kind: 'regular' }; S.services.push(gap);
      }
      const from = [s, ...chain], to = [...chain, gap]; const payloads = from.map(x => x.lesson);
      from.forEach(unfill); to.forEach(unfill); s.lesson = null; s.lesson_hold = true;
      to.forEach((x, k) => { x.lesson = payloads[k]; fill(x); }); save(); return { moved: payloads.length, until: gap.date };
    },
    // ‘공과 쉼’을 풀고 뒤의 공과를 한 주씩 당겨 온다(밀기의 반대)
    pullLesson(serviceId) {
      const s = api.service(serviceId); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.'); if (s.lesson) throw new ValidationError('이미 공과가 있어요.');
      s.lesson_hold = false;
      const chain = []; for (const x of S.services.filter(x => x.dept_id === s.dept_id && x.kind === 'regular' && x.date > s.date && !x.lesson_hold).sort((a, b) => a.date.localeCompare(b.date))) { if (x.lesson) chain.push(x); else break; }
      if (chain.length) { const payloads = chain.map(x => x.lesson); const to = [s, ...chain.slice(0, -1)]; chain.forEach(unfill); to.forEach((x, k) => { x.lesson = payloads[k]; fill(x); }); chain[chain.length - 1].lesson = null; }
      save(); return chain.length;
    },
    // 주마다 필요한 항목만: 내용 고치기와 ‘이 주에 쓸 항목’ 고르기. 공과가 없던 주일에도 직접 넣을 수 있다.
    setServiceLesson(serviceId, l, pick) {
      const s = api.service(serviceId); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.'); const p = (pick || []).filter(k => LESSON_KEYS.includes(k));
      const v = cleanLesson(l); if (!LESSON_KEYS.some(k => v[k])) throw new ValidationError('한 칸 이상 적어 주세요.');
      unfill(s); s.lesson = { cid: 0, cname: '직접 입력', year: 1, years: 1, no: 0, ...(s.lesson || {}), ...v, pick: p.length ? p : ['title'] }; s.lesson_hold = false; fill(s); save();
    },
    clearServiceLesson(serviceId) { const s = api.service(serviceId); if (!s) return; unfill(s); s.lesson = null; save(); },
    // 공과 배치 현황에서 고른 주일의 공과(또는 ‘공과 쉼’ 표시)를 한꺼번에 뺀다. 뒤의 공과는 움직이지 않고 예배 자체는 지우지 않는다.
    clearServiceLessons(ids) {
      let n = 0; for (const id of new Set(ids || [])) { const s = api.service(Number(id)); if (!s || !(s.lesson || s.lesson_hold)) continue; if (s.lesson) unfill(s); s.lesson = null; s.lesson_hold = false; n++; }
      if (n) save(); return n;
    },
    // ----- 공과 일괄 배치 · 건너뛰기 · 미루기 (계산은 lessonbulk.js, 여기서는 읽고 저장만) -----
    lessonCtx(deptId) {
      return { today: today(), services: S.services.filter(x => x.dept_id === deptId).map(x => ({ id: x.id, date: x.date, kind: x.kind, title: x.title, lesson: x.lesson || null, hold: !!x.lesson_hold })),
        events: S.events.filter(e => e.dept_id === deptId && e.status !== 'cancelled').map(e => ({ title: e.title, start: e.start_date, end: e.end_date })) };
    },
    // 미리보기 이후 같은 계획을 다른 사람이 고쳤는지 알아보는 표시(그 부서의 이 날짜 이후 예배 상태를 한 줄로)
    lessonSig(deptId, from) {
      return JSON.stringify(S.services.filter(x => x.dept_id === deptId && x.date >= from).sort((a, b) => a.id - b.id).map(x => [x.id, x.date, x.kind, x.lesson_hold ? 1 : 0, x.lesson ? [x.lesson.cid, x.lesson.year, x.lesson.no, x.lesson.title] : 0]));
    },
    bulkLessonPreview(o) {
      const deptId = Number(o.dept_id); if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.');
      const dates = [...new Set(o.dates || [])].sort(); const from = dates[0] || today();
      const plan = planBulk(api.lessonCtx(deptId), o); plan.sig = api.lessonSig(deptId, from); plan.from = from; return plan;
    },
    applyBulkLessons(o, sig) {
      const deptId = Number(o.dept_id); const c = api.curriculum(Number(o.cid)); if (!c) throw new ValidationError('교재를 찾을 수 없습니다.');
      const plan = api.bulkLessonPreview(o);
      if (sig !== plan.sig) throw new ValidationError('미리본 뒤에 예배 계획이 바뀌었어요. 최신 내용으로 다시 확인해 주세요.');
      if (!plan.assigned) throw new ValidationError('적용할 공과가 없어요.');
      const pick = (PICK_PRESETS[o.pick] || PICK_PRESETS.basic).pick; const year = Number(o.year) || 1;
      const tpl = S.services.filter(s => s.dept_id === deptId && s.kind === 'regular').sort((a, b) => b.date.localeCompare(a.date))[0] || {};
      const backup = JSON.stringify(S.services); let created = 0;
      try {
        for (const r of plan.rows) { if (!r.write) continue;
          let reg = S.services.find(s => s.dept_id === deptId && s.date === r.date && s.kind === 'regular');
          if (!reg) { reg = { id: nid(), dept_id: deptId, title: tpl.title || '주일예배', date: r.date, time: tpl.time || '', place: tpl.place || '', scripture: '', sermon_title: '', leader: tpl.leader || '', order_text: tpl.order_text || '', kind: 'regular' }; S.services.push(reg); created++; }
          unfill(reg); reg.lesson_hold = false;
          if (r.lesson.custom != null) reg.lesson = { cid: 0, cname: '특별 공과', year: 1, years: 1, no: 0, ...cleanLesson({ title: r.lesson.custom }), pick: ['title'], fill: false };
          else { const l = r.lesson.ref; reg.lesson = { cid: c.id, cname: c.name, year, years: c.years, no: l.no, ...cleanLesson(l), pick: pick.slice(), fill: o.fill !== 'no' }; fill(reg); }
        }
        save(); return { assigned: plan.assigned, created, unusedLessons: plan.unusedLessons.length, noLessonDates: plan.noLessonDates.length };
      } catch (e) { S.services = JSON.parse(backup); throw e; }
    },
    // 이번 회차 건너뛰기: 이 날짜의 공과만 풀고 뒤의 공과는 그대로 둔다
    skipLesson(serviceId) {
      const s = api.service(serviceId); if (!s || !s.lesson) throw new ValidationError('이 예배에 배치된 공과가 없어요.');
      if (s.date < today()) throw new ValidationError('이미 진행한 공과는 건너뛸 수 없어요.');
      unfill(s); s.lesson = null; save(); return s.date;
    },
    postponePreview(serviceId) {
      const s = api.service(serviceId); if (!s) throw new ValidationError('예배를 찾을 수 없습니다.');
      const p = planPostpone(api.lessonCtx(s.dept_id), serviceId); if (p.error) throw new ValidationError(p.error); p.sig = api.lessonSig(s.dept_id, s.date); return p;
    },
    // 다음 예배로 미루기: 이번 회차부터 뒤의 일반 공과를 순서대로 다시 놓는다(이번 예배는 ‘공과 쉼’). 하나라도 어긋나면 아무것도 바꾸지 않는다.
    postponeLesson(serviceId, sig) {
      const p = api.postponePreview(serviceId); const s = p.source;
      if (sig !== p.sig) throw new ValidationError('미리본 뒤에 예배 계획이 바뀌었어요. 최신 내용으로 다시 확인해 주세요.');
      const real = api.service(serviceId); const backup = JSON.stringify(S.services);
      try {
        const payload = new Map(p.changes.map(c => [c.serviceId, c.lesson])); const all = p.changes.map(c => api.service(c.serviceId));
        all.forEach(unfill); for (const x of all) x.lesson = null; real.lesson_hold = true;
        for (const c of p.changes) {
          let tgt = c.toId ? api.service(c.toId) : null;
          if (!tgt) { tgt = { id: nid(), dept_id: real.dept_id, title: real.title, date: c.to, time: real.time || '', place: real.place || '', scripture: '', sermon_title: '', leader: real.leader || '', order_text: real.order_text || '', kind: 'regular' }; S.services.push(tgt); }
          tgt.lesson = payload.get(c.serviceId); tgt.lesson_hold = false; fill(tgt);
        }
        save(); return { moved: p.changes.length, until: p.lastChange.to, created: p.created.length };
      } catch (e) { S.services = JSON.parse(backup); throw e; }
    },
    // 예배 목록에서 공과 배치 현황 보기
    lessonPlan(deptId, from, to) { return S.services.filter(s => s.dept_id === deptId && s.date >= from && s.date <= to && (s.lesson || s.lesson_hold)).sort((a, b) => a.date.localeCompare(b.date)); },

    // ----- 연말 부서 보고서: 한 부서의 한 해를 모은다(모두 입력된 기록에서 계산) -----
    annualReport(deptId, year, t = today()) {
      const d = dept(deptId); if (!d) throw new ValidationError('부서를 선택하세요.'); const Y = String(year);
      const inYear = s => String(s || '').startsWith(Y);
      // 출석: 정기예배 중 출석을 기록한 회차만 평균에 넣는다
      const regular = S.services.filter(s => s.dept_id === deptId && s.kind === 'regular' && inYear(s.date)).sort((a, b) => a.date.localeCompare(b.date));
      const special = S.services.filter(s => s.dept_id === deptId && s.kind !== 'regular' && inYear(s.date)).length;
      const rec = regular.map(s => ({ s, c: api.attendanceCount(s.id) })).filter(x => x.c.recorded > 0).map(x => ({ date: x.s.date, present: x.c.present }));
      const avg = arr => arr.length ? Math.round(arr.reduce((a, x) => a + x.present, 0) / arr.length * 10) / 10 : null;
      const months = Array.from({ length: 12 }, (_, i) => { const mm = String(i + 1).padStart(2, '0'); const r = rec.filter(x => x.date.slice(5, 7) === mm); return { month: i + 1, count: r.length, avg: avg(r) }; });
      const top = rec.reduce((m, x) => (!m || x.present > m.present ? x : m), null), low = rec.reduce((m, x) => (!m || x.present < m.present ? x : m), null);
      // 올해 처음 출석한 사람: 이 부서 예배에서 처음 ‘출석’으로 기록된 날이 올해인 사람
      const svcDate = new Map(S.services.filter(s => s.dept_id === deptId).map(s => [s.id, s.date])); const first = new Map();
      for (const a of S.attendance) { const dt = svcDate.get(a.service_id); if (!dt || !a.present) continue; if (!first.has(a.person_id) || dt < first.get(a.person_id)) first.set(a.person_id, dt); }
      const newcomers = [...first.entries()].filter(([, dt]) => inYear(dt)).length;
      const active = S.people.filter(p => p.dept_id === deptId && p.status === 'active'); const byKind = k => active.filter(p => p.kind === k).length;
      // 행사
      const events = S.events.filter(e => e.dept_id === deptId && inYear(e.start_date)).sort((a, b) => a.start_date.localeCompare(b.start_date)).map(e => ({ e, s: api.eventSummary(e.id) }));
      // 심방·돌봄
      const vis = (S.visits || []).filter(v => inYear(v.date) && (person(v.person_id) || {}).dept_id === deptId); const byType = {}; vis.forEach(v => (byType[v.type] = (byType[v.type] || 0) + 1));
      // 회계
      const money = api.deptSummary(deptId, year); const monthly = api.monthly(deptId, year);
      const spentBy = {}; api.transactions({ deptId, year }).filter(x => x.kind === 'expense').forEach(x => { const c = x.category || '(항목 없음)'; spentBy[c] = (spentBy[c] || 0) + x.amount; });
      // 내년 초안: 올해 한 행사는 52주 뒤 같은 요일로, 예산은 올해 지출(만 원 단위 올림)과 올해 예산 중 큰 값
      const next = String(year + 1); const shift = s => new Date(Date.parse(s + 'T00:00:00Z') + 364 * 864e5).toISOString().slice(0, 10);
      const draftEvents = events.filter(({ e }) => e.status !== 'cancelled').map(({ e }) => ({ title: e.title.replace(new RegExp(Y, 'g'), next), type: e.type, date: shift(e.start_date), change: (e.retro && e.retro.change) || '' }));
      const cats = new Set([...money.byCategory.map(c => c.category), ...Object.keys(spentBy)]);
      const draftBudget = [...cats].map(c => { const b = (money.byCategory.find(x => x.category === c) || {}).budget || 0; const sp = spentBy[c] || 0; return { category: c, budget: b, spent: sp, suggest: Math.max(b, Math.ceil(sp / 10000) * 10000) }; }).sort((a, b) => b.suggest - a.suggest);
      const p = api.plan(deptId, year);
      return { dept: d, year, asOf: t, partial: t < `${Y}-12-31`, goal: p.goal, review: p.review || '', themes: p.themes || {}, nextGoal: api.plan(deptId, year + 1).goal,
        attendance: { held: regular.length, recorded: rec.length, avg: avg(rec), top, low, months, special },
        people: { active: active.length, child: byKind('child'), teen: byKind('teen'), youth: byKind('youth'), adult: byKind('adult'), teacher: byKind('teacher'), volunteer: byKind('volunteer'), newcomers },
        events, visits: { count: vis.length, people: new Set(vis.map(v => v.person_id)).size, byType },
        money, monthly, draft: { events: draftEvents, budget: draftBudget, total: draftBudget.reduce((a, x) => a + x.suggest, 0) } };
    },
    saveReview(deptId, year, text) { if (!dept(deptId)) throw new ValidationError('부서를 선택하세요.'); const k = `${deptId}-${year}`; const p = S.plans[k] || { goal: '', themes: {} }; S.plans[k] = { ...p, review: String(text || '').slice(0, 3000) }; save(); },
    // ----- 연간·절기 계획 -----
    plan(deptId, year) { const k = `${deptId}-${year}`; return S.plans[k] || { goal: '', themes: {} }; },
    savePlan(deptId, year, goal, themes) { const k = `${deptId}-${year}`; S.plans[k] = { ...(S.plans[k] || {}), goal: goal || '', themes: themes || {} }; save(); },
    seasons(deptId, year) { return S.seasons.filter(s => (!deptId || s.dept_id === deptId) && s.year === year).sort((a, b) => (a.start || '').localeCompare(b.start || '')); },
    saveSeason(s) {
      const rec = { dept_id: Number(s.dept_id), year: Number(s.year), name: reqText(s.name, '절기명'), start: s.start ? reqDate(s.start, '시작일') : null, end: s.end ? reqDate(s.end, '종료일') : null, theme: s.theme || '', scripture: s.scripture || '', plan: s.plan || '' };
      if (s.id) Object.assign(S.seasons.find(x => x.id === s.id), rec); else S.seasons.push({ id: nid(), ...rec }); save();
    },
    deleteSeason(id) { S.seasons = S.seasons.filter(s => s.id !== id); save(); },

    // ----- 수정·삭제 보강 -----
    // 상세 정보(연락처·주소·보호자·건강 메모 등): 빈 칸은 지운다
    setPersonInfo(id, info) { const x = person(id); if (!x) throw new ValidationError('사람을 찾을 수 없습니다.'); const v = cleanInfo(info, m => { throw new ValidationError(m); }); if (Object.keys(v).length) x.info = v; else delete x.info; if (v.birth && !x.birth_year) x.birth_year = Number(v.birth.slice(0, 4)); save(); return v; },
    updatePerson(id, p) {
      const x = person(id); if (!x) throw new ValidationError('사람을 찾을 수 없습니다.');
      x.name = reqText(p.name, '이름'); x.kind = ['child', 'teen', 'youth', 'adult', 'teacher', 'volunteer'].includes(p.kind) ? p.kind : x.kind;
      x.birth_year = p.birth_year ? Number(p.birth_year) : null; x.class_name = p.class_name || ''; if (p.dept_id) x.dept_id = Number(p.dept_id); save();
    },
    deleteServices(ids) { const list = [...new Set((ids || []).map(Number))].filter(id => S.services.some(s => s.id === id)); for (const id of list) api.deleteService(id); return list.length; },
    deleteService(id) { S.attendance = S.attendance.filter(a => a.service_id !== id); S.growth = (S.growth || []).filter(g => g.service_id !== id); S.services = S.services.filter(s => s.id !== id); for (const o of [...(S.orders || []), ...(S.sermons || [])]) if (o.service_id === id) o.service_id = null; save(); },
    updateTransaction(id, t) {
      const x = S.transactions.find(v => v.id === id); if (!x || x.voided) throw new ValidationError('수정할 수 없는 거래입니다.');
      const old = { ...x }; const id0 = x.id;
      S.transactions = S.transactions.filter(v => v.id !== id); // 검증을 새 거래 추가 로직에 맡기고, 실패하면 원래대로 되돌린다
      try { const nid2 = api.addTransaction(t); const n = S.transactions.find(v => v.id === nid2); n.id = id0; S.nextId--; save(); }
      catch (e) { S.transactions.push(old); throw e; }
    },

    // ----- 예시(템플릿) -----
    // 행사 예시 적용: 준비 업무(마감일은 행사 시작일 기준)와 준비물을 추가. 같은 이름은 건너뛰어 중복되지 않는다.
    applyEventTemplate(eventId, key) {
      const tpl = EVENT_TEMPLATES[key]; const e = ev(eventId); if (!tpl || !e) throw new ValidationError('예시를 찾을 수 없습니다.');
      let tasks = 0, supplies = 0;
      for (const t of tpl.tasks) if (!S.tasks.some(x => x.event_id === eventId && x.title === t.title)) { S.tasks.push({ id: nid(), event_id: eventId, title: t.title, due: eventTaskDue(e.start_date, t.offset), assignee: t.assignee || '', status: 'todo' }); tasks++; }
      S.supplies = S.supplies || [];
      for (const n of tpl.supplies) if (!S.supplies.some(x => x.event_id === eventId && x.name === n)) { S.supplies.push({ id: nid(), event_id: eventId, name: n, done: false }); supplies++; }
      save(); return { tasks, supplies };
    },
    // 진행 가이드의 준비 일정을 준비 업무로 추가(같은 이름은 건너뜀). items: [{title, offset|null}]
    applyGuidePrep(eventId, items) {
      const e = ev(eventId); if (!e || !Array.isArray(items)) throw new ValidationError('행사를 찾을 수 없습니다.');
      let n = 0; for (const it of items.slice(0, 30)) { const title = String((it && it.title) || '').trim().slice(0, 120); if (!title || S.tasks.some(x => x.event_id === eventId && x.title === title)) continue;
        S.tasks.push({ id: nid(), event_id: eventId, title, due: Number.isInteger(it.offset) ? eventTaskDue(e.start_date, it.offset) : '', assignee: '', status: 'todo' }); n++; }
      save(); return n;
    },
    loadSeasonTemplate(deptId, year) {
      let n = 0; for (const s of seasonTemplates(year)) if (!S.seasons.some(x => x.dept_id === deptId && x.year === year && x.name === s.name)) { S.seasons.push({ id: nid(), dept_id: deptId, year, ...s }); n++; }
      save(); return n;
    },
    loadMonthThemes(deptId, year) { // 비어 있는 달만 채운다
      const p = api.plan(deptId, year); const themes = { ...p.themes }; let n = 0;
      MONTH_THEMES.forEach((t, i) => { if (!themes[i + 1]) { themes[i + 1] = t; n++; } });
      S.plans[`${deptId}-${year}`] = { ...p, goal: p.goal, themes }; save(); return n;
    },
    // 홈의 시작 체크리스트: 데이터에서 자동으로 완료 여부를 계산
    guideProgress() {
      const done = {
        people: S.people.length > 0, plan: Object.values(S.plans).some(p => p.goal || Object.keys(p.themes || {}).length), event: S.events.length > 0, service: S.services.length > 0,
        attendance: S.attendance.length > 0, budget: S.budgets.length > 0, backup: !!S.lastExport,
      };
      return done;
    },
  };
  return api;
}
