import { createStore, kstToday, RETRO_FIELDS, ValidationError } from './store.js';
import { EVENT_TEMPLATES, SERVICE_TEMPLATES, BUDGET_SUGGESTIONS, GUIDE_STEPS, TIPS, GLOSSARY, FAQ, churchInfo, churchLabel, churchYear, REPEAT_RULES, VISIT_TYPES, ASSET_CATEGORIES, ASSET_STATUS, eventNotice, serviceNotice, weekNotice } from './templates.js';
import { toCsv, parseTable, decodeText } from './csv.js';
import { IC } from './icons.js';
import * as FC from './fonts-catalog.js';
// 글꼴 선택(MB12.15): 본문·제목 글꼴을 따로 고른다. 내장 글꼴(모두 SIL OFL 1.1)은 고른 것의 CSS만 그때 불러오고, 글자 조각 단위로 받는다.
const fontPref = k => { try { return localStorage.getItem(k); } catch { return null; } };
const loadFontCss = f => { if (!f || !f.css || document.querySelector(`link[data-font="${f.id}"]`)) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f.css; l.dataset.font = f.id; document.head.appendChild(l); };
function applyFonts() { const b = FC.byId(fontPref('ms:fontBody')) || FC.byId(FC.DEFAULT_BODY), h = FC.byId(fontPref('ms:fontHead')) || FC.byId(FC.DEFAULT_HEAD); loadFontCss(b); loadFontCss(h); const r = document.documentElement.style; r.setProperty('--sans', b.stack); r.setProperty('--serif', h.stack); return { b, h }; }
applyFonts();
applyTheme();
// 입력칸 도움말: 안전에 필요한 것은 늘 보이고, 나머지는 ‘자세한 설명 보기’에서
function hintClass(t) { return /되돌릴 수 없|삭제|사라|주의|저장되지 않|개인정보|비밀번호|민감|연락처/.test(String(t)) ? 'hint' : 'hint help'; }
const detailOn = () => { try { return localStorage.getItem('ms:detail') === '1'; } catch { return false; } };
const applyDetail = on => document.body.classList.toggle('detail', on);
applyDetail(detailOn());
document.addEventListener('change', e => { const c = e.target.closest && e.target.closest('[data-detail]'); if (!c) return; try { localStorage.setItem('ms:detail', c.checked ? '1' : '0'); } catch { /* 저장 불가여도 이번 화면에는 적용 */ } applyDetail(c.checked); });
document.addEventListener('toggle', e => { if ((e.target.id === 'font-all' || e.target.matches('.fontpick')) && e.target.open) FC.FONTS.forEach(loadFontCss); }, true); // 미리보기를 열 때만 모든 글꼴 CSS를 불러온다
function fontSection() {
  const { b, h } = applyFonts(); const emb = FC.FONTS.filter(f => f.license); const sample = f => `<span class="fp-name" style="font-family:${esc(f.stack)}">${esc(f.name)}</span><span class="fp-sample" style="font-family:${esc(f.stack)}">가나다 ABC 123</span>`;
  const pick = (kind, label, cur) => `<div class="fontfield"><span class="fp-label">${label}</span><details class="fontpick" ${kind === 'body' ? 'data-font-sel="body"' : 'data-font-sel="head"'}><summary id="font-${kind}">${sample(cur)}</summary><div class="fp-list">${FC.GROUPS.map(g => `<div class="fp-group">${g}</div>${FC.FONTS.filter(f => f.group === g).map(f => `<button type="button" class="fp-item${f.id === cur.id ? ' on' : ''}" data-act="fontUse" data-id="${f.id}" data-for="${kind}">${sample(f)}</button>`).join('')}`).join('')}</div></details></div>`;
  [b, h].forEach(loadFontCss);
  return `<h2>글꼴</h2><div class="box pad"><p class="help mute small">내장 글꼴 ${emb.length}종은 모두 <b>SIL Open Font License 1.1</b>로 공개된 무료 글꼴이라 비영리·영리 목적 모두 쓸 수 있어요. 고른 글꼴은 <b>이 기기의 이 브라우저(앱)</b>에만 적용되고, 글꼴 파일은 사이트가 직접 제공해 외부 서버로 연결하지 않아요.</p>
    <div class="cols">${pick('body', '본문 글꼴', b)}${pick('head', '제목 글꼴', h)}</div>
    <div class="fontprev"><b style="font-family:var(--serif);font-size:1.35rem">주일학교 예배 안내</b><div>가나다라마바사 아자차카타파하 ABC abc 123 · 오늘의 출석 12명, 결석 2명, <b>굵은 글씨</b> 예시입니다.</div></div>
    <div class="row" style="margin:8px 0"><button data-act="fontReset">기본 글꼴로 되돌리기</button><span class="help mute small">손글씨·장식 글꼴은 제목에만 쓰면 읽기 편해요.</span></div>
    <details id="font-all" class="small"><summary><b>모든 글꼴 미리보기 (${FC.FONTS.length}개)</b> — 열면 글꼴을 불러와요</summary><div style="margin-top:8px">${FC.FONTS.map(f => `<div class="row fontrow"><span class="fname">${esc(f.name)}<br><span class="mute small">${f.group} · ${f.license ? 'SIL OFL 1.1' : '시스템 글꼴'}</span></span><span class="sp fsample" style="font-family:${esc(f.stack)}">주일학교 예배 안내 가나다라 ABC 123</span><button class="sm" data-act="fontUse" data-id="${f.id}" data-for="body">본문</button><button class="sm" data-act="fontUse" data-id="${f.id}" data-for="head">제목</button></div>`).join('')}</div></details>
    <details class="small" style="margin-top:8px"><summary>내장 글꼴 라이선스 전문 (${emb.length}종)</summary><p>${emb.map(f => f.id === 'pretendard' ? '<a href="fonts/pretendard/LICENSE.txt" target="_blank" rel="noopener">프리텐다드</a>' : `<a href="fonts/kr/${f.id}/LICENSE.txt" target="_blank" rel="noopener">${esc(f.name)}</a>`).join(' · ')}<br>글꼴 파일은 Fontsource(npm) 배포본(원본: Google Fonts)을 수정 없이 한글·영문 조각만 골라 사용합니다. 글꼴 파일을 따로 판매하거나 이름을 바꿔 배포하면 안 되고, 라이선스 전문과 함께 배포해야 합니다.</p></details></div>`;
}
import { visiblePeople, inClass, scopeText, syncAttendanceFilter } from './attsearch.js';
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 저장소 사용 불가 */ } };

import { makeOverview } from './overview-view.js';
import { makeHome } from './home-view.js';
import { NAV_GROUPS, NAV_LABEL, NAV_ICON, TABS, baseOf, tabOf } from './nav.js';
import { saveLabel, isBusy } from './savestate.js';
import { attendanceSummary, similarServices, serviceStatus } from './dashboard.js';
import { consoleView } from './console-admin.js';
import { initAuth, accountApi, openLoginPreview, receiptApi, imageApi, desktopCred, deviceLabel, communityApi, churchApi, teacherApi } from './auth.js';
import { makeTeacher } from './teacher-view.js';
import { makeChurch } from './church-view.js';
import { makeCommunity } from './community.js';
import { HANDOVER_STEPS, HANDOVER_FIELDS, HANDOVER_META, HANDOVER_MAX } from './handover.js';
import { INFO_FIELDS, telHref, smsHref, mainPhone, maskPhone, birthdayIn, ageFromYear, yearFromAge, cleanInfo } from './people.js';
import { familyMessage, briefingText } from './weekly.js';
import { ADMIN_CATS, ADMIN_FORMS, formByKey, formBlocks, blocksText, docHtml, docValues, viewFields, amountCheck, statusOf, STATUS_NAMES } from './admin.js';
import { buildHwpx, HWPX_BASE_FILES } from './hwpx.js';
import { orderTimes, orderTotal, parseOrderText } from './order.js';
import * as WS from './worship.js';

import { makeSermonUI } from './sermon-view.js';
import { offlineEnabled, setOfflineEnabled, readCopy } from './offline.js';
import { desktopFile, STORAGE_KEY, MIGRATE_KEY } from './localfile.js';

import { makeReceiptStore, compressImage } from './receipts.js';
import { parsePlanLines, guessScheduleType } from './planparse.js';
import { makeResources } from './res-portal.js';
import { RESOURCES } from './resources.js';
import { applyTheme, setTheme, themeSection, EVENT_COLORS, evCls } from './theme.js';
import { parsePeopleLines, parseBudgetLines, parseTxLines, parseAssetLines, parseThemeLines, parseServiceLines } from './pdfparsers.js';
import { emptyImgFor, bannerFor } from './images.js';
import { GUIDES, GUIDE_CHECKED, guideKeyFor, guideTasks } from './guides.js';
import { VERSION, CHANGELOG, DESKTOP } from './version.js';
import { DEPT_KINDS, NEWCOMER_STEPS, AWAY_REASONS, AWAY_EVERY, EXAM_TYPE, MAX_CHECKS, KIND_INFO, PRESET_DEPTS, personKindOf, starterKeyOf, sermonKeyOf, SELF_CONTACT, DEPT_MAX } from './ministry.js';
import { STATUS, dayInfo, addDays } from './lessonbulk.js';
import { CURRICULUM_PRESETS, PICK_PRESETS, LESSON_FIELDS, parseLessonText, lessonLabel, bundleItems, guessCurriculumDept } from './curriculum.js';
import { GOSPEL_LINES, GOSPEL_VOLUMES, GOSPEL_HOME, GOSPEL_CHECKED, gospelDept, gospelSources } from './gospel.js';
import { enhanceDates, ganttChart, lineChart } from './ui.js';
import { isStandalone, canPromptInstall, promptInstall, fetchLatestVersion, watchUpdates, desktopVersion, cmpSemver, installGuideHtml } from './install.js';
import { kstNow, startReminders, snoozeTodo, notifyPermission, askNotifyPermission, desktopNotify } from './reminders.js';
// 오래 켜 둔 창이 옛 버전에 머물지 않게, 새 버전이 올라오면 알려 준다.
function showUpdateBar(v) { if (document.getElementById('update-bar')) return; const b = document.createElement('div'); b.id = 'update-bar'; b.className = 'update-bar noprint'; b.setAttribute('role', 'status'); b.innerHTML = `새 버전 <b>${esc(v)}</b>이 나왔어요. <button class="sm pri" id="update-go">새로 고침</button> <button class="sm ghost" id="update-x" aria-label="닫기">✕</button>`; document.body.appendChild(b); b.querySelector('#update-go').onclick = () => location.reload(); b.querySelector('#update-x').onclick = () => b.remove(); }
const A = await initAuth(); // 로그인 서버가 있으면 로그인 후 '내' 데이터를 불러오고, 없으면 이 브라우저(localStorage)에 저장
let store;
try { store = createStore(A.storage); }
catch { // 저장소를 쓸 수 없는 환경(사생활 보호 모드 등): 이번 방문 동안만 메모리에 보관
  const m = new Map(); store = createStore({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }); window.__memOnly = true;
}
const RCP = makeReceiptStore({ account: A.mode === 'account', api: receiptApi }); // 영수증 사진 저장소(로그인: 서버 / 아니면 이 브라우저)
const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => (Number(n) || 0).toLocaleString('ko-KR') + '원';
const pad = n => String(n).padStart(2, '0');
const today = () => kstToday();
const KIND = { child: '아동', teen: '청소년', youth: '청년', adult: '장년', teacher: '교사', volunteer: '봉사자' };
const DK_CLASS = { kid: 'kid', teen: 'teen', youth: 'yth', toddler: 'toddler', elem: 'elem', adult: 'adult' }; const dk = id => (id === 0 ? 'all' : store.deptKind(id)); const allScope = () => store.depts().map(d => d.name).join('·');
const PST = { applied: '신청', attended: '참석', cancelled: '취소' };

const UI = { dept: 'all', year: Number(today().slice(0, 4)), month: today().slice(0, 7), planTab: 'cal', peopleTab: 'att', calSvc: false, calLes: true, resCat: '', psel: new Set(), asset: { place: '', status: '' }, rep: { month: today().slice(0, 7), rc: false } };
try { UI.dept = localStorage.getItem('ms:dept') || 'all'; } catch { /* 저장소 사용 불가 */ }
const did = () => (UI.dept === 'all' ? null : Number(UI.dept));
// 부서 하나가 필요한 화면(연간 계획·인수인계 등)의 부서. 전체 모드에서는 필터에서 하나만 골랐거나 화면에서 고른 부서
const pickedDept = () => { const f = UI.flt && UI.flt.size === 1 ? [...UI.flt][0] : 0; return did() || (f && store.dept(f) ? f : 0); };
const workDept = () => pickedDept() || (store.dept(UI.focus) ? UI.focus : store.depts()[0].id);
// 새로 등록할 때의 부서: 전체 모드에서는 직접 고르게 비워 둔다
const newDept = () => pickedDept() || '';
const deptSelect = () => (did() ? deptOpts() : [['', '부서를 고르세요'], ...deptOpts()]);
const deptTag = id => { if (id === 0) return '<span class="tag">교회 공통</span>'; const d = store.dept(id); return d ? `<span class="tag ${DK_CLASS[dk(id)] || ''}">${esc(d.name)}</span>` : ''; };
const typeIco = i => `<i class="ti ${i.type}" aria-hidden="true"></i>`; // 종류 표시: 예배=네모, 행사=마름모, 그 밖=동그라미
const isoOrEmpty = v => !v || /^\d{4}-\d{2}-\d{2}$/.test(v); // 날짜 입력칸은 이 모양의 값만 담는다(다른 글은 지워지지 않게 글 칸으로)
const range = (a, b) => (a === b ? a : `${a} ~ ${b}`);
const dow = d => ['일', '월', '화', '수', '목', '금', '토'][new Date(d + 'T00:00:00Z').getUTCDay()];
const md = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}(${dow(d)})`;

function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ''), bad ? 4500 : 2200); }
function guard(fn, ok) { try { const r = fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); return undefined; } }

// ----- 대화상자 -----
function modal(html) { const d = document.createElement('dialog'); d.innerHTML = html; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); const close = d.close.bind(d); d.close = (...a) => { close(...a); d.remove(); }; d.showModal(); return d; } // 닫으면 화면에서 바로 지운다(닫힌 대화상자가 쌓이지 않게)
function fld(f, v) {
  const val = v ?? f.def ?? ''; const req = f.req ? ' required' : '';
  const hint = f.hint ? `<span class="${hintClass(f.hint)}">${esc(f.hint)}</span>` : '';
  if (f.type === 'select') return `<label class="f">${esc(f.label)}<select name="${f.k}"${req}>${f.options.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(val) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>${hint}</label>`;
  if (f.type === 'checkbox') return `<label class="f checkf"><input name="${f.k}" type="checkbox"${val ? ' checked' : ''}> ${esc(f.label)}${hint}</label>`;
  if (f.type === 'textarea') return `<label class="f">${esc(f.label)}<textarea name="${f.k}" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea>${hint}</label>`;
  if (f.type === 'file') return `<label class="f">${esc(f.label)}<input name="${f.k}" type="file" accept="${esc(f.accept || '')}"${f.capture ? ' capture="environment"' : ''}>${hint}</label>`;
  const dl = f.list ? `<datalist id="dl-${f.k}">${f.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '';
  return `<label class="f">${esc(f.label)}${f.req ? ' *' : ''}<input name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}" placeholder="${esc(f.ph || '')}"${f.list ? ` list="dl-${f.k}"` : ''}${req}${f.type === 'number' ? ' min="0" step="1" inputmode="numeric"' : ''}>${dl}${hint}</label>`;
}
// row 값이 같은 칸이 이어지면 한 줄에 나란히 놓는다
function fieldRows(fields, values) {
  const groups = [];
  for (const f of fields) { const g = groups[groups.length - 1]; if (f.row && g && g[0].row === f.row) g.push(f); else groups.push([f]); }
  return groups.map(g => { const h = g.map(f => fld(f, values[f.k])).join(''); return g.length > 1 ? `<div class="frow n${g.length}">${h}</div>` : h; }).join('');
}
function form({ title, fields, values = {}, onSubmit, submit = '저장', intro = '', onOpen }) {
  const d = modal(`<form method="dialog"${fields.length > 10 ? ' class="wide"' : ''}><h3>${esc(title)}</h3>${intro}${fieldRows(fields, values)}<div class="err"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri">${esc(submit)}</button></div></form>`);
  // 적은 것이 있으면 첫 번째 닫기(취소·Esc)는 한 번 더 확인한다
  let warned = false; $('form', d).addEventListener('input', () => { d.dataset.dirty = '1'; warned = false; });
  const leave = e => { if (d.dataset.dirty && !warned) { if (e) e.preventDefault(); warned = true; const el = $('.err', d); el.textContent = '입력한 내용이 있어요. 한 번 더 누르면 저장하지 않고 닫아요.'; return; } d.close(); };
  d.addEventListener('cancel', leave); $('[data-x]', d).onclick = () => leave();
  $('.err', d).setAttribute('role', 'alert');
  $('form', d).onsubmit = async e => { e.preventDefault(); const o = {}; for (const f of fields) { const el = d.querySelector(`[name="${f.k}"]`); o[f.k] = f.type === 'file' ? ((el.files && el.files[0]) || null) : f.type === 'checkbox' ? (el.checked ? '등록' : '') : el.value; } const btn = $('.pri', d); btn.disabled = true; try { await onSubmit(o); d.close(); render(); } catch (err) { btn.disabled = false; $('.err', d).textContent = err.message; } };
  if (onOpen) onOpen(d);
  enhanceDates(d);
  return d;
}
function ask(msg, label = '확인') { return new Promise(r => { const d = modal(`<div class="dlg"><p style="white-space:pre-wrap">${esc(msg)}</p><div class="dlg-foot"><button data-n>취소</button><button class="pri" data-y>${esc(label)}</button></div></div>`); $('[data-n]', d).onclick = () => { r(false); d.close(); }; $('[data-y]', d).onclick = () => { r(true); d.close(); }; d.addEventListener('cancel', () => r(false)); }); }
const deptOpts = () => store.depts().map(d => [d.id, d.name]);
// 명단에 새로 올릴 때 함께 받는 항목(모두 선택). 나중에 이름을 눌러 상세 정보에서 고칠 수 있다.
const BIRTH_FIELD = { k: 'birth', row: 'b', label: '생일', type: 'date', hint: '넣으면 해마다 그날 달력에 생일이 표시돼요.' };
const BAPTISM = ['받지 않음', '유아세례', '세례', '입교'];
// 등록 창과 수정 창이 같이 쓰는 항목. 상세 정보에서 직접 적은 세례 내용은 선택지에 그대로 남긴다.
const personExtra = (info = {}) => [
  BIRTH_FIELD,
  { k: 'phone', row: 'b', label: '아이 전화번호', type: 'tel', ph: '010-0000-0000' },
  { k: 'baptism', row: 'b', label: '세례 여부', type: 'select', options: [['', '확인 안 함'], ...[...BAPTISM, ...(info.baptism && !BAPTISM.includes(info.baptism) ? [info.baptism] : [])].map(x => [x, x])] },
  { k: 'school', row: 'school', label: '학교 이름' },
  { k: 'school_grade', row: 'school', label: '학년' },
  { k: 'school_class', row: 'school', label: '학교 반' },
  { k: 'address', label: '주소' },
  { k: 'guardian', row: 'guard', label: '보호자 이름' },
  { k: 'guardian_phone', row: 'guard', label: '보호자 연락처', type: 'tel', ph: '010-0000-0000' },
  { k: 'church_reg', label: '보호자 교회등록 여부', type: 'checkbox' },
  { k: 'memo', label: '비고', type: 'textarea' },
];
const PERSON_KEYS = personExtra().map(f => f.k);
const newPersonInfo = o => Object.fromEntries(PERSON_KEYS.map(k => [k, o[k]]));
const ageToYear = v => { const y = yearFromAge(v, today()); if (Number.isNaN(y)) throw new Error('나이는 숫자로 적어 주세요(예: 9).'); return y; };

// ----- 오프라인 사용(MB12.24) -----
const offlineOn = () => { try { return offlineEnabled(window.localStorage); } catch { return false; } };
window.addEventListener('offline', () => { if (A.mode === 'account') { paintAcct(); paintBar(); } });
window.addEventListener('online', () => { if (A.mode === 'account') { toast('인터넷에 다시 연결됐어요. 저장하는 중…'); if (A.flushNow) A.flushNow(); paintBar(); } });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { const regSw = () => navigator.serviceWorker.register('sw.js').catch(() => { /* 서비스 워커를 못 써도 앱은 그대로 동작 */ }); if (document.readyState === 'complete') regSw(); else window.addEventListener('load', regSw); }
// ----- 계정·저장 상태 표시 -----
const GUEST = A.mode === 'guest';
const AUTH_BUSY = () => A.mode === 'account' && isBusy(A.status);
const saveInfo = () => saveLabel({ mode: A.mode, reason: A.reason, status: A.mode === 'account' || A.reason === 'file' ? A.status : 'saved', guest: GUEST, memOnly: !!window.__memOnly });
// 어느 화면에서나 보이는 저장 상태(출석부·설교 작업대·순서지 포함). 실패·오프라인이면 눌러서 다시 시도한다.
function paintSave() {
  const el = $('#save-state'); if (!el) return; const s = saveInfo(); el.hidden = false; el.className = `noprint t-${s.tone}`; el.textContent = s.text; el.title = s.title || A.message || ''; el.disabled = !s.retry; if (s.retry) el.dataset.act = 'retrySave'; else delete el.dataset.act;
}
function paintAcct() {
  const el = $('#acct'); if (!el) return;
  if (GUEST) { el.innerHTML = '<div class="acct-box"><div class="acct-u">게스트</div><button class="sm" style="margin-top:6px" data-act="guestLogin">로그인하기</button></div>'; return; }
  if (A.reason === 'file') { el.innerHTML = `<div class="acct-box"><div class="acct-u" title="${esc(A.filePath || '')}">이 컴퓨터에 저장</div><button class="sm" style="margin-top:6px" data-go="#settings">저장 방식</button></div>`; return; }
  if (A.mode !== 'account') { el.innerHTML = `<div class="acct-l mute small">이 브라우저에만 저장됨${A.reason === 'not-configured' ? '<br>로그인 서버 설정 전' : ''}</div>`; return; }
  el.innerHTML = `<div class="acct-box row"><div class="acct-u sp" title="${esc(A.user.email)}">${esc(A.user.name || A.user.email)}</div><button class="sm" data-act="logout">로그아웃</button></div>${A.admin && A.pending ? `<button class="sm pri" style="margin-top:6px;width:100%" data-go="#console/1">가입 신청 ${A.pending}건</button>` : ''}`;
}
A.onStatus = (s, m) => { paintSave(); if (s === 'offline' || s === 'saved' || s === 'failed') paintBar(); if (s === 'failed' && m) toast(m, true); };
A.onConflict = serverVersion => {
  const d = modal(`<div class="dlg"><h3>다른 기기에서 먼저 저장했어요</h3><p>같은 계정으로 다른 기기(또는 다른 창)에서 데이터를 바꿨습니다. 어느 쪽을 쓸지 고르세요.</p><p class="mute small">‘서버 데이터 불러오기’는 이 화면에서 한 변경을 버립니다. ‘내 변경으로 덮어쓰기’는 다른 기기에서 한 변경을 덮어씁니다.</p><div class="dlg-foot"><button data-a>서버 데이터 불러오기</button><button class="pri" data-b>내 변경으로 덮어쓰기</button></div></div>`);
  d.addEventListener('cancel', e => e.preventDefault());
  $('[data-a]', d).onclick = () => { A.discardPending(); location.reload(); };
  $('[data-b]', d).onclick = async () => { d.close(); await A.forceSave(serverVersion); toast('내 변경으로 저장했어요.'); };
};

// 공용 PC 대비: 로그인 모드에서 30분 동안 아무 조작이 없으면 자동 로그아웃(저장 중이거나 저장 실패 상태면 보류)
if (A.mode === 'account') {
  let last = Date.now(); const touch = () => { last = Date.now(); };
  ['click', 'keydown', 'pointerdown', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, touch, { passive: true }));
  setInterval(async () => { if (Date.now() - last < 30 * 60e3 || A.status !== 'saved' || offlineOn() || navigator.onLine === false) return; await accountApi.logout().catch(() => {}); location.reload(); }, 30e3);
}

// ----- 도움 장치: 화면별 사용법, 빈 화면 안내, 도움말 창, 파일 내려받기 -----
function tipHtml() {
  const key = (location.hash || '#home').slice(1).split('/')[0]; let t = TIPS[key]; if (!t) return '';
  if (key === 'settings' && A.mode === 'account') t = ['설정 사용법', '데이터는 내 계정의 서버 저장소에 자동으로 저장돼요(왼쪽 아래 ‘저장됨’ 표시). 다른 기기에서도 같은 계정으로 로그인하면 같은 데이터를 볼 수 있어요. 그래도 가끔 ‘내보내기’로 백업 파일을 받아 두세요.'];
  if (lsGet('ms:tip:' + key) !== '0') return `<div class="tip-min noprint"><button class="sm ghost" data-act="tipShow" data-k="${key}">이 화면 사용법</button></div>`;
  return `<aside class="tip noprint"><div class="tip-h"><b>${esc(t[0])}</b><span class="sp"></span><button class="sm ghost" data-act="tipHide" data-k="${key}">닫기</button></div><p>${esc(t[1])}</p><button class="sm" data-act="help">도움말 전체 보기</button></aside>`;
}
const emptyState = (title, desc, buttons = '') => `<div class="empty">${emptyImgFor(title) ? `<img class="empty-img" src="${emptyImgFor(title)}" alt="">` : ''}<div class="empty-t">${esc(title)}</div><p class="help">${desc}</p><div class="row" style="justify-content:center">${buttons}</div></div>`;
function download(name, text, mime = 'text/csv;charset=utf-8') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function openHelp(tab = 'start') {
  const prog = store.guideProgress(); const done = GUIDE_STEPS.filter(s => prog[s.key]).length;
  const body = {
    start: `<p class="help mute small">차례대로 따라 하면 처음 설정이 끝납니다. (${done}/${GUIDE_STEPS.length} 완료)</p><ol class="steps">${GUIDE_STEPS.map(s => `<li class="${prog[s.key] ? 'done' : ''}"><b>${esc(s.title)}</b> ${prog[s.key] ? '<span class="tag ok">완료</span>' : ''}<br><span class="mute small">${esc(s.hint)}</span><br><button class="sm" data-go-close="${s.go}">${esc(s.btn)}</button></li>`).join('')}</ol>`,
    terms: `<dl class="gl">${GLOSSARY.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`,
    faq: [...(A.mode === 'account' ? [['로그인하면 데이터는 어떻게 되나요?', '계정마다 따로 서버에 저장돼요. 같은 사이트를 써도 다른 사람의 데이터는 보이지 않고, 다른 기기에서 같은 계정으로 로그인하면 이어서 쓸 수 있어요. 비밀번호를 잊으면 관리자에게 문의하세요(자동 재설정은 아직 없어요).']] : []), ...FAQ.map(([q, a], i) => (i < 2 && A.mode === 'account' ? [q, i === 0 ? '내 계정의 서버 저장소에 저장돼요(왼쪽 아래 ‘저장됨’ 표시). 그래도 설정의 ‘내보내기’로 백업 파일을 받아 두면 더 안전해요.' : '로그인하면 기기를 바꿔도 같은 계정으로 이어서 쓸 수 있어요. 다만 내보내기로 백업해 두면 계정을 삭제하거나 서버에 문제가 생겨도 복구할 수 있어요.'] : [q, a]))].map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join(''),
  }[tab];
  const d = modal(`<div class="dlg"><div class="row"><h3 style="margin:0">도움말</h3><span class="sp"></span><button class="sm" data-c>닫기</button></div><div class="tabs">${[['start', '처음 시작하기'], ['terms', '용어 설명'], ['faq', '자주 묻는 질문']].map(([k, l]) => `<a data-htab="${k}" class="${k === tab ? 'on' : ''}">${l}</a>`).join('')}</div>${body}</div>`);
  $('[data-c]', d).onclick = () => d.close();
  $$('[data-htab]', d).forEach(a => (a.onclick = () => { d.close(); openHelp(a.dataset.htab); }));
  $$('[data-go-close]', d).forEach(b => (b.onclick = () => { d.close(); location.hash = b.dataset.goClose; render(); }));
}

// ----- 라우터 -----
// 왼쪽 메뉴 위 ‘오늘의 교회력’ 띠: 절기 이름과 전례 색(흰색 절기는 금색으로 표시)
const LITU_HEX = { 보라: '#7d5bc0', 흰색: '#d4a72c', 초록: '#3f9d5f', 빨강: '#d4513f' };
function paintSeason() {
  const el = $('#season'); if (!el) return; const t = today(); const i = churchInfo(t);
  const hex = LITU_HEX[i.color] || '#3f9d5f'; document.body.style.setProperty('--litu', hex); document.body.dataset.litu = i.color;
  el.innerHTML = `<span class="sdot" aria-hidden="true"></span><span class="stxt"><b>${esc(i.label)}</b><small>${esc(i.special ? i.special + ' · ' : '')}전례 색 ${esc(i.color)}</small></span>`;
  el.title = `오늘(${t})의 교회력 · 감리회 성서일과 기준 자동 계산`;
}
function paintBar() {
  const bar = $('#demo-bar'); if (!bar) return; const demo = store.get().demo; const off = A.mode === 'account' && (navigator.onLine === false || A.status === 'offline');
  bar.dataset.kind = off ? 'offline' : ''; bar.hidden = !GUEST && !demo && !window.__memOnly && !off; const setBar = () => document.documentElement.style.setProperty('--barh', bar.hidden ? '0px' : `${bar.offsetHeight}px`); setTimeout(setBar, 0);
  bar.innerHTML = off ? '오프라인이에요 — 고친 내용은 이 기기에 보관되고, 인터넷에 연결되면 자동으로 저장돼요.' : GUEST ? '게스트 모드 — 가상 데이터로 둘러보는 중이에요. 입력한 내용은 저장되지 않고, 새로고침하거나 창을 닫으면 사라져요. <button class="sm" data-act="guestLogin">로그인하기</button>' : window.__memOnly ? '이 브라우저는 저장을 허용하지 않아 입력한 내용이 창을 닫으면 사라집니다.' : '가상 데이터로 체험 중입니다. 설정에서 ‘실제 데이터로 시작’을 누르면 비어 있는 상태로 시작합니다.';
}
function paintTabs(view) {
  const el = $('#tabbar'); if (!el) return; const cur = tabOf(view);
  el.innerHTML = TABS.map(([k, l]) => `<a data-go="#${k}" class="${cur === k ? 'on' : ''}"${cur === k ? ' aria-current="page"' : ''}>${IC[NAV_ICON[k] || k]}${l}</a>`).join('') + `<button type="button" id="more-btn" class="${TABS.some(x => x[0] === cur) ? '' : 'on'}">${IC.settings}더보기</button>`;
}
// 왼쪽 메뉴(휴대폰에서는 ‘더보기’ 서랍): 업무 성격별 묶음
function paintNav(base) {
  const item = k => k === 'help' ? `<a data-act="help"><span class="ico">${IC.help}</span>${NAV_LABEL[k]}</a>` : `<a data-go="#${k}" class="${base === k ? 'on' : ''}"${base === k ? ' aria-current="page"' : ''}><span class="ico">${IC[NAV_ICON[k] || k]}</span>${NAV_LABEL[k]}${k === 'community' && UI.commUnread ? `<span class="navbadge" aria-label="새 글·댓글">${UI.commUnread > 99 ? '99+' : UI.commUnread}</span>` : ''}</a>`;
  const group = ([label, keys]) => `<div class="navgroup" role="group" aria-label="${label}"><p class="navh" aria-hidden="true">${label}</p>${keys.filter(k => !(GUEST && (k === 'community' || k === 'church')) && !(k === 'teacher' && !(A.mode === 'account' && A.teacher))).map(item).join('')}</div>`;
  const old = $('#nav .navscroll'); const top = old ? old.scrollTop : 0;
  $('#nav').innerHTML = `<div class="navscroll">${NAV_GROUPS.slice(0, -1).map(group).join('')}</div><div class="navfixed">${group(NAV_GROUPS[NAV_GROUPS.length - 1])}</div>`;
  if (A.mode === 'account' && A.admin) $('#nav .navfixed .navgroup').insertAdjacentHTML('beforeend', `<a data-go="#console" class="${base === 'console' ? 'on' : ''}"${base === 'console' ? ' aria-current="page"' : ''}><span class="ico">${IC.admin}</span>관리자</a>`);
  $('#nav .navscroll').scrollTop = top;
}
let lastRoute = '';
// 같은 화면을 다시 그릴 때(체크·저장 뒤) 입력하던 새 할 일이 지워지지 않게 보관했다가 돌려놓는다
function keepTyping() {
  const f = $('#main [data-todoform]'); if (!f) return () => {}; const v = { title: f.elements.title.value, time: f.elements.time.value }; const focus = f.contains(document.activeElement) ? document.activeElement.name : '';
  return () => { const g = $('#main [data-todoform]'); if (!g) return; g.elements.title.value = v.title; g.elements.time.value = v.time; if (focus) g.elements[focus].focus(); };
}
function render() {
  flushWorship(); flushSermon(); if (SERMON) SERMON.leave();
  const [view, id] = (location.hash || '#home').slice(1).split('/'); const base = baseOf(view);
  const route = `${view}/${id || ''}`; const moved = route !== lastRoute; lastRoute = route; const restore = moved ? () => {} : keepTyping();
  if (view !== 'checkin') { UI.checkStay = false; }
  if (view !== 'services') { UI.svPick = false; UI.svSel = new Set(); }
  paintNav(base);
  $('#dept-box').innerHTML = [...store.depts().map(d => [String(d.id), d.name, 'dk-' + dk(d.id)]), ['all', '전체', 'dk-all']].map(([v, l, c]) => `<button data-dept="${v}" class="${c}${UI.dept === v ? ' on' : ''}">${esc(l)}</button>`).join('');
  paintAcct();
  paintSeason();
  paintTabs(view);
  document.body.dataset.theme = UI.dept === 'all' ? 'all' : (Object.hasOwn(DEPT_KINDS, dk(did())) ? dk(did()) : 'all'); // 아동부 노랑 · 중고등부 빨강 · 청년부 파랑 · 전체 초록
  paintBar();
  paintSave();
  overview(); const V = { teacher: vTeacher, checkin: vCheckin, home: vHome, allwork: vAllWork, weekrep: vWeekRep, dups: vDups, search: vSearch, plan: vPlan, events: vEvents, event: vEvent, services: vServices, service: vService, worship: vWorship, att: vAtt, sermon: vSermon, shelf: vShelf, schedule: vSchedule, assets: vAssets, asset: vAsset, admin: vAdmin, console: vConsole, doc: vDoc, report: vReport, annual: vAnnual, ministry: vMinistry, curricula: vCurricula, curriculum: vCurriculum, resources: vResources, guides: vGuides, season: vSeason, people: vPeople, money: vMoney, settings: vSettings, handover: vHandover, brief: vBrief, church: vChurch, cshare: vShare, cpost: vNews, community: vCommunity, post: vPost, dm: vDm, chat: vChat, 'login-preview': vLoginPreview }[view] || vHome;
  document.body.dataset.view = V === vHome ? 'home' : view; // 화면별 모양(홈은 달력 중심)
  $('#main').innerHTML = ''; $('#main').classList.toggle('attmode', view === 'att');
  try { V(id ? Number(id) : null); addRelated(view, id ? Number(id) : null); paintNotice(view); } catch (e) { console.error(e); screenError(); } // 한 화면의 오류가 빈 화면이 되지 않게
  document.body.classList.remove('nav-open');
  $('#crumb').textContent = (view === 'console' ? '관리자' : view === 'search' ? '통합 검색' : view === 'att' || view === 'checkin' ? '출석 체크' : NAV_LABEL[base] || NAV_LABEL.home) + (UI.dept === 'all' ? '' : ' · ' + (store.dept(did()) || {}).name);
  restore(); a11yPass();
  if (moved) { const m = $('#main'); m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter'); }
}
function screenError() { $('#main').innerHTML = `<div class="callout warn" role="alert"><div class="sp"><b>이 화면을 여는 중에 문제가 생겼어요.</b> 데이터는 그대로예요. 새로 고침해도 같으면 알려 주세요.</div><button data-act="reloadApp">새로 고침</button></div>`; }
// 키보드로도 쓸 수 있게: 링크 모양인데 주소가 없는 곳(탭·이름·메뉴)과 눌러서 여는 표 행에 포커스와 Enter·Space를 준다(MB12.7)
function a11yPass(root = document) {
  root.querySelectorAll('input:not([type=hidden]), select, textarea').forEach(el => { if (el.closest('label') || el.getAttribute('aria-label') || el.placeholder || el.title || (el.id && root.querySelector(`label[for="${el.id}"]`))) return; const td = el.closest('td'); const th = td && td.closest('table').querySelectorAll('thead th')[td.cellIndex]; const row = td && td.parentElement.cells[0]; const name = el.matches('[data-year]') ? '연도' : [row && row !== td ? row.textContent.trim().slice(0, 30) : '', th ? th.textContent.trim() : ''].filter(Boolean).join(' ') || (el.type === 'checkbox' ? '선택' : '입력'); el.setAttribute('aria-label', name); });
  root.querySelectorAll('a:not([href])').forEach(a => { if (!a.hasAttribute('tabindex')) a.tabIndex = 0; if (!a.getAttribute('role')) a.setAttribute('role', 'button'); });
  root.querySelectorAll('[data-open]:not(button):not(a)').forEach(el => { if (!el.hasAttribute('tabindex')) el.tabIndex = 0; if (el.tagName !== 'TR' && !el.getAttribute('role')) el.setAttribute('role', 'button'); });
}
document.addEventListener('keydown', e => { if ((e.key !== 'Enter' && e.key !== ' ') || e.isComposing) return; const el = e.target; if (el instanceof Element && el.matches('a:not([href])[tabindex], [data-open][tabindex]:not(button):not(a), [data-day][tabindex]')) { e.preventDefault(); el.click(); } });
// 뒤로 가면 보던 위치로 돌아간다. 다른 화면으로 가면 열린 대화상자는 닫는다(입력 중인 것은 남겨 둔다).
const scrollMemo = new Map(); let curHash = location.hash; let backNav = false;
window.addEventListener('popstate', () => { backNav = true; });
window.addEventListener('hashchange', () => { scrollMemo.set(curHash, window.scrollY); curHash = location.hash; $$('dialog[open]').forEach(d => { if (!d.dataset.dirty) d.close(); }); render(); window.scrollTo(0, backNav ? scrollMemo.get(curHash) || 0 : 0); backNav = false; });
watchUpdates(VERSION, showUpdateBar);
// ----- 할 일 시간 알림(팝업) -----
const reminderQueue = []; let reminderOpen = false;
function showReminder(todo) { reminderQueue.push(todo); nextReminder(); }
function nextReminder() {
  if (reminderOpen || !reminderQueue.length) return; const todo = reminderQueue.shift(); reminderOpen = true;
  if (document.visibilityState !== 'visible') desktopNotify(todo); // 창이 가려져 있을 때만 바탕화면 알림(보일 때는 팝업으로 충분)
  const d = modal(`<div class="dlg" role="alertdialog" aria-label="할 일 알림"><h3 style="margin:0 0 8px">할 일 시간이에요</h3><p style="font-size:1.1rem;margin:0 0 4px"><b>${esc(todo.time)}</b></p><p style="white-space:pre-wrap;margin:0 0 12px">${esc(todo.title)}</p><div class="dlg-foot"><button data-close>닫기</button><button data-snooze>10분 뒤 다시</button><button class="pri" data-done>완료</button></div></div>`);
  const end = () => { reminderOpen = false; setTimeout(nextReminder, 200); };
  d.addEventListener('close', end, { once: true });
  d.querySelector('[data-close]').onclick = () => d.close();
  d.querySelector('[data-snooze]').onclick = () => { snoozeTodo(todo, 10); toast('10분 뒤에 다시 알려 드릴게요.'); d.close(); };
  d.querySelector('[data-done]').onclick = () => { guard(() => store.setTodoDone(todo.id, true), '완료했어요.'); d.close(); render(); };
}
startReminders({ getTodos: () => store.get().todos || [], onDue: showReminder });
document.addEventListener('submit', e => { const f = e.target.closest && e.target.closest('[data-todoform]'); if (!f) return; e.preventDefault(); const title = f.elements.title.value, time = f.elements.time.value; const ok = guard(() => { store.saveTodo({ title, time, date: today() }); return true; }); if (ok) { render(); const inp = document.querySelector('[data-todoform] [name=title]'); if (inp) inp.focus(); } });
document.addEventListener('change', async e => { const t = e.target; if (!t.matches) return;
  if (t.matches('[data-growth]')) { const [sid, pid, key] = t.dataset.growth.split('/'); guard(() => store.setGrowth(Number(sid), Number(pid), key, t.checked)); render(); return; }
  if (t.matches('[data-ncstep]')) { const [pid, key] = t.dataset.ncstep.split('/'); guard(() => store.setNewcomerStep(Number(pid), key, t.checked)); render(); return; }
  if (t.matches('[data-currfile]') && t.files && t.files.length) { const files = [...t.files]; t.value = ''; if (files.some(f => f.size > 3e6)) { toast('파일이 너무 커요(3MB 이하).', true); return; }
    try { const items = []; for (const f of files) items.push(...bundleItems(JSON.parse(await f.text()))); if (items.length > 12) throw new Error('한 번에 교재 12개까지 넣을 수 있어요.'); installForm(items); } catch (err) { toast(err instanceof SyntaxError ? '교재 파일(JSON)을 읽지 못했어요.' : err.message, true); } return; }
});
document.addEventListener('change', e => { const t = e.target; if (t.matches && t.matches('[data-todo]')) { guard(() => store.setTodoDone(Number(t.dataset.todo), t.checked)); render(); } });
// 제목 아래의 긴 설명 문장은 ‘자세한 설명 보기’를 켰을 때만 보인다(선택 상자·배지는 그대로)
const helpText = html => String(html).replace(/(^|>)([^<>]{28,})(?=<|$)/g, (m, lead, t) => (/(요|다|죠)[.!)]?\s*$/.test(t) ? `${lead}<span class="help">${t}</span>` : m));
const page = (ico, title, sub, body, actions = '') => { $('#main').innerHTML = `<div class="pagehead"><div><h1 class="title"><span class="ico">${ico}</span>${esc(title)}</h1><p class="sub">${helpText(sub)}</p></div>${actions ? `<div class="actions noprint">${actions}</div>` : ''}</div>${tipHtml()}${body}`; };
const barHtml = (spent, budget) => { const p = budget ? Math.min(100, Math.round(spent / budget * 100)) : 0; return `<div class="bar ${budget && spent > budget ? 'over' : p >= 85 ? 'warn' : ''}"><i style="width:${p}%"></i></div>`; };
const yearSel = () => `<select data-year>${[UI.year - 1, UI.year, UI.year + 1].map(y => `<option${y === UI.year ? ' selected' : ''} value="${y}">${y}년</option>`).join('')}</select>`;

// 로그인 화면 모양 확인용(서버 없이): 홈 위에 로그인 화면을 겹쳐 보여 주고, 닫으면 홈으로 돌아간다
function vLoginPreview() { vHome(); openLoginPreview().then(() => { location.hash = '#home'; }); }

// ----- 홈·출석 시작: js/home-view.js -----
let HOME = null;
const homeViews = () => (HOME = HOME || makeHome({ store, UI, A, esc, md, dow, pad, won, today, did, dk, allScope, page, barHtml, kstNow, notifyPermission, deptTag, IC, $, searchBox: () => overview().searchBox() }));
function vHome() { if (UI.dept === 'all') overview().dashboard(); else homeViews().home(); }
let OVERVIEW = null;
const overview = () => (OVERVIEW = OVERVIEW || makeOverview({ store, UI, esc, md, dow, pad, won, today, did, dk, page, deptTag, yearSel, render, copyText, download, lineChart, txTable, ACT, $,
  toast, ask, parts: () => ({ serviceRows: homeViews().serviceRows, todoSection: homeViews().todoSection, planTabs, peopleTabs }) }));
const inScope = id => overview().inScope(id);
const fbar = o => overview().filterBar(o);
const focusBar = () => (did() ? '' : `<div class="row noprint ovbar"><label>부서<select data-focus>${deptOpts().map(([v, n]) => `<option value="${v}"${v === workDept() ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>`);
document.addEventListener('change', e => { const t = e.target; if (t.matches && t.matches('[data-focus]')) { UI.focus = Number(t.value); UI.flt.clear(); render(); } });
function vAllWork() { overview().allwork(); }
function vWeekRep(arg) { if (arg === 'last') { UI.weekDay = new Date(Date.parse(today() + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10); location.replace('#weekrep'); return; } overview().weekrep(); }
function vDups() { overview().dups(); }
function vSearch() { overview().search(); }
// ‘/’ 키: 어느 화면에서든 통합 검색(입력 중에는 그대로 글자)
document.addEventListener('keydown', e => { if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest('input, textarea, select, dialog, [contenteditable]'))) return; e.preventDefault(); location.hash = '#search'; });
function vCheckin() { homeViews().checkin(); }

// ----- 일정·계획 -----
// 달력에서 날짜를 누르면 그날의 일정(일정·예배·행사)을 팝업으로 보여 주고, 그 날짜로 바로 추가할 수 있다(MB12.25).
function openDay(ds) {
  const items = store.calendar(did(), ds, ds, { services: true, lessons: false, birthdays: true }).filter(i => i.date <= ds && i.end >= ds); const ci = churchInfo(ds);
  const href = i => `#${i.type === 'lesson' ? 'service' : i.type}/${i.id}`; const kindTxt = i => (i.type === 'event' ? '행사' : i.type === 'service' ? '예배' : i.kind || '일정');
  const row = i => `<a class="dayitem dk-${dk(i.dept_id)}${evCls(i.color)}" ${i.type === 'birthday' ? `data-act="personCard" data-id="${i.id}"` : `href="${href(i)}"`}><span class="di">${typeIco(i)}</span><span class="sp"><b>${esc(i.title)}</b><span class="mute small">${[i.time ? esc(i.time) : '', esc(kindTxt(i)), esc((store.dept(i.dept_id) || {}).name || ''), i.end > i.date ? `${md(i.date)}~${md(i.end)}` : '', i.lesson ? `공과 ${esc(i.lesson)}` : ''].filter(Boolean).join(' · ')}</span></span><span class="go">›</span></a>`;
  const d = modal(`<div class="dlg daypop"><h3>${md(ds)} <span class="mute small">${esc(churchLabel(ds))}${ci.special && !churchLabel(ds).includes(ci.special) ? ' · ' + esc(ci.special) : ''}${ci.range ? ' · ' + esc(ci.range) : ''}</span></h3>${lectionHtml(ci)}
    <div class="dayitems">${items.length ? items.map(row).join('') : '<p class="mute">이 날짜에 등록된 일정이 없어요.</p>'}</div>
    <div class="dlg-foot"><button data-x>닫기</button><button data-add="event">+ 행사</button><button data-add="service">+ 예배</button><button class="pri" data-add="schedule">+ 일정 추가</button></div></div>`);
  $('[data-x]', d).onclick = () => d.close(); d.querySelectorAll('a.dayitem').forEach(a => { a.onclick = () => d.close(); }); // 항목을 누르면 팝업을 닫고 그 화면으로
  d.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => { d.close(); const k = b.dataset.add; if (k === 'schedule') scheduleForm({ date: ds }); else if (k === 'service') serviceForm({ date: ds }); else eventForm({ start_date: ds, end_date: ds }); }; });
}
const planTabs = () => `<div class="tabs"><a data-ptab="cal" class="${UI.planTab === 'cal' ? 'on' : ''}">월 달력</a><a data-ptab="list" class="${UI.planTab === 'list' ? 'on' : ''}">일정 목록</a><a data-ptab="year" class="${UI.planTab === 'year' ? 'on' : ''}">연간·절기 계획</a></div>`;
function vPlan() {
  const tabs = planTabs();
  if (UI.planTab === 'cal' && !did()) return overview().calendar();
  if (UI.planTab === 'cal') {
    const [y, m] = UI.month.split('-').map(Number); const dim = new Date(Date.UTC(y, m, 0)).getUTCDate(); const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const items = store.calendar(did(), `${UI.month}-01`, `${UI.month}-${pad(dim)}`, { services: UI.calSvc, lessons: UI.calLes, birthdays: true }); const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="out"></div>');
    for (let d = 1; d <= dim; d++) { const ds = `${UI.month}-${pad(d)}`; cells.push(`<div class="${['dayc', ds === today() ? 'today' : '', dow(ds) === '일' ? 'sun' : ''].filter(Boolean).join(' ')}" data-day="${ds}" tabindex="0" role="button" aria-label="${m}월 ${d}일 일정 보기"><b>${d}</b>${dow(ds) === '일' || churchInfo(ds).official ? `<small class="cs" title="교회력"><i style="background:${churchInfo(ds).colorHex}"></i>${esc(churchInfo(ds).special || churchInfo(ds).label)}</small>` : ''}${items.filter(i => i.date <= ds && i.end >= ds).map(i => { const open = i.type === 'lesson' ? 'service' : i.type; const tip = i.type === 'lesson' ? `${i.title}${i.cname ? ' · ' + i.cname : ''}` : i.lesson ? `${i.title} · 공과 ${i.lesson}` : i.title; return `<a class="dk-${dk(i.dept_id)}${i.type === 'lesson' ? ' les' : ''}${i.hold ? ' hold' : ''}${evCls(i.color)}" ${i.type === 'birthday' ? `data-act="personCard" data-id="${i.id}"` : `data-open="${open}/${i.id}"`} title="${esc(tip)}">${typeIco(i)} ${esc(i.title)}${i.lesson ? `<span class="les-sub">공과 ${esc(i.lesson)}</span>` : ''}</a>`; }).join('')}</div>`); }
    const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7), next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
    page('🗓️', '일정·계획', '교사 기도회·회의와 행사를 모아 보는 달력이에요. 주일예배는 ‘예배’ 메뉴에서 관리해요.', `${tabs}<div class="monthbar"><div class="mnav"><button data-month="${prev}" aria-label="이전 달">‹</button><h2 class="mtitle">${y}년 ${m}월</h2><button data-month="${next}" aria-label="다음 달">›</button><button class="sm" data-month="${today().slice(0, 7)}">오늘</button></div><span class="sp"></span><label class="small noprint"><input type="checkbox" data-calles${UI.calLes ? ' checked' : ''}> 공과 보기</label><label class="small noprint"><input type="checkbox" data-calsvc${UI.calSvc ? ' checked' : ''}> 예배도 함께 보기</label><button class="sm noprint" data-act="pdfImport">PDF에서 가져오기</button><button class="pri noprint" data-act="newSchedule">+ 일정</button></div><div class="cal">${['월', '화', '수', '목', '금', '토', '일'].map(w => `<div class="h${w === '일' ? ' sun' : ''}">${w}</div>`).join('')}${cells.join('')}</div><p class="callegend small mute noprint">${store.depts().map(x => `<span class="lg dk-${dk(x.id)}"></span>${esc(x.name)} `).join('')}<span class="lcdot"></span>주일 칸의 점은 그날의 전례 색(자동 계산) · 점선은 배치한 공과(누르면 그 주 예배)</p>`);
  } else {
    if (UI.planTab === 'list') return vScheduleList(tabs);
    const d = workDept(); const P = store.plan(d, UI.year); const autoSeasons = !store.seasons(d, UI.year).length ? guard(() => store.loadSeasonTemplate(d, UI.year)) : 0; const seasons = store.seasons(d, UI.year);
    const evs = store.get().events.filter(e => e.dept_id === d && e.start_date.startsWith(String(UI.year))).sort((a, b) => a.start_date.localeCompare(b.start_date));
    page('🗓️', '일정·계획', deptTag(d), `${tabs}${focusBar()}<div class="row"><b>${store.dept(d).name}</b>${yearSel()}<span class="sp"></span><button class="pri noprint" data-go="#annual">${UI.year}년 연말 보고서</button></div>
    <h2>교회력 <span class="mute small">${UI.year}년 · 자동 계산</span></h2><div class="tablewrap"><table class="t"><thead><tr><th>절기</th><th>전례 색</th><th>기간</th><th>설명</th></tr></thead><tbody>${churchYear(UI.year).map(s => `<tr><td><b>${esc(s.name)}</b></td><td><span class="lcdot" style="background:${LITU_HEX[s.color] || '#2f8f4e'}"></span>${esc(s.color)}</td><td>${esc(s.start)} ~ ${esc(s.end)}</td><td class="mute small">${esc(s.note)}</td></tr>`).join('')}</tbody></table></div><p class="help mute small">서방 교회력의 일반 규칙으로 계산한 값이에요. 교단·교회마다 절기 이름과 주차 세는 방법이 조금 다를 수 있으니 확인해서 쓰세요. 달력과 예배 목록에는 이 계산 결과가 자동으로 표시돼요.${autoSeasons ? ` 아래 ‘절기 계획’에는 ${UI.year}년 기본 절기 ${autoSeasons}개를 자동으로 넣었어요.` : ''}</p>
    <h2>사역 목표</h2><textarea id="goal" placeholder="올해 사역 목표">${esc(P.goal)}</textarea>
    <h2>월별 교육 주제 <button class="sm noprint" data-act="themeTpl">예시 넣기</button> <button class="sm noprint" data-act="pdfThemes">PDF에서 가져오기</button></h2><p class="help mute small noprint" style="margin:-6px 0 10px">비어 있는 달만 예시로 채웁니다. 이미 적은 달은 바뀌지 않아요. 채운 뒤 우리 교회에 맞게 고쳐 쓰세요.</p><div class="tablewrap"><table class="t"><tbody>${Array.from({ length: 12 }, (_, i) => `<tr><td style="width:60px">${i + 1}월</td><td><input class="cell-in" data-theme="${i + 1}" value="${esc(P.themes[i + 1] || '')}" placeholder="교육 주제"></td></tr>`).join('')}</tbody></table></div>
    <div class="row" style="margin-top:8px"><button class="pri" data-act="savePlan">목표·주제 저장</button></div>
    <h2>절기 계획 <button class="sm noprint" data-act="editSeason">+ 추가</button> <button class="sm noprint" data-act="seasonTpl">절기 예시 넣기</button></h2><p class="help mute small noprint" style="margin:-6px 0 10px">사순절·부활절·어린이주일·성령강림절·추수감사절·대림절·성탄절을 ${UI.year}년 날짜로 계산해 넣습니다. 교회마다 날짜가 다른 절기는 꼭 확인해 수정하세요.</p>
    <table class="t"><thead><tr><th>절기</th><th>기간</th><th>주제·본문</th><th>계획</th><th></th></tr></thead><tbody>${seasons.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.start || '')}${s.end && s.end !== s.start ? ' ~ ' + esc(s.end) : ''}</td><td>${esc(s.theme)}<br><span class="mute small">${esc(s.scripture)}</span></td><td>${esc(s.plan)}</td><td><button class="sm" data-act="editSeason" data-id="${s.id}">수정</button> <button class="sm dng" data-act="delSeason" data-id="${s.id}">삭제</button></td></tr>`).join('') || `<tr><td colspan="5">${emptyState('등록된 절기가 없어요', '‘절기 예시 넣기’를 누르면 올해 날짜로 한 번에 채워져요. 날짜는 해마다 달라지니 확인 후 수정하세요.', '<button class="sm" data-act="seasonTpl">절기 예시 넣기</button>')}</td></tr>`}</tbody></table>
    <h2>올해 행사</h2><table class="t"><tbody>${evs.map(e => `<tr class="link" data-open="event/${e.id}"><td style="width:92px">${md(e.start_date)}</td><td>${esc(e.title)}</td><td class="num">${e.expected_budget ? won(e.expected_budget) : ''}</td></tr>`).join('') || '<tr><td class="mute">행사가 없습니다.</td></tr>'}</tbody></table>`);
  }
}

// ----- 행사 -----
const EVT = ['행사', '여름성경학교', '겨울성경학교', '수련회', '절기행사', '봉사·선교', '기타'];
// 행사 시작일을 바꾸면, 마감일이 있는 미완료 업무를 같은 만큼 옮길지 미리 보여 주고 묻는다.
const shiftStr = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function offerShift(id, oldStart, newStart) {
  const delta = Math.round((Date.parse(newStart + 'T00:00:00Z') - Date.parse(oldStart + 'T00:00:00Z')) / 864e5); const list = store.get().tasks.filter(k => k.event_id === id && k.status !== 'done' && k.due);
  if (!delta || !list.length) return;
  const sample = list.slice(0, 4).map(k => `${md(k.due)} → ${md(shiftStr(k.due, delta))}  ${k.title}`).join('\n');
  (async () => { if (await ask(`행사 시작일을 ${delta > 0 ? delta + '일 뒤로' : -delta + '일 앞으로'} 바꿨어요. 마감일이 있는 미완료 업무 ${list.length}개도 같은 만큼 옮길까요?\n\n${sample}${list.length > 4 ? `\n…외 ${list.length - 4}개` : ''}\n\n직접 정해 둔 마감일도 함께 움직여요. ‘취소’하면 그대로 둬요.`, '함께 옮기기')) { guard(() => store.shiftEventTasks(id, delta), '마감일을 옮겼어요.'); render(); } })();
}
function eventForm(v = {}) {
  const isNew = !v.id;
  const fields = [...(isNew ? [{ k: 'tpl', label: '예시로 시작 (선택)', type: 'select', options: [['', '직접 입력'], ...Object.entries(EVENT_TEMPLATES).map(([k, t]) => [k, t.name])], hint: '고르면 유형·목적이 채워지고, 저장할 때 준비 업무와 준비물이 마감일과 함께 자동으로 만들어져요.' }] : []),
    { k: 'dept_id', label: '부서', type: 'select', options: deptSelect() }, { k: 'title', label: '행사명', req: true, ph: '예: 2027 여름성경학교' }, { k: 'type', label: '유형', type: 'select', options: EVT.map(x => [x, x]) },
    { k: 'start_date', label: '시작일', type: 'date', req: true, hint: '준비 업무의 마감일은 이 날짜를 기준으로 계산돼요.' }, { k: 'end_date', label: '종료일', type: 'date', hint: '하루 행사면 비워 두세요.' }, { k: 'place', label: '장소' }, { k: 'owner', label: '담당자' },
    { k: 'target_count', label: '목표 인원(명)', type: 'number', hint: '아직 모르면 비워 두세요.' }, { k: 'expected_budget', label: '예상 예산(원)', type: 'number', hint: '아직 모르면 0. 나중에 수정할 수 있어요.' }, { k: 'purpose', label: '목적', type: 'textarea' }, COLOR_FIELD, { k: 'note', label: '메모', type: 'textarea' }];
  form({ title: v.id ? '행사 수정' : '행사 추가', values: { dept_id: newDept(), type: '행사', ...v }, fields, wide: true,
    onOpen: d => { colorSwatches(d); const sel = d.querySelector('[name=tpl]'); if (!sel) return; const note = document.createElement('div'); note.className = 'tplnote'; note.hidden = true; sel.closest('label').after(note);
      sel.onchange = () => { const t = EVENT_TEMPLATES[sel.value]; note.hidden = !t; if (!t) return;
        const set = (k, val, force) => { const el = d.querySelector(`[name=${k}]`); if (el && val && (force || !el.value || el.dataset.auto === '1')) { el.value = val; el.dataset.auto = '1'; } };
        set('type', t.type, true); set('purpose', t.purpose); set('place', t.place); set('target', t.target);
        const st = d.querySelector('[name=start_date]'), en = d.querySelector('[name=end_date]'); if (st.value && !en.value && t.days > 1) { const x = new Date(st.value + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + t.days - 1); en.value = x.toISOString().slice(0, 10); }
        const ti = d.querySelector('[name=title]'); if (!ti.value) ti.value = t.name;
        note.innerHTML = `<b>자동으로 만들어지는 준비 업무 ${t.tasks.length}개</b> (시작일 기준)<ul>${t.tasks.slice(0, 5).map(x => `<li>${x.offset < 0 ? Math.abs(x.offset) + '일 전' : x.offset + '일 후'} · ${esc(x.title)}</li>`).join('')}</ul>${t.tasks.length > 5 ? `<span class="mute">…외 ${t.tasks.length - 5}개</span>` : ''}<br><span class="help mute">이 목록은 예시예요. 만든 뒤 우리 교회에 맞게 고치고 지우세요.</span>`; }; },
    onSubmit: o => { const key = o.tpl; const oldStart = v.start_date; const id = store.saveEvent({ ...v, ...o, dept_id: Number(o.dept_id) }); if (!isNew && oldStart && o.start_date && o.start_date !== oldStart) offerShift(id, oldStart, o.start_date); if (isNew && key) { const r = store.applyEventTemplate(id, key); toast(`준비 업무 ${r.tasks}개, 준비물 ${r.supplies}개를 만들었어요.`); } if (isNew) location.hash = `#event/${id}`; const ex = store.examOverlap(Number(o.dept_id), o.start_date, o.end_date || o.start_date)[0]; if (ex) setTimeout(() => toast(`이 행사는 ${ex.title}(${md(ex.date)}~${md(ex.end || ex.date)})과 겹쳐요. 학생 참석을 확인하세요.`, true), 400); } });
}
// ----- AI 이미지 만들기(설정 화면, 로그인한 계정에서만) -----
// [자리 이름(=img/ 파일 이름), 화면 표시, 서버에 보내는 종류]. 종류에 따라 크기가 정해진다(가로/정사각).
const IMG_SLOTS = [['free', '자유(크기 직접 선택)', 'free'], ['banner-vbs', '행사 배너 · 성경학교', 'banner'], ['banner-retreat', '행사 배너 · 수련회', 'banner'], ['banner-christmas', '행사 배너 · 성탄', 'banner'], ['banner-outing', '행사 배너 · 소풍', 'banner'], ['banner-general', '행사 배너 · 일반', 'banner'], ['empty-schedule', '빈 화면 · 일정', 'empty'], ['empty-tasks', '빈 화면 · 업무', 'empty'], ['empty-people', '빈 화면 · 인원', 'empty'], ['empty-attendance', '빈 화면 · 출석', 'empty'], ['empty-money', '빈 화면 · 회계', 'empty'], ['empty-events', '빈 화면 · 행사', 'empty']];
async function initImageBox() {
  const box = document.getElementById('imgbox'); if (!box) return; const $i = id => document.getElementById(id); const status = $i('imgstatus');
  let st; try { st = await imageApi.status(); } catch (e) { status.textContent = '이미지 만들기 상태를 확인하지 못했어요.'; return; }
  if (!st.enabled) { status.textContent = '이미지 만들기가 아직 켜져 있지 않아요. 관리자가 Cloudflare 비밀 변수 OPENAI_API_KEY를 설정하면 쓸 수 있어요(README 참고).'; return; }
  if (!st.allowed) { status.textContent = '이 계정은 이미지 만들기를 쓸 수 없어요(관리자가 허용한 계정만 가능).'; return; }
  status.textContent = `하루 ${st.limit}장까지 만들 수 있어요. 비용이 드는 기능이니 꼭 필요한 그림만 만드세요.`; $i('imgform').hidden = false; const left = $i('imgleft'); const setLeft = n => { left.textContent = `오늘 남은 횟수 ${n}/${st.limit}`; }; setLeft(st.left);
  const slot = $i('imgslot'); slot.onchange = () => { $i('imgsizewrap').hidden = slot.value !== 'free'; }; slot.onchange();
  $i('imggo').onclick = async () => {
    const go = $i('imggo'); const out = $i('imgresult'); const prompt = $i('imgprompt').value.trim(); const sl = IMG_SLOTS.find(x => x[0] === slot.value) || IMG_SLOTS[0];
    if (prompt.length < 5) { out.innerHTML = '<p class="err">그림 설명을 5자 이상 적어 주세요.</p>'; return; }
    go.disabled = true; out.innerHTML = '<p class="mute">만드는 중이에요… (보통 20초~1분, 최대 1~2분)</p>';
    try {
      const r = await imageApi.generate({ prompt, kind: sl[2], size: $i('imgsize').value, quality: $i('imgq').value }); setLeft(r.left);
      const ext = r.mime === 'image/jpeg' ? 'jpg' : r.mime === 'image/webp' ? 'webp' : 'png'; const name = `${sl[0] === 'free' ? 'image' : sl[0]}.${ext}`;
      out.innerHTML = `<img src="${r.image}" alt="만들어진 그림 미리보기" style="max-width:100%;border-radius:var(--radius-md);border:1px solid var(--line)"><div class="row" style="margin-top:8px"><a class="btnlike pri" id="imgdl" download="${esc(name)}" href="${r.image}">내려받기 (${esc(name)})</a></div>
        <div class="callout"><span class="ci">${IC.alert}</span><div class="sp"><b>확인하세요</b><ul class="small"><li>그림 속 글자·손가락·얼굴 모양이 어색하지 않은지, 우리 교회의 표현 기준(성경 인물·예수님)에 맞는지 확인하세요.</li><li>실제 캐릭터·특정 작품과 닮은 그림은 쓰지 마세요. 사용 조건은 OpenAI 약관에서 확인하세요.</li><li>사이트의 그림을 바꾸려면 내려받은 파일을 알려 주세요(자리: ${esc(sl[1])}).</li></ul></div></div>`;
    } catch (e) { out.innerHTML = `<p class="err">${esc(e.message || '그림을 만들지 못했어요.')}</p>`; } finally { go.disabled = false; }
  };
}

// ----- 행사 진행 가이드 -----
const gList = a => a && a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
function guideHtml(key, evId) {
  const g = GUIDES[key] || GUIDES.general; const refs = g.refs.map(u => RESOURCES.find(r => r.url === u)).filter(Boolean);
  const sec = (t, body) => body ? `<h3>${t}</h3>${body}` : '';
  return `<div class="guidebody">${evId ? `<label class="f noprint">다른 가이드 보기 <select data-guidesel="${evId}">${Object.entries(GUIDES).map(([k, x]) => `<option value="${k}"${k === key ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}${evId ? `<div class="row noprint" style="margin:8px 0"><button class="sm pri" data-act="guidePrep" data-id="${evId}" data-key="${esc(key)}">준비 일정을 준비 업무로 추가</button><button class="sm" data-act="guideFlow" data-id="${evId}" data-key="${esc(key)}">진행 순서를 행사 메모에 넣기</button><button class="sm" data-guidepick="${esc(key)}">인쇄용으로 보기</button></div><p class="help mute small noprint" style="margin:0 0 8px">마감일은 행사 시작일 기준으로 계산되고, 같은 이름은 건너뛰어요.</p>` : ''}
  <p>${esc(g.summary)}</p>${sec('준비 일정(예시)', gList(g.prep))}
  ${sec('진행 순서(예시)', `<table class="t"><tbody>${g.flow.map(([t, w]) => `<tr><td style="white-space:nowrap">${esc(t)}</td><td>${esc(w)}</td></tr>`).join('')}</tbody></table>`)}
  ${sec('역할 분담', gList(g.roles))}${sec('진행 팁', gList(g.tips))}${sec('안전·개인정보', gList(g.safety))}${sec('가정 연계', gList(g.family))}${sec('성경·신학 메모', gList(g.theology))}${sec('끝난 뒤 평가 질문', gList(g.review))}
  ${refs.length ? `<h3>참고 사이트(자료실에서 확인한 곳)</h3><ul>${refs.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.name)}</a></li>`).join('')}</ul>` : ''}
  <div class="callout">${sec('교사가 사용 전에 확인할 점', gList(g.teacherCheck))}<p class="help mute small">이 가이드는 일반 원칙을 정리한 예시입니다(확인일 ${GUIDE_CHECKED}). 시간·인원 기준은 우리 교회 상황에 맞게 고치고, 성경 본문은 개역개정으로 직접 확인하세요.</p></div></div>`;
}
function vGuides() {
  const key = GUIDES[UI.guide] ? UI.guide : 'christmas';
  page('🧭', '행사 진행 가이드', '행사 종류마다 준비·진행·안전·가정 연계·평가를 참고하세요.', `<div class="row noprint" style="margin-bottom:12px">${Object.entries(GUIDES).map(([k, x]) => `<button class="${k === key ? 'pri' : ''}" data-guidepick="${k}">${x.ico} ${esc(x.name)}</button>`).join('')}<span class="sp"></span><button data-act="printPage">인쇄</button></div>${guideHtml(key, false)}`);
}
// 대림절 첫 주일부터 성탄절(12/25)까지 한 화면에 모아 본다.
function vSeason() {
  const y = UI.year; let start = `${y}-11-27`; for (let i = 0; i < 8; i++) { const d = new Date(Date.UTC(y, 10, 27 + i)).toISOString().slice(0, 10); if (churchLabel(d).includes('대림절 제1주')) { start = d; break; } }
  const end = `${y}-12-25`; const addD = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const items = store.calendar(did(), start, end); const t = today();
  const weeks = [0, 1, 2, 3].map(i => { const from = addD(start, i * 7), to = i === 3 ? end : addD(from, 6); return { from, to, label: churchLabel(from), items: items.filter(x => x.date <= to && x.end >= from) }; });
  const evs = store.get().events.filter(e => e.status !== 'cancelled' && (!did() || e.dept_id === did()) && e.start_date <= end && e.end_date >= start);
  const open = store.get().tasks.filter(k => k.status !== 'done' && evs.some(e => e.id === k.event_id)); const late = open.filter(k => k.due && k.due < t).length;
  const dd = Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(t + 'T00:00:00Z')) / 864e5);
  page('🕯️', `${y} 대림절·성탄절`, `${md(start)} ~ ${md(end)} · ${dd > 0 ? `성탄절까지 ${dd}일` : dd === 0 ? '오늘이 성탄절' : '성탄절이 지났어요'}`, `<div class="row noprint" style="margin-bottom:12px">${yearSel()}<button class="pri" data-act="newEvent">+ 행사</button><button data-act="newService">+ 예배</button><button data-guidepick="advent">대림절 가이드</button><button data-guidepick="christmas">성탄 발표회 가이드</button><button data-guidepick="outreach">나눔 가이드</button></div>
  <div class="statrow"><div class="card sc"><div class="k">기간 내 행사</div><div class="v">${evs.length}건</div></div><div class="card sc"><div class="k">남은 준비 업무</div><div class="v">${open.length}건</div><div class="s">${late ? `<span class="tag bad">기한 지남 ${late}건</span>` : '기한 지난 업무 없음'}</div></div><div class="card sc"><div class="k">일정·예배</div><div class="v">${items.length}건</div></div></div>
  ${weeks.map(w => `<section class="box" style="margin-top:16px"><div class="cardh"><h3>${esc(w.label)}</h3><span class="sub">${md(w.from)} ~ ${md(w.to)}</span></div><div class="cardb">${w.items.map(i => `<div class="sched" data-open="${i.type}/${i.id}"><div class="datebox"><small>${dow(i.date)}</small><b>${Number(i.date.slice(8))}</b></div><div class="what"><b>${typeIco(i)} ${esc(i.title)}</b><span>${i.end !== i.date ? esc(range(md(i.date), md(i.end))) : esc(i.time || '')}</span></div>${deptTag(i.dept_id)}</div>`).join('') || '<p class="mute small" style="margin:8px 12px">등록된 일정이 없어요.</p>'}</div></section>`).join('')}
  <div class="callout" style="margin-top:16px"><div class="sp"><b>교사가 확인할 점</b><ul><li>대림절·성탄 주일 이름은 감리회 성서일과로 계산한 값입니다. 교회·지방회 지침과 다르면 우리 교회 기준을 따르세요.</li><li>성탄 본문은 누가복음 1~2장, 마태복음 1~2장 등을 개역개정으로 직접 확인하세요.</li><li>행사별 시간·인원·안전 기준은 가이드의 예시를 고쳐 쓰세요.</li></ul></div></div>`);
}
function vEvents() {
  const all = store.get().events.filter(e => (!did() || e.dept_id === did()) && inScope(e.dept_id) && e.start_date.startsWith(String(UI.year))).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const prog = e => store.eventProgress(e.id, today()); const flt = ['upcoming', 'check'].includes(UI.evFilter) ? UI.evFilter : '';
  const list = flt === 'upcoming' ? all.filter(e => e.status === 'planned' && e.start_date >= today()) : flt === 'check' ? all.filter(e => { const p = prog(e); return e.status === 'planned' && p.open && (p.overdue || p.unassigned); }) : all;
  const others = store.get().events.filter(e => (!did() || e.dept_id === did()) && inScope(e.dept_id)).length - all.length;
  const dtag = e => { if (e.status !== 'planned') return ''; const p = prog(e); const parts = []; if (p.days >= 0 && p.days <= 60) parts.push(`<span class="tag ${p.days <= 7 ? 'warn' : ''}">${p.days === 0 ? '오늘' : 'D-' + p.days}</span>`); if (p.open) parts.push(`<span class="mute small">남은 업무 ${p.open}건</span>`); if (p.overdue) parts.push(`<span class="tag bad">기한 지남 ${p.overdue}건</span>`); if (p.open && p.unassigned) parts.push(`<span class="mute small">담당 미정 ${p.unassigned}건</span>`); return parts.length ? `<br>${parts.join(' ')}` : ''; };
  page('🎉', '행사', `${yearSel()} <span class="help mute small">행사를 누르면 준비 업무·참가·결산을 볼 수 있습니다.</span>`, `${fbar()}${overview().eventsByDept()}${(() => { const nx = store.get().events.filter(e => (!did() || e.dept_id === did()) && inScope(e.dept_id) && e.status === 'planned' && e.end_date >= today()).sort((a, b) => a.start_date.localeCompare(b.start_date))[0]; if (!nx) return ''; const p = prog(nx); const ds = p.days > 0 ? 'D-' + p.days : p.days === 0 ? '오늘' : '진행 중'; return `<a class="nextev noprint" href="#event/${nx.id}"><span class="dd">${ds}</span><span class="sp"><b>${esc(nx.title)}</b><span>${esc(range(md(nx.start_date), md(nx.end_date)))} · ${esc(nx.type)}${p.open ? ` · 남은 업무 ${p.open}건` : ' · 준비 업무 완료'}${p.overdue ? ` · 기한 지남 ${p.overdue}건` : ''}</span></span><span class="go">준비 보기</span></a>`; })()}<div class="row noprint evbar"><button class="pri" data-act="newEvent">+ 새 행사</button><button class="ghost" data-act="pdfEvents">PDF에서 가져오기</button><button class="ghost" data-go="#guides">진행 가이드</button><button class="ghost" data-go="#season">대림절·성탄절</button><span class="sp"></span><span class="seg" role="group" aria-label="행사 거르기">${[['', '전체'], ['upcoming', '다가오는 행사'], ['check', '준비 확인 필요']].map(([v, l]) => `<button class="sm ${flt === v ? 'on' : ''}" data-evflt="${v}" aria-pressed="${flt === v}">${l}</button>`).join('')}</span><button class="sm" data-evview="${UI.evView === 'tl' ? 'list' : 'tl'}" aria-pressed="${UI.evView === 'tl'}">타임라인 ${UI.evView === 'tl' ? '닫기' : '보기'}</button></div>${UI.evView === 'tl' ? '<section class="box ganttbox" aria-label="행사 타임라인"><div id="evgantt"></div></section>' : ''}
  <div class="tablewrap"><table class="t"><thead><tr><th>일정</th><th>행사</th><th class="hide-sm">부서</th><th class="num hide-sm">목표</th><th class="num hide-sm">신청</th><th class="num hide-sm">참석</th><th class="num hide-sm">지출</th><th>상태</th></tr></thead><tbody>${list.map(e => { const s = store.eventSummary(e.id); return `<tr class="link" data-open="event/${e.id}"><td>${esc(range(md(e.start_date), md(e.end_date)))}</td><td><a href="#event/${e.id}"><b>${esc(e.title)}</b></a><br><span class="mute small">${esc(e.type)}</span>${dtag(e)}${did() ? '' : `<span class="show-sm">${deptTag(e.dept_id)}</span>`}</td><td class="hide-sm">${deptTag(e.dept_id)}</td><td class="num hide-sm">${e.target_count || '-'}</td><td class="num hide-sm">${s.registered}</td><td class="num hide-sm">${s.attended}</td><td class="num hide-sm">${won(s.expense)}</td><td>${e.status === 'done' ? '<span class="tag ok">완료</span>' : e.status === 'cancelled' ? '<span class="tag bad">취소</span>' : '<span class="tag">예정</span>'}</td></tr>`; }).join('') || `<tr><td colspan="9">${flt && all.length ? emptyState(flt === 'check' ? '준비 확인이 필요한 행사가 없어요' : '다가오는 행사가 없어요', '위의 ‘전체’를 눌러 모든 행사를 볼 수 있어요.', '<button class="sm" data-evflt="">전체 보기</button>') : emptyState(others > 0 ? '이 해에는 행사가 없어요' : '아직 행사가 없어요', others > 0 ? `다른 해에 행사가 ${others}개 있어요. 위에서 연도를 바꿔 보세요.` : '예: 여름성경학교, 수련회, 성탄 발표회. ‘새 행사’에서 <b>예시로 시작</b>을 고르면 준비 업무와 마감일이 자동으로 만들어져요.', '<button class="sm pri" data-act="newEvent">+ 새 행사</button>')}</td></tr>`}</tbody></table></div>`);
  if (UI.evView === 'tl') ganttChart(document.getElementById('evgantt'), list.map(e => ({ id: 'e' + e.id, name: e.title, start: e.start_date, end: e.end_date, cls: 'g-' + (e.status || 'planned'), note: ((store.dept(e.dept_id) || {}).name || '') + ' · ' + e.type })), { mode: 'Week' });
}
function vEvent(id) {
  const e = store.ev(id); if (!e) { page('🎉', '행사', '', '<div class="callout bad">행사를 찾을 수 없습니다.</div>'); return; }
  const s = store.eventSummary(id); const tasks = store.get().tasks.filter(t => t.event_id === id); const parts = store.participants(id).sort((a, b) => (a.person.class_name || '').localeCompare(b.person.class_name || '', 'ko')); const tx = store.transactions({ eventId: id });
  page('🎉', e.title, `${deptTag(e.dept_id)} ${esc(e.type)}`, `${(() => { const b = bannerFor(e.type, e.title, e.dept_id); return `<div class="banner${b.src ? ' has-img' : ''}" style="--bn1:${b.c1};--bn2:${b.c2}">${b.src ? `<img src="${b.src}" alt="">` : ''}<span class="em">${b.em}</span><div><b>${esc(e.title)}</b><span class="t">${esc(range(e.start_date, e.end_date))}</span></div></div>`; })()}<div class="row noprint"><button data-go="#events">목록</button><button data-act="editEvent" data-id="${id}">수정</button><button data-act="applyTpl" data-id="${id}">예시 준비 업무 추가</button><button data-act="notice" data-kind="event" data-id="${id}">안내 문구</button><select data-evstatus="${id}">${[['planned', '예정'], ['done', '완료'], ['cancelled', '취소']].map(([v, l]) => `<option value="${v}"${e.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="sp"></span><button class="dng" data-act="delEvent" data-id="${id}">삭제</button></div>
  ${(() => { const p = store.eventProgress(id, today()); const ds = e.status !== 'planned' ? (e.status === 'done' ? '완료' : '취소') : p.days > 0 ? 'D-' + p.days : p.days === 0 ? '오늘' : (e.end_date >= today() ? '진행 중' : '끝남'); const over = e.expected_budget && s.expense > e.expected_budget;
    return `<div class="strip" role="group" aria-label="행사 요약"><div class="key"><div class="k">행사까지</div><div class="v">${ds}</div><div class="s">${esc(range(md(e.start_date), md(e.end_date)))}</div></div><div><div class="k">신청</div><div class="v">${s.registered}명</div><div class="s">목표 ${e.target_count ? e.target_count + '명' : '-'} · 참석 ${s.attended}명</div></div><div class="${p.overdue ? 'warn' : ''}"><div class="k">남은 준비 업무</div><div class="v">${p.open}건</div><div class="s">${p.overdue ? `<span class="tag bad">기한 지남 ${p.overdue}건</span>` : '기한 지난 업무 없음'}</div></div><div class="${over ? 'warn' : ''}"><div class="k">지출</div><div class="v">${won(s.expense)}</div><div class="s">예상 예산 ${won(e.expected_budget)}${over ? ' · 초과' : ''}</div></div></div>`; })()}
  ${(() => { const p = store.eventProgress(id, today()); if (e.status !== 'planned') return ''; if (!p.open) return `<div class="callout" style="margin-top:14px"><span class="ci">${IC.alert}</span><div class="sp">남은 준비 업무가 없어요.${p.days < 0 ? ' 행사가 끝났다면 아래에서 참석과 결산을 확인하세요.' : ''}</div></div>`; const n = p.next; const dl = n.due ? (n.due < today() ? `<span class="tag bad">${md(n.due)} · 기한 지남</span>` : n.due === today() ? '<span class="tag warn">오늘 마감</span>' : `<span class="tag">${md(n.due)}</span>`) : '<span class="tag">기한 없음</span>'; return `<div class="callout ${p.overdue ? 'warn' : ''}" style="margin-top:14px"><span class="ci">${IC.alert}</span><div class="sp"><b>다음 할 일</b> · ${esc(n.title)} ${dl}<br><span class="mute small">${p.days >= 0 ? (p.days === 0 ? '행사 당일' : `행사까지 D-${p.days}`) + ' · ' : ''}남은 업무 ${p.open}건${p.overdue ? ` · 기한 지남 ${p.overdue}건` : ''}${p.unassigned ? ` · 담당 미정 ${p.unassigned}건` : ''}</span></div><button class="sm" data-act="gotoTask" data-id="${n.id}">업무로 이동</button></div>`; })()}
  ${(() => { const past = e.status === 'planned' && e.end_date < today(); if (!past && !e.retro) return ''; const applied = parts.filter(p => p.status === 'applied').length; const st1 = applied === 0, st2 = !!e.settled, st3 = !!e.retro; const mk = (ok, t, body) => `<div class="todo"><span aria-hidden="true">${ok ? '✅' : '⬜'}</span><div class="sp"><b>${t}</b> <span class="tag ${ok ? 'ok' : ''}">${ok ? '완료' : '확인 필요'}</span><div class="mute small">${body}</div></div></div>`;
    const retro = e.retro ? `<div class="pad"><b>회고</b> <button class="sm ghost noprint" data-act="retro" data-id="${id}">수정</button>${retroList(e.retro)}</div>` : '';
    return `<section class="box" style="margin-top:14px"><div class="cardh"><h3>${past ? '행사 마무리' : '회고'}</h3>${past ? '<span class="help sub">끝난 행사를 정리하는 순서예요. 각 단계는 따로 확인할 수 있어요.</span>' : ''}</div><div class="cardb">${past ? mk(st1, '1. 참석 확정', st1 ? '신청 상태로 남은 사람이 없어요.' : `아래 ‘참가 현황’에서 신청 상태 ${applied}명을 참석 또는 취소로 바꿔 주세요.`) + mk(st2, '2. 결산 확인', `${tx.length}건의 거래가 연결돼 있어요. 영수증이 필요한 지출은 회계에서 연결하세요. <button class="sm noprint" data-act="settle" data-id="${id}" data-on="${st2 ? '0' : '1'}">${st2 ? '확인 취소' : '결산 확인했어요'}</button>`) + mk(st3, '3. 회고 작성', st3 ? '아래에 저장돼 있어요.' : `<button class="sm noprint" data-act="retro" data-id="${id}">회고 쓰기</button> 좋았던 점 / 아쉬운 점 / 교사 의견 / 다음에 개선할 사항`) + (st1 && st2 && st3 ? `<div class="row noprint" style="margin:10px 12px"><button class="pri" data-act="finishEvent" data-id="${id}">행사 완료로 표시</button></div>` : '') : ''}${retro}</div></section>`; })()}
  ${prevRetro('event', id)}
  <dl class="props" style="margin-top:14px"><dt>일정</dt><dd>${esc(range(e.start_date, e.end_date))}</dd><dt>장소</dt><dd>${esc(e.place) || '-'}</dd><dt>담당자</dt><dd>${esc(e.owner) || '-'}</dd><dt>목표 인원</dt><dd>${e.target_count || '-'}명</dd><dt>예상 예산</dt><dd>${won(e.expected_budget)}</dd>${e.note ? `<dt>메모</dt><dd>${esc(e.note)}</dd>` : ''}</dl>
  ${(() => { const mine = UI.evGuide && UI.evGuide.id === id; const gk = mine ? UI.evGuide.key : guideKeyFor(e); return `<h2>진행 가이드 <span class="mute small">이 행사를 어떻게 진행하면 좋을지 참고하세요</span></h2><details class="guide" ${mine ? 'open' : ''}><summary>${esc(GUIDES[gk].ico)} ${esc(GUIDES[gk].name)} 가이드 펼치기</summary>${guideHtml(gk, id)}</details>`; })()}
  <h2>준비 일정 타임라인 <button class="sm noprint" data-evtl="${id}" aria-pressed="${UI.evTl === id}">${UI.evTl === id ? '닫기' : '막대로 보기'}</button></h2>${UI.evTl === id ? '<section class="box ganttbox" aria-label="준비 일정 타임라인"><div id="tlgantt"></div><p class="help mute small" style="margin:6px 10px">업무는 마감일 하루를 표시해요. 막대를 누르면 내용이 보여요.</p></section>' : ''}
  <h2>준비할 일 <button class="sm" data-act="newTask" data-id="${id}">+ 추가</button></h2>${tasks.map(k => `<div id="task-${k.id}" class="todo ${k.status === 'done' ? 'done' : ''}"><input type="checkbox" data-task="${k.id}" ${k.status === 'done' ? 'checked' : ''} aria-label="완료"><span class="tt sp">${esc(k.title)} <span class="mute small">${esc(k.assignee)}</span></span>${k.due ? `<span class="tag ${k.status !== 'done' && k.due < today() ? 'bad' : ''}">${md(k.due)}</span>` : ''}<button class="sm ghost" data-act="delTask" data-id="${k.id}" aria-label="삭제">✕</button></div>`).join('') || emptyState('준비 업무가 없어요', '‘+ 추가’로 직접 적거나, 위의 ‘예시 준비 업무 추가’로 이 행사에 맞는 예시를 불러오세요.', '')}
  <h2>준비물 <button class="sm" data-act="newSupply" data-id="${id}">+ 추가</button></h2>${store.supplies(id).map(x => `<div class="todo ${x.done ? 'done' : ''}"><input type="checkbox" data-supply="${x.id}" ${x.done ? 'checked' : ''} aria-label="준비 완료"><span class="tt sp">${esc(x.name)}</span><button class="sm ghost" data-act="delSupply" data-id="${x.id}" aria-label="삭제">✕</button></div>`).join('') || '<p class="help mute small">준비물이 없어요. ‘+ 추가’로 적거나 행사 예시를 적용하면 채워져요.</p>'}
  <h2>참가 현황</h2><div class="cols3" style="margin-bottom:12px"><div class="card stat"><div class="v">${s.registered}<span class="mute small"> / 목표 ${e.target_count || '-'}</span></div><div class="l">신청 (취소 제외)</div></div><div class="card stat"><div class="v">${s.attended}</div><div class="l">실제 참석</div></div><div class="card stat"><div class="v">${s.first_time}</div><div class="l">처음 온 사람 · 취소 ${s.cancelled}</div></div></div>
  <div class="row noprint" style="margin-bottom:8px"><button data-act="addPart" data-id="${id}">+ 부서원 등록</button><button data-act="addNew" data-id="${id}">+ 처음 온 사람</button></div>
  <div class="tablewrap"><table class="t"><thead><tr><th>이름</th><th>반</th><th>구분</th><th>상태</th><th></th></tr></thead><tbody>${parts.map(p => `<tr><td>${esc(p.person.name)}${p.person.birth_year ? ` <span class="mute small">${p.person.birth_year}년생</span>` : ''}</td><td>${esc(p.person.class_name)}</td><td>${p.first_time ? '<span class="tag warn">처음</span>' : ''}</td><td><select data-pstat="${id}/${p.person_id}">${Object.entries(PST).map(([v, l]) => `<option value="${v}"${p.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td><td><button class="sm ghost" data-act="delPart" data-id="${id}/${p.person_id}">제외</button></td></tr>`).join('') || '<tr><td colspan="5" class="mute">참가자를 등록하세요.</td></tr>'}</tbody></table></div>
  <h2>결산 <button class="sm" data-act="newTx" data-ev="${id}">+ 지출·수입</button></h2><div class="cols3" style="margin-bottom:12px"><div class="card stat"><div class="v">${won(s.expense)}</div><div class="l">지출 (예상 예산 ${won(e.expected_budget)})</div></div><div class="card stat"><div class="v">${won(s.budget_remaining)}</div><div class="l">예산 잔액 (예산−지출)</div></div><div class="card stat"><div class="v" style="color:${s.net < 0 ? 'var(--red)' : 'var(--green)'}">${won(s.net)}</div><div class="l">수입·지출 차액 (수입 ${won(s.income)})</div></div></div>${txTable(tx)}`);
  if (UI.evTl === id) ganttChart(document.getElementById('tlgantt'), [{ id: 'ev', name: e.title, start: e.start_date, end: e.end_date, cls: 'g-event', note: '행사 기간' }, ...tasks.filter(k => k.due).map(k => ({ id: 't' + k.id, name: k.title, start: k.due, end: k.due, cls: k.status === 'done' ? 'g-done' : (k.due < today() ? 'g-late' : 'g-task'), note: (k.status === 'done' ? '완료' : '미완료') + (k.assignee ? ' · ' + k.assignee : '') }))], { mode: 'Day' });
}

// ----- 평가·회고(예배·행사 공통) -----
const retroList = r => `<dl class="props">${RETRO_FIELDS.map(([k, l]) => `<dt>${l}</dt><dd style="white-space:pre-wrap">${esc(r[k]) || '-'}</dd>`).join('')}</dl>`;
function prevRetro(kind, id) {
  const x = store.previousRetro(kind, id); if (!x) return '';
  return `<details class="guide noprint"><summary>지난 평가 참고: ${esc(md(x.date || x.start_date))} ${esc(x.title)}</summary>${retroList(x.retro)}<a href="#${kind}/${x.id}">그 ${kind === 'service' ? '예배' : '행사'} 열기</a></details>`;
}
function serviceRetro(s) {
  const past = s.date <= today();
  return `${prevRetro('service', s.id)}${s.retro || past ? `<h2>예배 평가 <button class="sm noprint" data-act="svRetro" data-id="${s.id}">${s.retro ? '수정' : '평가 쓰기'}</button></h2>${s.retro ? retroList(s.retro) : '<p class="mute small">예배 뒤에 좋았던 점과 다음에 개선할 것을 남기면 다음 준비 때 보여 드려요.</p>'}` : ''}`;
}
function retroForm(title, values, save) {
  form({ title, intro: '<p class="mute small">다음 준비 때 다시 봐요. 이름·연락처 같은 개인정보는 적지 마세요.</p>', values: values || {}, fields: RETRO_FIELDS.map(([k, l]) => ({ k, label: l, type: 'textarea' })), onSubmit: o => { guard(() => save(o), '평가를 저장했어요.'); render(); } });
}

// ----- 예배 -----
// 반복 입력: 같은 내용을 여러 날짜에 한 번에 만든다(예배·일정 공통)
const REPEAT_FIELDS = [{ k: 'repeat', label: '반복', type: 'select', options: REPEAT_RULES, hint: '‘매주’를 고르면 위 날짜부터 ‘반복 종료일’까지 같은 요일마다 한 번에 만들어져요(최대 104회). 이미 같은 이름·날짜가 있으면 건너뛰어요.' }, { k: 'until', label: '반복 종료일', type: 'date', hint: '반복할 때만 입력하세요. 예: 올해 마지막 주일.' }];
function seriesToast() { const s = store.lastSeries(); toast(s.made > 1 ? `${s.made}개를 한 번에 만들었어요.${s.skipped ? ` (이미 있는 ${s.skipped}개는 건너뜀)` : ''}${s.capped ? ' (한 번에 만들 수 있는 최대 104회까지만 만들었어요)' : ''}` : '저장했습니다.'); }
// 날짜 칸 아래에 그 날짜의 교회력(절기·주차)을 자동으로 보여 준다
// 성서일과(감리회 공식 표가 있는 해만): 구약·시편·서신·복음 본문 범위
function lectionHtml(ci) {
  if (!ci.readings) return '';
  const names = ['구약', '시편', '서신', '복음'];
  return `<div class="lect"><b>성서일과</b>${ci.readings.map(([n, v]) => `<div>${n ? `<span class="tag">${esc(n)}</span> ` : ''}${(v.length === 4 ? v.map((x, i) => (x.startsWith(names[i]) ? esc(x) : `${names[i]} ${esc(x)}`)) : v.map(esc)).join(' · ')}</div>`).join('')}<div class="mute small">기독교대한감리회 교회력과 성서일과 · 본문은 개역개정으로 확인하세요.</div></div>`;
}
function churchHint(d) {
  const inp = d.querySelector('[name=date]'); if (!inp) return; const note = document.createElement('div'); note.className = 'tplnote'; inp.closest('label').after(note);
  const show = () => { note.hidden = !/^\d{4}-\d{2}-\d{2}$/.test(inp.value); if (!note.hidden) { const i = churchInfo(inp.value); note.innerHTML = `<span class="lcdot" style="background:${i.colorHex}"></span><b>${esc(churchLabel(inp.value))}</b> <span class="mute">(${i.official ? '감리회 공식 교회력' : '교회력 자동 계산'} · 전례 색 ${esc(i.color)})</span>${i.range ? ` <span class="tag">${esc(i.range)}</span>` : ''}${lectionHtml(i)}`; } };
  inp.addEventListener('input', show); inp.addEventListener('change', show); show();
}
// 같은 날 비슷한 예배를 또 만들지 않게 알려 준다(막지는 않는다)
function dupHint(d, selfId) {
  const f = n => d.querySelector(`[name=${n}]`); const title = f('title'); if (!title) return;
  const box = document.createElement('p'); box.className = 'callout warn small'; box.hidden = true; box.setAttribute('role', 'status'); (title.closest('label') || title).after(box);
  const check = () => { const list = similarServices(store.services(Number(f('dept_id').value)), { date: f('date').value, title: title.value, time: f('time') ? f('time').value : '' }, selfId);
    box.hidden = !list.length; box.textContent = list.length ? `같은 날짜에 비슷한 예배가 있어요: ${list.map(x => `${x.title}${x.time ? ' ' + x.time : ''}`).join(', ')}. 다른 예배가 맞는지 확인하세요.` : ''; };
  ['dept_id', 'date', 'title', 'time'].forEach(n => { const el = f(n); if (el) { el.addEventListener('input', check); el.addEventListener('change', check); } }); check();
}
function serviceForm(v = {}) {
  const fields = [...(!v.id ? [{ k: 'tpl', label: '예배 순서 예시 (선택)', type: 'select', options: [['', '직접 입력'], ...Object.entries(SERVICE_TEMPLATES).map(([k, t]) => [k, t.name])], hint: '고르면 아래 ‘예배 순서’ 칸이 채워져요. 우리 교회에 맞게 고쳐 쓰세요.' }] : []),
    { k: 'dept_id', label: '부서', type: 'select', options: deptSelect() }, { k: 'title', label: '예배명', req: true, ph: '예: 어린이 주일예배' }, { k: 'kind', label: '구분', type: 'select', options: [['regular', '정기예배'], ['special', '특별예배']], hint: '출석부에는 정기예배만 나와요.' }, { k: 'date', label: '날짜', type: 'date', req: true }, { k: 'end', label: '끝나는 날 (여러 날이면)', type: 'date', hint: '시험 기간처럼 며칠 이어지면 적으세요. 행사가 겹치면 알려 줘요.' }, { k: 'time', label: '시간', type: 'time' }, { k: 'place', label: '장소' }, { k: 'owner', label: '담당자', hint: '장소·담당자가 같은 일정이 겹치면 통합 일정에서 알려 줘요.' }, ...(!v.id ? REPEAT_FIELDS : []),
    { k: 'scripture', label: '성경 본문 (개역개정, 장·절)', ph: '예: 시편 23:1-6', hint: '직접 입력하는 칸이에요. 개역개정 본문을 확인하세요.' }, { k: 'sermon_title', label: '설교 제목' }, { k: 'leader', label: '담당자' }, { k: 'order_text', label: '예배 순서', type: 'textarea', ph: '줄마다 한 순서씩' }];
  form({ title: v.id ? '예배 수정' : '예배 추가', values: { dept_id: newDept(), date: today(), kind: 'regular', repeat: 'none', ...v }, fields,
    onOpen: d => { churchHint(d); dupHint(d, v.id); const sel = d.querySelector('[name=tpl]'); if (!sel) return; sel.onchange = () => { const t = SERVICE_TEMPLATES[sel.value]; if (!t) return; const o = d.querySelector('[name=order_text]'); if (!o.value.trim() || o.dataset.auto === '1') { o.value = t.order; o.dataset.auto = '1'; } if (sel.value === 'special') d.querySelector('[name=kind]').value = 'special'; }; },
    onSubmit: o => { const id = store.saveService({ ...v, ...o, dept_id: Number(o.dept_id) }); if (!v.id) { const ls = store.lastSeries(); seriesToast(); location.hash = ls.made > 1 ? '#services' : `#service/${id}`; }
      // 공과가 배치된 주일에 다른(특별) 예배를 넣으면: 바꾸지 않고 한 주씩 밀지 묻는다
      if (!v.id && o.kind === 'special') { const reg = store.services(Number(o.dept_id)).find(x => x.date === o.date && x.kind === 'regular' && x.lesson); if (reg) setTimeout(async () => { if (await ask(`${md(o.date)}에는 공과 ‘${lessonLabel(reg.lesson)}’가 배치돼 있어요.\n이 주는 공과를 쉬고, 뒤의 공과를 한 주씩 밀까요? (‘취소’하면 그대로 둬요)`, '한 주씩 밀기')) { const r = store.shiftLesson(reg.id); toast(`공과 ${r.moved}개를 한 주씩 밀었어요. 마지막 공과는 ${md(r.until)}에 들어갔어요.`); render(); } }, 300); } } });
}
async function delServices(ids) {
  const S = store.get(); const set = new Set(ids); if (!set.size) { toast('삭제할 예배를 골라 주세요.', true); return; }
  const att = S.attendance.filter(a => set.has(a.service_id)).length;
  if (!(await ask(`예배 ${set.size}개를 삭제할까요?${att ? `\n연결된 출석 기록 ${att}건도 함께 지워져요.` : ''}\n되돌릴 수 없어요.`, `${set.size}개 삭제`))) return;
  const n = guard(() => store.deleteServices([...set])); UI.svPick = false; UI.svSel = new Set(); render(); if (n) toast(`예배 ${n}개를 삭제했어요.`);
}
function vServices() {
  const list = store.services(did()).filter(s => inScope(s.dept_id) && s.date.startsWith(String(UI.year)));
  UI.svList = list.map(s => s.id); const pick = !!UI.svPick && list.length > 0; UI.svSel = new Set([...(UI.svSel || [])].filter(i => UI.svList.includes(i)));
  const pickBar = pick ? `<div class="row noprint svbar"><label class="row" style="gap:6px"><input type="checkbox" data-svall${UI.svSel.size === list.length ? ' checked' : ''}> 전체 선택</label><span class="mute small" id="svcount" aria-live="polite">${UI.svSel.size}개 선택</span><span class="sp"></span><button class="dng" data-act="svDelSel">선택 삭제</button><button class="ghost dng" data-act="svDelAll">전체 삭제 (${list.length}개)</button><button data-act="svPick">취소</button></div><p class="mute small noprint">지금 목록(${UI.year}년${did() ? ' · ' + esc((store.dept(did()) || {}).name) : ''})의 예배만 대상이에요.</p>` : '';
  const others = store.services(did()).filter(s => inScope(s.dept_id)).length - list.length;
  const att = list.filter(s => s.kind === 'regular').map(s => ({ date: s.date, c: store.attendanceCount(s.id) })).filter(x => x.c.recorded).reduce((m, x) => { m.set(x.date, (m.get(x.date) || 0) + x.c.present); return m; }, new Map()); // 같은 날 예배가 여러 개(부서 전체 보기)면 합계로 그린다
  const attPts = [...att].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
  const nextSv = store.services(did()).filter(s => !s.cancelled && inScope(s.dept_id) && s.date >= today()).sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)))[0];
  const nextSvHtml = nextSv ? (() => { const ci = churchInfo(nextSv.date); const n = Math.round((Date.parse(nextSv.date + 'T00:00:00Z') - Date.parse(today() + 'T00:00:00Z')) / 864e5); const miss = [!nextSv.scripture ? '성경 본문' : '', !nextSv.sermon_title ? '설교 제목' : '', !String(nextSv.order_text || '').trim() ? '순서' : ''].filter(Boolean);
    return `<a class="nextsv noprint" href="#service/${nextSv.id}" style="--lc:${LITU_HEX[ci.color] || '#3f9d5f'}"><span class="dd">${n === 0 ? '오늘' : 'D-' + n}</span><span class="sp"><b>${esc(nextSv.title)}</b><span>${esc(md(nextSv.date))} ${esc(nextSv.time || '')} · ${esc(churchLabel(nextSv.date))}${nextSv.sermon_title ? ' · ' + esc(nextSv.sermon_title) : ''}</span>${miss.length ? `<span class="miss">비어 있는 항목: ${miss.join(', ')}</span>` : ''}</span><span class="go">예배 열기</span></a>`; })() : '';
  page('⛪', '예배', `${yearSel()}`, `${fbar()}${overview().servicesByDept()}${nextSvHtml}<div class="row noprint" style="margin-bottom:12px"><button class="pri" data-go="#checkin">출석 체크</button><button data-act="newService">+ 새 예배</button>${store.curricula().length ? '<button data-act="bulkLesson">공과 일괄 배치</button>' : ''}<button data-go="#worship">예배 순서지</button><button data-go="#sermon">설교 작업대</button><button data-act="briefNext">이번 주 교사 브리핑</button><button data-act="familyNext">가정 메시지</button><button data-go="#curricula">교재·공과 연간 배치</button><button class="ghost" data-act="pdfServices">PDF에서 가져오기</button>${list.length && !pick ? '<button class="ghost" data-act="svPick">선택·삭제</button>' : ''}</div>${pickBar}${attPts.length >= 2 ? '<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>출석 추이</h3><span class="sub">출석을 기록한 정기예배 최근 ' + attPts.length + '회' + (UI.dept === 'all' ? ' · 같은 날 예배는 합계' : '') + '</span></div><div class="cardb"><div id="attchart"></div><details class="noprint" style="margin-top:8px"><summary class="small">표로 보기</summary><table class="t"><thead><tr><th>날짜</th><th class="num">출석(명)</th></tr></thead><tbody>' + attPts.map(p => '<tr><td>' + md(p.date) + '</td><td class="num">' + p.value + '</td></tr>').join('') + '</tbody></table></details></div></section>' : ''}<div class="tablewrap"><table class="t"><thead><tr>${pick ? '<th><span class="vh">선택</span></th>' : ''}<th>날짜</th><th>예배</th><th>교회력</th><th>부서</th><th>설교 제목</th><th class="hide-sm">공과</th><th class="num">출석</th><th>상태</th></tr></thead><tbody>${list.map(s => { const c = store.attendanceCount(s.id); return `<tr ${pick ? `class="svpickrow"` : `class="link" data-open="service/${s.id}"`}>${pick ? `<td><input type="checkbox" data-svsel="${s.id}"${UI.svSel.has(s.id) ? ' checked' : ''} aria-label="${esc(md(s.date))} ${esc(s.title)} 선택"></td>` : ''}<td>${md(s.date)} <span class="mute small">${esc(s.time)}</span></td><td><b>${esc(s.title)}</b> ${s.kind === 'special' ? '<span class="tag warn">특별</span>' : ''}</td><td><span class="lcdot" style="background:${churchInfo(s.date).colorHex}"></span>${esc(churchLabel(s.date))}</td><td>${deptTag(s.dept_id)}</td><td>${esc(s.sermon_title)}</td><td class="hide-sm small">${s.lesson ? esc(lessonLabel(s.lesson)) : s.lesson_hold ? '<span class="tag warn">공과 쉼</span>' : ''}</td><td class="num">${c.recorded ? c.present + '명' : '<span class="mute">–</span>'}</td><td>${(x => `<span class="tag ${x[0]}">${x[1]}</span>`)(serviceStatus(s, attendanceSummary(s, store.get().people, store.get().attendance, today()), today()))}</td></tr>`; }).join('') || `<tr><td colspan="8">${emptyState(others > 0 ? '이 해에는 예배가 없어요' : '아직 예배가 없어요', others > 0 ? `다른 해에 예배가 ${others}개 있어요. 위에서 연도를 바꿔 보세요.` : '예배를 만들고 눌러서 출석을 체크해요. ‘예시로 시작’을 고르면 예배 순서가 채워지고, ‘반복’을 매주로 하면 한 해 주일예배를 한 번에 만들 수 있어요.', '<button class="sm pri" data-act="newService">+ 예배 만들기</button>')}</td></tr>`}</tbody></table></div>`);
  if (attPts.length >= 2) lineChart(document.getElementById('attchart'), attPts, { label: '출석', color: getComputedStyle(document.body).getPropertyValue('--primary').trim() || '#2f7d4f' });
}
const AT = { cls: '', q: '', id: null };
const ONE = { on: null, sid: null, pid: null, advance: false, step: 0 }; // 출석 ‘한 명씩’ 모드(MB12.92): 휴대폰은 기본, 다른 기기는 버튼으로
const oneMode = () => (ONE.on === null ? window.innerWidth <= 860 : ONE.on);
// 이름 검색은 화면만 걸러 낸다(다시 그리지 않아 검색칸의 입력 위치가 그대로 남는다)
// ----- 출석 명단: 선생님(반)별 묶음과 ‘한 화면’ 맞춤(MB12.20) -----
// 같은 반(class_name)에 있는 교사가 그 반의 선생님이다. 교사 → 봉사자 → 아이 순으로 한 묶음에 보여 준다.
function attGroups(list) {
  const m = new Map(); for (const p of list) { const k = p.class_name || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(p); }
  const rank = p => (p.kind === 'teacher' ? 0 : p.kind === 'volunteer' ? 1 : 2);
  return [...m].map(([cls, ps]) => { const all = ps.slice().sort((a, b) => rank(a) - rank(b)); return { cls, staff: all.filter(p => p.kind === 'teacher'), all }; })
    .sort((a, b) => (!a.cls) - (!b.cls)); // 반이 없는 묶음은 맨 뒤
}
function attBoard(s, id, shown, att, visIds, fit) {
  const groups = attGroups(shown); const tag = p => (p.kind === 'teacher' ? '<span class="mute small"> 교사</span>' : p.kind === 'volunteer' ? '<span class="mute small"> 봉사자</span>' : '');
  const nm = p => (p.display === p.name ? p.name : `${p.name} (${p.birth_year ? p.birth_year + '년생' : '#' + p.id})`); // 반으로 묶었으니 반 이름은 빼고, 동명이인만 구분
  const row = p => `<label class="att-row ${att.get(p.id) ? 'on' : ''}" data-pid="${p.id}"${visIds.has(p.id) ? '' : ' hidden'}><span class="who"><span class="avatar dk-${dk(s.dept_id)}">${esc(p.name.slice(0, 1))}</span><span style="min-width:0"><b>${esc(nm(p))}${tag(p)}</b></span></span><span class="chk"><input type="checkbox" data-att="${id}/${p.id}" ${att.get(p.id) ? 'checked' : ''} aria-label="${esc(p.name)} 출석"><i><span class="y">✓ 출석</span><span class="n">출석</span></i></span></label>`;
  const head = g => { const names = g.staff.map(p => p.name).join('·'); const kids = g.all.filter(p => p.kind !== 'teacher' && p.kind !== 'volunteer').length;
    return `<header><span class="gt"><b>${names ? esc(names) + ' 선생님' : esc(g.cls || '반 미정')}</b><span class="mute small">${names ? esc(g.cls || '반 미정') + ' · ' : ''}학생·부원 ${kids}명</span></span><span class="gc tag" data-gc></span></header>`; };
  const body = groups.map(g => `<section class="att-group">${head(g)}${g.all.map(row).join('')}</section>`).join('')
    || emptyState('명단이 없어요', '인원·출석에서 이 부서의 인원을 먼저 등록하세요.', '<button class="sm pri" data-go="#people">인원 등록하러 가기</button>');
  return `<div class="att-board${fit ? ' fit' : ''}">${body}</div>`;
}
// 묶음마다 ‘출석 n/전체’ 표시와, 검색으로 비게 된 묶음 숨기기
function paintGroupCounts() {
  $$('.att-group').forEach(g => { const rows = $$('.att-row', g).filter(r => !r.hidden); g.hidden = !rows.length; const on = rows.filter(r => r.classList.contains('on')).length; const gc = $('[data-gc]', g); if (gc) { gc.textContent = `${on}/${rows.length}`; gc.className = `gc tag${rows.length && on === rows.length ? ' ok' : ''}`; } });
}
// 한 화면 맞춤: 묶음을 몇 줄로 놓을지 정하고, 줄 높이를 화면 높이에 맞춘다(너무 많으면 최소 높이에서 스크롤)
function fitAtt() {
  paintGroupCounts(); const b = $('.att-board.fit'); if (!b) return; const groups = $$('.att-group', b).filter(g => !g.hidden); if (!groups.length) return;
  const gap = 10; const minW = 150; const maxN = Math.max(1, Math.min(groups.length, Math.floor((b.clientWidth + gap) / (minW + gap))));
  const rows = groups.map(g => $$('.att-row', g).filter(r => !r.hidden).length); const top = b.getBoundingClientRect().top + window.scrollY; let best = null;
  for (let n = 1; n <= maxN; n++) { // 열 개수마다 줄 높이를 계산해 가장 크게 나오는 쪽을 고른다(같으면 열이 적은 쪽)
    let units = 0, chunks = 0; for (let i = 0; i < groups.length; i += n) { units += Math.max(...rows.slice(i, i + n)) + 2; chunks++; }
    const h = Math.floor((window.innerHeight - top - 18 - (chunks - 1) * gap - chunks * 2) / units); if (!best || h > best.h) best = { n, h };
  }
  const phone = window.innerWidth <= 860; // 휴대폰: 한 손으로 누르기 쉽게 줄을 크게, 칸은 한 줄에 최대 두 개
  b.style.gridTemplateColumns = `repeat(${phone ? Math.min(2, Math.max(1, Math.floor(b.clientWidth / 170))) : best.n}, minmax(0, 1fr))`; b.style.setProperty('--rowh', `${phone ? 52 : Math.max(32, Math.min(52, best.h))}px`);
}
let resizeQueued = false;
window.addEventListener('resize', () => { if (resizeQueued) return; resizeQueued = true; requestAnimationFrame(() => { resizeQueued = false; if ($('.att-board.fit')) fitAtt(); }); const bar = $('#demo-bar'); if (bar) document.documentElement.style.setProperty('--barh', bar.hidden ? '0px' : `${bar.offsetHeight}px`); });

// 출석 현황(출석부 아래에 고정): 출석·결석·미기록·새가족. 휴대폰에서 엄지가 닿는 아래쪽에 둔다.
function attFootHtml(s) {
  const a = attendanceSummary(s, store.get().people, store.get().attendance, today());
  return `<dl class="attstat"><div><dt>출석</dt><dd class="ok">${a.present}</dd></div><div><dt>결석</dt><dd>${a.absent}</dd></div><div><dt>미기록</dt><dd>${a.unrecorded.length}</dd></div><div><dt>새가족</dt><dd>${a.newPresent}/${a.newTotal}</dd></div></dl><button class="pri" data-act="attFinish" data-id="${s.id}">${a.unrecorded.length ? '출석 마감' : '현황 보기'}</button>`;
}
async function attFinish(id) {
  const s = store.service(id); let a = attendanceSummary(s, store.get().people, store.get().attendance, today());
  if (a.unrecorded.length) { if (!(await ask(`아직 기록하지 않은 ${a.unrecorded.length}명을 결석으로 적고 마감할까요?\n나중에 이름을 누르면 언제든 고칠 수 있어요.`, '결석으로 마감'))) return; store.setAttendanceBulk(id, a.unrecorded.map(p => p.id), false, { onlyUnrecorded: true }); render(); a = attendanceSummary(s, store.get().people, store.get().attendance, today()); }
  const d = modal(`<div class="dlg"><h3>${esc(s.title)} 출석 현황</h3><p class="mute small">${md(s.date)} ${esc(s.time || '')}</p><dl class="attstat big"><div><dt>출석</dt><dd class="ok">${a.present}</dd></div><div><dt>결석</dt><dd>${a.absent}</dd></div><div><dt>명단</dt><dd>${a.total}</dd></div><div><dt>새가족 출석</dt><dd>${a.newPresent}/${a.newTotal}</dd></div></dl>
    ${a.absentees.length ? `<h4>결석한 사람</h4><div class="absent">${a.absentees.map(p => `<button class="sm" data-p="${p.id}">${esc(p.name)}</button>`).join('')}</div><p class="fine">이름을 누르면 심방·연락 기록을 남길 수 있어요.</p>` : '<p>결석한 사람이 없어요.</p>'}
    <div class="dlg-foot"><button data-x>닫기</button><button class="pri" data-done>홈으로</button></div></div>`);
  $('[data-x]', d).onclick = () => d.close(); $('[data-done]', d).onclick = () => { d.close(); location.hash = '#home'; };
  $$('[data-p]', d).forEach(b => { b.onclick = () => { d.close(); ACT.personVisits({ id: b.dataset.p }); }; });
}
function attOneHtml(s, id, order, att) {
  if (!order.length) return emptyState('명단이 없어요', '인원·출석에서 이 부서의 인원을 먼저 등록하세요.', '<button class="sm pri" data-go="#people">인원 등록하러 가기</button>');
  if (ONE.sid !== id) { ONE.sid = id; ONE.pid = null; }
  let idx = order.findIndex(p => p.id === ONE.pid);
  if (idx < 0) { idx = order.findIndex(p => !att.has(p.id)); if (idx < 0) idx = 0; }
  else if (ONE.advance) { const n = order.length; let k = -1; for (let i = 1; i < n; i++) { const j = (idx + i) % n; if (!att.has(order[j].id)) { k = j; break; } } idx = k >= 0 ? k : Math.min(idx + 1, n - 1); }
  else if (ONE.step) idx = Math.max(0, Math.min(order.length - 1, idx + ONE.step));
  ONE.advance = false; ONE.step = 0; const p = order[idx]; ONE.pid = p.id;
  const rec = order.filter(x => att.has(x.id)).length; const st = att.has(p.id) ? (att.get(p.id) ? '출석으로 기록됨' : '결석으로 기록됨') : '아직 기록 전이에요';
  const nm = p.display === p.name ? p.name : `${p.name} (${p.birth_year ? p.birth_year + '년생' : '#' + p.id})`;
  const sub = [p.class_name, p.kind === 'teacher' ? '교사' : p.kind === 'volunteer' ? '봉사자' : ''].filter(Boolean).map(esc).join(' · ');
  const cur = att.has(p.id) ? att.get(p.id) : null;
  return `<div class="att-one"><div class="att-prog" aria-hidden="true">${order.map((x, i) => `<i class="${att.has(x.id) ? (att.get(x.id) ? 'p' : 'a') : ''}${i === idx ? ' cur' : ''}"></i>`).join('')}</div>
    <p class="mute small" aria-live="polite">${idx + 1}번째 / ${order.length}명 · 기록 ${rec}명</p>
    <div class="att-card"><span class="avatar dk-${dk(s.dept_id)}">${esc(p.name.slice(0, 1))}</span><h2>${esc(nm)}</h2>${sub ? `<p class="mute">${sub}</p>` : ''}<p class="st">${st}</p>
      <div class="att-big"><button class="pri${cur === true ? ' sel' : ''}" data-act="attOne" data-id="${id}" data-p="${p.id}" data-v="1" aria-pressed="${cur === true}">출석</button><button class="${cur === false ? 'sel' : ''}" data-act="attOne" data-id="${id}" data-p="${p.id}" data-v="0" aria-pressed="${cur === false}">결석</button></div></div>
    <div class="att-nav"><button data-act="attNav" data-d="-1" ${idx ? '' : 'disabled'}>이전</button><button data-act="attNav" data-d="1" ${idx < order.length - 1 ? '' : 'disabled'}>건너뛰기</button></div></div>`;
}
function vAtt(id) {
  const s = store.service(id); if (!s) { page('✅', '출석', '', '<div class="callout bad">예배를 찾을 수 없습니다.</div>'); return; }
  const people = store.people({ deptId: s.dept_id }); const classes = [...new Set(people.map(p => p.class_name).filter(Boolean))]; const att = new Map(store.get().attendance.filter(a => a.service_id === id).map(a => [a.person_id, a.present]));
  syncAttendanceFilter(AT, id, classes); if (oneMode()) AT.q = ''; const shown = inClass(people, AT.cls); const vis = visiblePeople(people, AT); const visIds = new Set(vis.map(p => p.id)); const c = store.attendanceCount(id);
  // 한 명씩: 출석·결석 버튼이 첫 화면에 들어오도록 도구는 카드 아래에 둔다
  if (oneMode()) { page('✅', `${s.title} 출석`, `${deptTag(s.dept_id)} ${md(s.date)} ${esc(s.time)}`, `${classes.length ? `<div class="row noprint attbar"><span class="seg att-classes" role="group" aria-label="반 거르기"><button class="sm ${!AT.cls ? 'on' : ''}" data-cls="" aria-pressed="${!AT.cls}">전체</button>${classes.map(x => `<button class="sm ${AT.cls === x ? 'on' : ''}" data-cls="${esc(x)}" aria-pressed="${AT.cls === x}">${esc(x)}</button>`).join('')}</span></div>` : ''}
  ${attOneHtml(s, id, attGroups(inClass(people, AT.cls)).flatMap(g => g.all), att)}
  <div class="row noprint atttools"><button data-act="attMode" data-v="list">명단으로 보기</button><button data-act="allPresent" data-id="${id}" id="att-all" ${vis.length ? '' : 'disabled'}>보이는 ${vis.length}명 전원 출석</button><button data-act="newPersonHere" data-id="${id}">+ 새 사람</button><button data-go="#service/${id}">예배</button></div>
  <div class="attfoot noprint" id="attfoot">${attFootHtml(s)}</div>`);
    if (!$('#main').classList.contains('kept')) window.scrollTo(0, 0); return; }
  page('✅', `${s.title} 출석`, `${deptTag(s.dept_id)} ${md(s.date)} ${esc(s.time)}`, `<div class="row noprint attbar"><button data-go="#service/${id}">예배</button><h2 id="att-sec" class="attsum">출석 <span class="tag ok">출석 ${c.present}명</span> <span class="tag">기록 ${c.recorded}명</span></h2><span class="seg att-classes" role="group" aria-label="반 거르기"><button class="sm ${!AT.cls ? 'on' : ''}" data-cls="" aria-pressed="${!AT.cls}">전체</button>${classes.map(x => `<button class="sm ${AT.cls === x ? 'on' : ''}" data-cls="${esc(x)}" aria-pressed="${AT.cls === x}">${esc(x)}</button>`).join('')}</span><input type="search" id="att-q" data-attq placeholder="이름으로 찾기" aria-label="출석 명단에서 이름 찾기" value="${esc(AT.q)}" autocomplete="off" style="max-width:170px"><span class="sp"></span><button data-act="allPresent" data-id="${id}" id="att-all" ${vis.length ? '' : 'disabled'}>보이는 ${vis.length}명 전원 출석</button><button data-act="newPersonHere" data-id="${id}">+ 새 사람</button><button data-act="attMode" data-v="one">한 명씩 기록</button></div><span id="att-scope" class="mute small noprint" aria-live="polite">${esc(scopeText(people, AT))}</span>
  ${attBoard(s, id, shown, att, visIds, true)}
  <div class="attfoot noprint" id="attfoot">${attFootHtml(s)}</div>`);
  if (!$('#main').classList.contains('kept')) window.scrollTo(0, 0); fitAtt();
}

function paintAttSearch() {
  const s = store.service(Number(AT.id)); if (!s || !$('#att-q')) return; const people = store.people({ deptId: s.dept_id }); const vis = visiblePeople(people, AT); const ids = new Set(vis.map(p => p.id));
  $$('.att-board label[data-pid]').forEach(l => { l.hidden = !ids.has(Number(l.dataset.pid)); });
  $('#att-scope').textContent = scopeText(people, AT); const b = $('#att-all'); if (b) { b.disabled = !vis.length; b.textContent = `보이는 ${vis.length}명 전원 출석`; } fitAtt();
}
function attTags(id) {
  const x = store.serviceStat(id); const n = x.recorded.size; const left = x.enrolled.size - n;
  return `<span class="tag">결석 ${n - x.present.size}명</span> <span class="tag ${n && left ? 'warn' : ''}">미기록 ${left}명</span> <span class="tag">재적 ${x.enrolled.size}명${x.estimated ? '(추정)' : ''}</span> <span class="tag">${n ? `출석률 ${Math.round(x.present.size / n * 100)}%(기록자) · 재적 대비 ${Math.round(x.present.size / x.enrolled.size * 100)}% · 기록 완료 ${left > 0 ? Math.min(99, Math.round(n / x.enrolled.size * 100)) : 100}%` : '기록 없음'}</span>${n && left > 0 ? ' <span class="tag warn">잠정 집계</span>' : ''}`;
}
function vService(id) {
  const s = store.service(id); if (!s) { page('⛪', '예배', '', '<div class="callout bad">예배를 찾을 수 없습니다.</div>'); return; }
  const people = store.people({ deptId: s.dept_id }); const classes = [...new Set(people.map(p => p.class_name).filter(Boolean))]; const att = new Map(store.get().attendance.filter(a => a.service_id === id).map(a => [a.person_id, a.present]));
  syncAttendanceFilter(AT, id, classes); const shown = inClass(people, AT.cls); const vis = visiblePeople(people, AT); const visIds = new Set(vis.map(p => p.id)); const c = store.attendanceCount(id);
  const sst = serviceStatus(s, attendanceSummary(s, store.get().people, store.get().attendance, today()), today());
  page('⛪', s.title, `<span class="tag ${sst[0]}">${sst[1]}</span> ${deptTag(s.dept_id)} ${md(s.date)} ${esc(s.time)} ${esc(s.place)} · ${esc(churchLabel(s.date))}`, `<div class="row noprint"><button data-go="#services">목록</button><button class="pri" data-go="#att/${id}">출석 체크(한 화면)</button><button data-act="orderEdit" data-id="${id}">순서 짜기</button><button data-act="sermonForService" data-id="${id}">설교 준비</button><button data-go="#brief/${id}">교사 브리핑</button><button data-act="familyMsg" data-id="${id}">가정 메시지</button><details class="more"><summary>더 보기 ▾</summary><div class="menu"><button data-act="editService" data-id="${id}">수정</button><button data-act="cloneService" data-id="${id}">다음 예배로 복제</button><button data-act="cancelService" data-id="${id}">${s.cancelled ? '예배 취소 되돌리기' : '예배 취소(휴회)'}</button><button data-act="notice" data-kind="service" data-id="${id}">안내 문구</button><button data-act="print">인쇄</button>${store.seriesCount('service', id) > 1 ? `<button data-act="delSeries" data-kind="service" data-id="${id}">이 날짜부터 반복 ${store.seriesCount('service', id)}개 삭제</button>` : ''}<button class="dng" data-act="delService" data-id="${id}">예배 삭제</button></div></details></div>
  <section class="svhero" style="--lc:${LITU_HEX[churchInfo(s.date).color] || '#3f9d5f'}"><div class="lc"><span class="lcdot" style="background:var(--lc)"></span>${esc(churchLabel(s.date))} <span class="mute small">(${churchInfo(s.date).official ? '감리회 공식 표' : '자동 계산'} · 전례 색 ${esc(churchInfo(s.date).color)})</span></div>${churchInfo(s.date).readings ? `<div class="lcread">${lectionHtml(churchInfo(s.date))}</div>` : ''}<div class="sv-main"><div><div class="k">성경 본문</div><div class="v">${esc(s.scripture) || '<span class="mute">미정</span>'}</div></div><div><div class="k">설교 제목</div><div class="v">${esc(s.sermon_title) || '<span class="mute">미정</span>'}</div></div></div></section>
  ${lessonBlock(s)}
  ${growthBlock(s)}
  <dl class="props" style="margin-top:14px"><dt>담당</dt><dd>${esc(s.leader) || '-'}</dd>${s.order_items && s.order_items.length ? '' : `<dt>순서</dt><dd style="white-space:pre-wrap">${esc(s.order_text) || '-'}</dd>`}</dl>
  ${orderBlock(s)}
  ${serviceRetro(s)}
  <h2 id="att-sec">출석 체크 <span class="tag ok">출석 ${c.present}명</span> ${attTags(id)}</h2><p class="help mute small noprint">이름을 누르면 바로 저장됩니다. 같은 회차에서 한 사람은 한 번만 집계되고, 복제한 예배의 출석은 비어 있습니다.</p>
  <div class="row noprint" style="margin-bottom:10px"><button data-go="#att/${id}">한 화면으로 보기</button><span class="seg att-classes" role="group" aria-label="반 거르기"><button class="sm ${!AT.cls ? 'on' : ''}" data-cls="" aria-pressed="${!AT.cls}">전체</button>${classes.map(x => `<button class="sm ${AT.cls === x ? 'on' : ''}" data-cls="${esc(x)}" aria-pressed="${AT.cls === x}">${esc(x)}</button>`).join('')}</span><span class="sp"></span><button data-act="allPresent" data-id="${id}" id="att-all" ${vis.length ? '' : 'disabled'}>보이는 ${vis.length}명 전원 출석</button><button data-act="newPersonHere" data-id="${id}">+ 새 사람</button></div>
  <div class="row noprint" style="margin-bottom:10px"><input type="search" id="att-q" data-attq placeholder="이름으로 찾기" aria-label="출석 명단에서 이름 찾기" value="${esc(AT.q)}" autocomplete="off" class="namesearch"><span class="mute small" id="att-scope" aria-live="polite">${esc(scopeText(people, AT))}</span></div>
  ${attBoard(s, id, shown, att, visIds, false)}`);
}

// ----- 부서 사역(MB12): 주간 체크·달란트, 가정 안내문, 시험 기간, 새가족 정착, 장기 부재 -----
function growthBlock(s) {
  const checks = store.checks(s.dept_id); if (!checks.length) return '';
  const people = store.people({ deptId: s.dept_id }).filter(p => !AT.cls || p.class_name === AT.cls); if (!people.length) return '';
  const g = store.growthOf(s.id); const pts = checks.some(c => c.points);
  return `<h2>주간 체크 <span class="mute small">${checks.map(c => esc(c.label) + (c.points ? ` ${c.points}점` : '')).join(' · ')}</span> <button class="sm noprint" data-go="#ministry">항목·합계 보기</button></h2>
  <div class="tablewrap"><table class="t growth"><thead><tr><th>이름 (반)</th>${checks.map(c => `<th class="c">${esc(c.label)}</th>`).join('')}${pts ? '<th class="num">이번 주</th>' : ''}</tr></thead><tbody>${people.map(p => { const items = g.get(p.id) || []; const sum = checks.filter(c => items.includes(c.key)).reduce((a, c) => a + c.points, 0);
    return `<tr><td><b>${esc(p.display)}</b> <span class="mute small">${esc(p.class_name)}</span></td>${checks.map(c => `<td class="c"><input type="checkbox" data-growth="${s.id}/${p.id}/${c.key}"${items.includes(c.key) ? ' checked' : ''} aria-label="${esc(p.name)} ${esc(c.label)}"></td>`).join('')}${pts ? `<td class="num">${sum ? sum + '점' : '-'}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>`;
}
function vMinistry() {
  if (!did()) return overview().ministry();
  const d = workDept(); const kind = dk(d); const t = today(); const y = t.slice(0, 4); const T = store.growthTotals(d, `${y}-01-01`, `${y}-12-31`); const pts = T.checks.some(c => c.points);
  const deptTabs = `<div class="tabs">${store.depts().map(x => `<a data-dept="${x.id}" class="${x.id === d ? 'on' : ''}">${esc(x.name)}</a>`).join('')}</div>`;
  const checkSec = `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>주간 체크${pts ? '·달란트' : ''}</h3><span class="sub">${y}년 · 예배 ${T.services}회</span><span class="sp"></span><button class="sm" data-act="editChecks" data-id="${d}">체크 항목 설정</button></div><div class="cardb">
    ${T.checks.length ? `<div class="tablewrap" style="border:0"><table class="t"><thead><tr><th>이름 (반)</th>${T.checks.map(c => `<th class="num">${esc(c.label)}</th>`).join('')}${pts ? '<th class="num">달란트</th>' : ''}</tr></thead><tbody>${T.rows.map(r => `<tr><td><b>${esc(r.person.name)}</b> <span class="mute small">${esc(r.person.class_name || '')}</span></td>${T.checks.map(c => `<td class="num">${r.counts[c.key] || '-'}</td>`).join('')}${pts ? `<td class="num"><b>${r.points}</b></td>` : ''}</tr>`).join('') || `<tr><td colspan="${T.checks.length + 2}" class="mute">명단을 먼저 등록하세요.</td></tr>`}</tbody></table></div>` : '<p class="help mute small">체크 항목이 없어요. ‘체크 항목 설정’에서 추가하세요.</p>'}
    <p class="help mute small" style="margin:8px 12px">체크는 예배 화면의 ‘주간 체크’에서 사람마다 해요. 이름(반) 순서로 보여 주고 순위는 매기지 않아요.${pts ? ' 달란트 잔치 때 이 합계를 쓰세요.' : ''}</p></div></section>`;
  const nc = store.newcomers(d, t); const ncSec = `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>${SELF_CONTACT.has(kind) ? '새가족 정착' : '새친구 정착'}</h3><span class="tag">${nc.length}</span><span class="sp"></span><button class="sm pri" data-act="ncStart" data-id="${d}">+ ${kind === 'youth' ? '새가족' : '새친구'} 등록</button></div><div class="cardb">
    ${nc.length ? `<div class="tablewrap" style="border:0"><table class="t"><thead><tr><th>이름</th><th>등록</th>${NEWCOMER_STEPS.map(([, l]) => `<th class="c">${l}</th>`).join('')}<th></th></tr></thead><tbody>${nc.map(n => `<tr><td><b>${esc(n.person.name)}</b></td><td>${md(n.person.newcomer.reg)} <span class="mute small">${n.days}일째</span></td>${NEWCOMER_STEPS.map(([k]) => `<td class="c"><input type="checkbox" data-ncstep="${n.person.id}/${k}"${n.person.newcomer.steps[k] ? ' checked' : ''} aria-label="${esc(n.person.name)} ${k}">${n.person.newcomer.steps[k] ? `<br><span class="mute small">${md(n.person.newcomer.steps[k])}</span>` : ''}</td>`).join('')}<td><button class="sm" data-act="ncEnd" data-id="${n.person.id}">정착 완료</button></td></tr>`).join('')}</tbody></table></div>` : emptyState('정착 중인 사람이 없어요', '처음 온 사람을 등록하면 환영 연락 → 새가족 교육 → 소그룹 → 봉사 순서로 챙길 수 있어요. 등록 후 1주가 지나도 다음 단계가 남아 있으면 홈 브리핑에 나와요.', '')}</div></section>`;
  const away = store.awayList(d, t); const awaySec = `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>${kind === 'adult' ? '장기 부재 (투병·이사·유학 등)' : '장기 부재 (군 복무·유학 등)'}</h3><span class="tag">${away.length}</span><span class="sp"></span><button class="sm" data-act="goRosterAway">명단에서 등록</button></div><div class="cardb">
    ${away.length ? `<div class="tablewrap" style="border:0"><table class="t"><thead><tr><th>이름</th><th>사유</th><th>기간</th><th>마지막 연락</th><th>다음 연락</th><th></th></tr></thead><tbody>${away.map(a => `<tr><td><b>${esc(a.person.name)}</b></td><td>${esc(a.person.away.reason)}</td><td class="small">${md(a.person.away.start)} ~ ${a.person.away.until ? md(a.person.away.until) : '미정'}${a.back ? ' <span class="tag ok">곧 돌아옴</span>' : ''}</td><td>${a.last ? md(a.last) : '<span class="mute">없음</span>'}</td><td>${a.due ? `<span class="tag bad">${md(a.next)} · 연락할 때</span>` : md(a.next)}</td><td><button class="sm" data-act="personVisits" data-id="${a.person.id}">연락 기록</button> <button class="sm ghost" data-act="backPerson" data-id="${a.person.id}">돌아왔어요</button></td></tr>`).join('')}</tbody></table></div>` : emptyState('장기 부재 중인 사람이 없어요', '인원·출석 → 명단에서 ‘장기 부재’를 누르면 사유·기간·연락 주기를 정할 수 있어요. 출석부에서는 빠지고, 연락할 때가 되면 홈 브리핑에 나와요.', '')}
    <p class="help mute small" style="margin:8px 12px">연락은 ‘연락 기록’(심방·돌봄)에 남기면 다음 연락일이 다시 계산돼요. 군 복무 중인 청년에게는 부모님과 함께 파송 기도를 하고, 정기적으로 안부·위문을 보내는 교회가 많아요.</p></div></section>`;
  const exams = store.examPeriods(d, `${y}-01-01`, `${Number(y) + 1}-12-31`); const examSec = `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>학교 시험 기간</h3><span class="tag">${exams.length}</span><span class="sp"></span><button class="sm pri" data-act="newExam" data-id="${d}">+ 시험 기간</button></div><div class="cardb">
    ${exams.length ? exams.map(x => { const clash = store.get().events.filter(e => e.dept_id === d && e.status === 'planned' && e.end_date >= x.date && e.start_date <= (x.end || x.date)); return `<div class="sched" data-open="schedule/${x.id}"><div class="datebox"><small>${dow(x.date)}</small><b>${Number(x.date.slice(8))}</b></div><div class="what"><b>${esc(x.title)}</b><span>${md(x.date)} ~ ${md(x.end || x.date)}${clash.length ? ` · 겹치는 행사: ${clash.map(e => esc(e.title)).join(', ')}` : ''}</span></div>${clash.length ? '<span class="tag bad">행사 겹침</span>' : ''}</div>`; }).join('') : emptyState('등록한 시험 기간이 없어요', '학교 중간·기말고사 기간을 넣어 두면 달력에 표시되고, 행사가 겹치면 저장할 때와 홈 브리핑에서 알려 줘요.', '')}</div></section>`;
  const homeSec = `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>주간 가정 메시지</h3><span class="sub">다가오는 주일 공과로 만들어요</span><span class="sp"></span><button class="sm" data-act="briefNext">교사 브리핑</button><button class="sm pri" data-act="familyNext">메시지 만들기</button></div><div class="pad"><p class="help mute small" style="margin:0">공과 제목·본문·암송 말씀, 대화 질문, 가정 미션, 다음 주 공과, 다가오는 행사를 한 번에 만들어요. 보호자 연락처(명단 상세 정보)가 있으면 한 사람씩 문자로 보내거나 번호를 모아 단체 문자로 보낼 수 있어요.</p></div></section>`;
  const info = KIND_INFO[kind]; const note = '<span class="help mute small">일반적인 운영 원칙이에요. 교회·교단의 안전·교육 지침이 있으면 그것을 먼저 따르세요.</span>';
  const kindIntro = info ? `<div class="callout" style="margin-bottom:16px"><span class="ci">${IC.alert}</span><div class="sp"><b>${esc(DEPT_KINDS[kind])} · ${esc(info.age)}</b><br>${esc(info.intro)}<ul class="small" style="margin:6px 0 4px;padding-left:18px">${info.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>${note}</div></div>` : '';
  const care = kind === 'toddler' ? store.careSummary(d, t) : null;
  const safetySec = care ? `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>안전·돌봄</h3><span class="tag">${care.total}명</span><span class="sp"></span><button class="sm" data-go="#people">명단 열기</button></div><div class="pad small">
    <p style="margin:0 0 6px"><b>알레르기·건강 주의 ${care.health.length}명</b>${care.health.length ? '' : ' <span class="mute">— 명단의 상세 정보에서 ‘알레르기·건강 주의’를 적어 두세요.</span>'}</p>${care.health.length ? `<ul style="margin:0 0 8px;padding-left:18px">${care.health.map(h => `<li><b>${esc(h.name)}</b>${h.class_name ? ` <span class="mute">(${esc(h.class_name)})</span>` : ''} — ${esc(h.health)}</li>`).join('')}</ul>` : ''}
    <p style="margin:0 0 6px"><b>보호자 연락처가 없는 아이 ${care.noGuardian.length}명</b>${care.noGuardian.length ? `: ${care.noGuardian.map(esc).join(', ')}` : ' <span class="mute">— 모두 있어요.</span>'}</p>
    <p style="margin:0 0 6px"><b>이번 달 생일</b>: ${care.birthdays.length ? care.birthdays.map(b => `${esc(b.name)}(${b.day}일)`).join(', ') : '<span class="mute">없어요.</span>'}</p>
    <p class="mute" style="margin:8px 0 0">예배 전: 알레르기·건강 주의를 교사가 함께 확인 → 예배 후: 등록된 보호자에게만 인계했는지 확인해요.</p></div></section>` : '';
  const groups = kind === 'adult' ? store.groupSummary(d) : null;
  const groupSec = groups ? `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>속회(구역)별 현황</h3><span class="tag">${groups.length}</span><span class="help sub">‘반·조’ 칸의 이름으로 모아요 · 최근 8회 예배</span></div>${groups.length ? `<div class="tablewrap" style="border:0"><table class="t"><thead><tr><th>속회</th><th>인도자</th><th class="num">인원</th><th class="num">출석률</th><th class="num">출석 50% 미만</th><th>마지막 심방</th></tr></thead><tbody>${groups.map(g => `<tr><td><b>${esc(g.name || '속회 미정')}</b></td><td>${g.leaders.length ? esc(g.leaders.join(', ')) : '<span class="mute">-</span>'}</td><td class="num">${g.count}명</td><td class="num">${g.rate === null ? '<span class="mute">-</span>' : g.rate + '%'}</td><td class="num">${g.low ? `<span class="tag bad">${g.low}명</span>` : '-'}</td><td>${g.lastVisit ? md(g.lastVisit) : '<span class="mute">기록 없음</span>'}</td></tr>`).join('')}</tbody></table></div>` : emptyState('아직 인원이 없어요', '인원·출석에서 성도를 등록하고 ‘반·조’ 칸에 속회 이름을 적으면 속회별로 모아 보여요.', '<button class="sm pri" data-go="#people">인원 등록하러 가기</button>')}<p class="help mute small" style="margin:8px 12px">심방은 인원·출석 → 심방·돌봄 기록에 남기면 ‘마지막 심방’에 나타나요.</p></section>` : '';
  const order = { toddler: [checkSec, safetySec, homeSec, ncSec], elem: [checkSec, homeSec, ncSec], kid: [checkSec, homeSec, ncSec], teen: [checkSec, examSec, homeSec, ncSec, awaySec], youth: [checkSec, ncSec, awaySec], adult: [checkSec, groupSec, ncSec, awaySec] }[kind] || [checkSec, ncSec];
  page('🌱', '부서 사역', `${deptTag(d)} ${esc(DEPT_KINDS[kind] || '')}에 맞춘 도구예요. 부서를 바꾸려면 아래 탭을 누르세요.`, `${deptTabs}${kindIntro}${order.join('')}
  <details class="guide"><summary>참고한 자료</summary><div class="guidebody small"><ul>
    <li>아동부 주간 체크·달란트·가정 미션: 히즈쇼 바이블랜드 교육계획안(말씀 암송, 달란트 잔치, 가정미션), <a href="https://www.awana.org/2014/09/06/12-ways-to-encourage-scripture-memory-and-earn-points/" target="_blank" rel="noopener noreferrer">Awana 암송 격려 방법</a>. 경쟁보다 격려가 되도록 순위는 보여 주지 않아요(<a href="https://christianitytoday.com/2017/09/no-child-left-behind-comes-to-awana" target="_blank" rel="noopener noreferrer">Christianity Today 기사</a> 참고).</li>
    <li>중고등부 큐티·소그룹 나눔·수련회: 히즈쇼 하이틴즈 교육계획안. 소그룹 리더 돌봄: <a href="https://thinkorange.com/blog/13-ways-to-prevent-sgl-burnout-in-your-student-ministry/" target="_blank" rel="noopener noreferrer">Orange</a>.</li>
    <li>새가족 정착 단계(환영 → 교육 → 소그룹 → 봉사): <a href="https://outreachmagazine.com/features/4626-guiding-guests-to-greater-involvement.html" target="_blank" rel="noopener noreferrer">Outreach Magazine</a>, <a href="https://www.ministry127.com/the-assimilation-process" target="_blank" rel="noopener noreferrer">Ministry127</a>.</li>
    <li>입대 청년 돌봄(파송 기도·정기 위문): <a href="https://www.christiantoday.co.kr/news/289740" target="_blank" rel="noopener noreferrer">크리스천투데이</a>. 군 생활 고충 상담은 국방헬프콜 1303(<a href="https://www.korea.kr/news/reporterView.do?newsId=148968598" target="_blank" rel="noopener noreferrer">정책브리핑</a>).</li>
  </ul></div></details>`);
}

// ----- 교재(공과): 교재 틀 → 주일예배에 한 과씩 연간 배치 -----
// ----- 공과 일괄 배치: 날짜 고르기 → 공과 범위 → 미리보기·적용 -----
const BK = { s: null, d: null };
const bkYear = () => Number(today().slice(0, 4));
function bulkOpen() {
  const t = today(); const y = Number(t.slice(5, 7)) >= 11 ? bkYear() + 1 : bkYear();
  BK.s = { step: 1, dept: workDept(), start: y > bkYear() ? `${y}-01-01` : t, end: `${y}-12-31`, wd: 0, month: (y > bkYear() ? `${y}-01-01` : t).slice(0, 7), dates: new Set(), excluded: new Set(), included: new Set(), replace: new Set(), pins: {}, cid: 0, year: 1, from: 1, to: 1, indiv: false, picks: new Set(), msg: '' };
  BK.d = modal('<div class="dlg wide bulk"></div>'); BK.box = BK.d.querySelector('.bulk');
  BK.d.addEventListener('click', bulkClick); BK.d.addEventListener('change', bulkChange); drawBulk();
}
const bkCurr = () => store.curriculum(BK.s.cid);
const bkLessons = () => { const c = bkCurr(); return c ? c.lessons.filter(l => l.year === BK.s.year).sort((a, b) => a.no - b.no) : []; };
const bkPicked = () => { const s = BK.s; const all = bkLessons(); return s.indiv ? all.filter(l => s.picks.has(l.no)) : all.filter(l => l.no >= Number(s.from) && l.no <= Number(s.to)); };
const bkOpts = () => { const s = BK.s; return { dept_id: s.dept, cid: s.cid, year: s.year, dates: [...s.dates].sort(), excluded: [...s.excluded], included: [...s.included], replace: [...s.replace], pins: s.pins, lessons: bkPicked(), pick: 'basic', fill: 'yes' }; };
const bkTitle = l => `${l.no}과${l.title ? ' · ' + l.title : ''}`;
function bkCal() {
  const s = BK.s; const [y, m] = s.month.split('-').map(Number); const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: first }, () => '<i></i>').concat(Array.from({ length: n }, (_, i) => { const d = `${s.month}-${String(i + 1).padStart(2, '0')}`; return `<button type="button" class="${s.dates.has(d) ? 'on' : ''}" data-b="tog" data-v="${d}" aria-pressed="${s.dates.has(d)}">${i + 1}</button>`; }));
  return `<div class="bkcal"><div class="row"><button type="button" class="sm ghost" data-b="mon" data-v="-1" aria-label="이전 달">‹</button><b>${y}년 ${m}월</b><button type="button" class="sm ghost" data-b="mon" data-v="1" aria-label="다음 달">›</button></div><div class="bkgrid">${['일', '월', '화', '수', '목', '금', '토'].map(x => `<span>${x}</span>`).join('')}${cells.join('')}</div></div>`;
}
function bkStep1() {
  const s = BK.s; const ctx = store.lessonCtx(s.dept); const list = [...s.dates].sort();
  const use = d => { const i = dayInfo(ctx, d); return (i.hold || i.names.length) ? s.included.has(d) : !s.excluded.has(d); };
  const n = list.filter(use).length;
  return `<p class="mute small">공과를 넣을 예배 날짜를 골라요. 요일로 한꺼번에 채운 뒤 빼거나 더할 수 있고, 달력에서 날짜만 눌러 골라도 돼요.</p>
  <div class="bkrow"><label class="f">부서<select data-bf="dept">${deptOpts().map(([i, nm]) => `<option value="${i}"${i === s.dept ? ' selected' : ''}>${esc(nm)}</option>`).join('')}</select></label><label class="f">시작일<input type="date" data-bf="start" value="${s.start}"></label><label class="f">종료일<input type="date" data-bf="end" value="${s.end}"></label><label class="f">요일<select data-bf="wd">${['일', '월', '화', '수', '목', '금', '토'].map((x, i) => `<option value="${i}"${i === s.wd ? ' selected' : ''}>매주 ${x}요일</option>`).join('')}</select></label></div>
  <div class="row"><button type="button" class="sm pri" data-b="fill">이 요일로 날짜 채우기</button><button type="button" class="sm ghost" data-b="clear">모두 지우기</button><span class="sp"></span><b>선택한 예배 ${n}회</b>${list.length - n ? `<span class="mute small"> (제외 ${list.length - n})</span>` : ''}</div>
  <div class="bkcols">${bkCal()}<div class="bklist" role="group" aria-label="후보 날짜">${list.map(d => { const i = dayInfo(ctx, d); const blocked = i.hold || i.names.length; return `<div class="bkd${use(d) ? '' : ' off'}"><label><input type="checkbox" data-bf="use" value="${d}"${use(d) ? ' checked' : ''}> ${md(d)}</label>${i.names.length ? `<span class="tag warn">${esc(i.names.join(', '))}</span>` : ''}${i.hold ? '<span class="tag warn">공과 쉼</span>' : ''}${i.regular && i.regular.lesson ? `<span class="mute small">${esc(lessonLabel(i.regular.lesson))}</span>` : ''}${blocked && !use(d) ? '<span class="mute small">기본 제외</span>' : ''}<button type="button" class="sm ghost" data-b="rm" data-v="${d}" aria-label="${md(d)} 목록에서 빼기">✕</button></div>`; }).join('') || '<p class="mute small">아직 고른 날짜가 없어요.</p>'}</div></div>`;
}
function bkStep2() {
  const s = BK.s; const cs = store.curricula().filter(c => !c.dept_id || c.dept_id === s.dept); const c = bkCurr(); const all = bkLessons(); const pk = bkPicked();
  if (!cs.length) return '<p class="callout warn">이 부서에서 쓸 교재가 없어요. <a href="#curricula" data-b="close">교재·공과</a>에서 교재를 먼저 만들어 주세요.</p>';
  const opt = (v, sel) => all.map(l => `<option value="${l.no}"${l.no === Number(sel) ? ' selected' : ''}>${esc(bkTitle(l))}</option>`).join('');
  return `<p class="mute small">쓸 교재와 회차를 골라요. 회차는 교재 순서대로 놓여요.</p>
  <div class="bkrow"><label class="f">교재<select data-bf="cid"><option value="0">고르세요</option>${cs.map(x => `<option value="${x.id}"${x.id === s.cid ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>${c && c.years > 1 ? `<label class="f">몇 년차<select data-bf="year">${Array.from({ length: c.years }, (_, i) => `<option value="${i + 1}"${s.year === i + 1 ? ' selected' : ''}>${i + 1}년차</option>`).join('')}</select></label>` : ''}</div>
  ${c ? `<label class="chk"><input type="checkbox" data-bf="indiv"${s.indiv ? ' checked' : ''}> 개별 회차 선택(필요한 공과만 골라 담기)</label>
  ${s.indiv ? `<div class="bkpicks">${all.map(l => `<label class="chk"><input type="checkbox" data-bf="pick" value="${l.no}"${s.picks.has(l.no) ? ' checked' : ''}> ${esc(bkTitle(l))}</label>`).join('')}</div>` : `<div class="bkrow"><label class="f">시작 회차<select data-bf="from">${opt(0, s.from)}</select></label><label class="f">마지막 회차<select data-bf="to">${opt(0, s.to)}</select></label></div>`}
  <p><b>선택한 공과 ${pk.length}과</b>${!s.indiv && Number(s.from) > Number(s.to) ? ' <span class="tag warn">마지막 회차가 시작보다 앞서요</span>' : ''}</p>` : ''}`;
}
function bkStep3() {
  const s = BK.s; let p; try { p = store.bulkLessonPreview(bkOpts()); } catch (e) { return `<p class="callout warn">${esc(e.message)}</p>`; } BK.plan = p; const picked = bkPicked();
  const pinOpts = d => { const cur = s.pins[d]; const used = new Set(Object.entries(s.pins).filter(([k, v]) => k !== d && v && v.no != null).map(([, v]) => v.no));
    return `<select data-bf="pin" data-v="${d}" aria-label="${md(d)} 공과 고정"><option value="">자동</option>${picked.filter(l => !used.has(l.no)).map(l => `<option value="n${l.no}"${cur && cur.no === l.no ? ' selected' : ''}>${esc(bkTitle(l))} 고정</option>`).join('')}<option value="c"${cur && cur.custom != null ? ' selected' : ''}>특별 공과 직접 입력…</option></select>`; };
  const tag = r => `<span class="tag${['event', 'hold', 'off', 'none'].includes(r.status) ? ' warn' : r.status === 'new' || r.status === 'replace' ? ' ok' : ''}">${STATUS[r.status]}</span>`;
  const body = p.rows.map(r => `<tr class="bk-${r.status}"><td>${md(r.date)}${r.names.length ? `<br><span class="mute small">${esc(r.names.join(', '))}</span>` : ''}</td><td>${r.status === 'replace' ? `<s class="mute">${esc(r.existing)}</s> → ` : ''}${esc(r.text || (r.hasExisting ? r.existing : '')) || '<span class="mute">—</span>'}</td><td>${tag(r)}</td><td class="noprint">${['done'].includes(r.status) ? '' : pinOpts(r.date)}${r.hasExisting && ['keep', 'replace'].includes(r.status) ? `<label class="chk small"><input type="checkbox" data-bf="repl" value="${r.date}"${r.status === 'replace' ? ' checked' : ''}> 기존 공과 바꾸기</label>` : ''}</td></tr>`).join('');
  return `<p class="mute small">저장 전에 확인해요. 기존 공과는 그대로 두고, 바꾸려는 날짜만 ‘기존 공과 바꾸기’를 체크하세요. 날짜마다 공과를 고정할 수도 있어요.</p>
  ${p.changed ? `<p class="callout warn small">기존 공과 ${p.changed}개가 아래처럼 바뀌어요.</p>` : ''}
  <div class="tablewrap"><table class="t"><thead><tr><th>예배 날짜</th><th>회차·공과 제목</th><th>상태</th><th class="noprint">조정</th></tr></thead><tbody>${body || '<tr><td colspan="4" class="mute">고른 날짜가 없어요.</td></tr>'}</tbody></table></div>
  ${p.noLessonDates.length ? `<p class="small"><b>공과가 배정되지 않은 날짜 ${p.noLessonDates.length}개</b>: ${p.noLessonDates.map(md).join(', ')}</p>` : ''}
  ${p.unusedLessons.length ? `<p class="small"><b>배정되지 않은 회차 ${p.unusedLessons.length}과</b>: ${esc(p.unusedLessons.map(bkTitle).join(', '))}</p>` : ''}`;
}
function drawBulk() {
  const s = BK.s; const steps = ['① 예배 날짜', '② 공과 범위', '③ 미리보기'];
  const body = s.step === 1 ? bkStep1() : s.step === 2 ? bkStep2() : bkStep3();
  const n = s.step === 3 && BK.plan ? BK.plan.assigned : 0;
  const foot = s.step === 1 ? `<button type="button" data-b="close">닫기</button><button type="button" class="pri" data-b="go" data-v="2"${s.dates.size ? '' : ' disabled'}>다음: 공과 범위</button>`
    : s.step === 2 ? `<button type="button" data-b="go" data-v="1">이전</button><button type="button" class="pri" data-b="go" data-v="3"${bkPicked().length && s.dates.size ? '' : ' disabled'}>배치 미리보기</button>`
    : `<button type="button" data-b="go" data-v="2">이전</button><button type="button" class="pri" data-b="apply"${n ? '' : ' disabled'}>공과 ${n}과 적용</button>`;
  BK.box.innerHTML = `<h3>공과 일괄 배치</h3><div class="bksteps">${steps.map((x, i) => `<span class="${s.step === i + 1 ? 'on' : ''}">${x}</span>`).join('')}</div>${s.msg ? `<p class="callout warn small" role="alert">${esc(s.msg)}</p>` : ''}<div class="bkbody">${body}</div><div class="dlg-foot">${foot}</div>`;
  s.msg = '';
}
function bulkClick(e) {
  const t = e.target.closest('[data-b]'); if (!t) return; const s = BK.s; const a = t.dataset.b; const v = t.dataset.v;
  if (a === 'close') { BK.d.close(); return; }
  if (t.tagName === 'A') return;
  if (a === 'tog') { if (s.dates.has(v)) s.dates.delete(v); else s.dates.add(v); }
  else if (a === 'mon') { const [y, m] = s.month.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(v), 1)); s.month = d.toISOString().slice(0, 7); }
  else if (a === 'rm') { s.dates.delete(v); s.excluded.delete(v); s.included.delete(v); delete s.pins[v]; s.replace.delete(v); }
  else if (a === 'clear') { s.dates.clear(); s.excluded.clear(); s.included.clear(); s.pins = {}; s.replace.clear(); }
  else if (a === 'fill') {
    if (!s.start || !s.end || s.end < s.start) { s.msg = '시작일과 종료일을 확인해 주세요.'; } else {
      let d = s.start, n = 0; while (d <= s.end && n++ < 800) { if (new Date(d + 'T00:00:00Z').getUTCDay() === Number(s.wd)) s.dates.add(d); d = addDays(d, 1); }
      s.month = [...s.dates].sort()[0] ? [...s.dates].sort()[0].slice(0, 7) : s.month; }
  }
  else if (a === 'go') { const n = Number(v);
    if (n === 3) { if (!bkPicked().length) { s.msg = '공과를 하나 이상 골라 주세요.'; } else s.step = 3; } else s.step = n; }
  else if (a === 'apply') {
    try { const r = store.applyBulkLessons(bkOpts(), BK.plan.sig); BK.d.close(); toast(`공과 ${r.assigned}과를 배치했어요.${r.created ? ` 예배 ${r.created}개를 새로 만들었어요.` : ''}${r.unusedLessons ? ` 남은 회차 ${r.unusedLessons}과는 넣지 않았어요.` : ''}`); location.hash = '#curricula'; render(); return; }
    catch (er) { s.msg = er.message; }
  }
  drawBulk();
}
function bulkChange(e) {
  const t = e.target.closest('[data-bf]'); if (!t) return; const s = BK.s; const k = t.dataset.bf;
  if (k === 'dept') { s.dept = Number(t.value); s.cid = 0; s.excluded.clear(); s.included.clear(); s.replace.clear(); s.pins = {}; }
  else if (k === 'start' || k === 'end') s[k] = t.value;
  else if (k === 'wd') s.wd = Number(t.value);
  else if (k === 'use') { const d = t.value; const i = dayInfo(store.lessonCtx(s.dept), d);
    if (i.hold || i.names.length) { if (t.checked) { s.included.add(d); s.excluded.delete(d); } else s.included.delete(d); } else if (t.checked) s.excluded.delete(d); else s.excluded.add(d); }
  else if (k === 'cid') { s.cid = Number(t.value); s.year = 1; const l = bkLessons(); s.from = l.length ? l[0].no : 1; s.to = l.length ? l[l.length - 1].no : 1; s.picks = new Set(); s.pins = {}; }
  else if (k === 'year') { s.year = Number(t.value); const l = bkLessons(); s.from = l.length ? l[0].no : 1; s.to = l.length ? l[l.length - 1].no : 1; s.picks = new Set(); s.pins = {}; }
  else if (k === 'from' || k === 'to') s[k] = Number(t.value);
  else if (k === 'indiv') s.indiv = t.checked;
  else if (k === 'pick') { const n = Number(t.value); if (t.checked) s.picks.add(n); else s.picks.delete(n); }
  else if (k === 'repl') { if (t.checked) s.replace.add(t.value); else s.replace.delete(t.value); }
  else if (k === 'pin') { const d = t.dataset.v; const v = t.value;
    if (!v) delete s.pins[d]; else if (v === 'c') { form({ title: `${md(d)} 특별 공과`, submit: '고정', values: { t: (s.pins[d] || {}).custom || '' }, fields: [{ k: 't', label: '특별 공과 제목', req: true }], onSubmit: o => { s.pins[d] = { custom: o.t.trim() }; } }).addEventListener('close', () => drawBulk()); return; }
    else s.pins[d] = { no: Number(v.slice(1)) }; }
  drawBulk();
}
// 이번 회차 건너뛰기·다음 예배로 미루기
async function lessonSkipAsk(id) { const s = store.service(id); if (!s || !s.lesson) return; if (await ask(`${md(s.date)}의 공과(${lessonLabel(s.lesson)})만 풀어요.\n\n뒤의 공과 일정은 그대로 두고, 이 날짜는 공과 없이 비워 둬요.`, '건너뛰기')) { try { store.skipLesson(id); toast('이번 회차를 건너뛰었어요. 뒤의 공과는 그대로예요.'); } catch (e) { toast(e.message, true); } render(); } }
function lessonPostponeOpen(id) {
  let p; try { p = store.postponePreview(id); } catch (e) { toast(e.message, true); return; }
  const d = modal(`<div class="dlg wide"><h3>다음 예배로 미루기</h3><p class="mute small">${md(p.source.date)}의 공과부터 뒤의 일반 공과를 순서대로 다음 예배로 한 칸씩 옮겨요. 공과 쉼·행사일·특별 공과 날짜는 건너뛰고, 이미 진행한 공과는 건드리지 않아요. 이 날짜는 ‘공과 쉼’이 돼요.</p>
    <div class="tablewrap"><table class="t"><thead><tr><th>공과</th><th>지금</th><th>바뀐 뒤</th></tr></thead><tbody>${p.changes.map(c => `<tr><td>${esc(c.text)}</td><td>${md(c.from)}</td><td>${md(c.to)}${c.created ? ' <span class="tag">새 예배</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="small"><b>마지막에 밀려난 공과</b>: ${esc(p.lastChange.text)} → ${md(p.lastChange.to)}${p.lastChange.created ? '(예배를 새로 만들어요)' : ''}</p>${p.cleared.length ? `<p class="small mute">비게 되는 날짜: ${p.cleared.map(md).join(', ')}</p>` : ''}
    <div class="err" role="alert"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button type="button" class="pri" data-ok>미루기 적용</button></div></div>`);
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('[data-ok]').onclick = () => { try { const r = store.postponeLesson(id, p.sig); d.close(); toast(`공과 ${r.moved}개를 다음 예배로 미뤘어요. 마지막 공과는 ${md(r.until)}에 들어갔어요.`); render(); } catch (e) { d.querySelector('.err').textContent = e.message; if (/다시 확인/.test(e.message)) { d.close(); lessonPostponeOpen(id); toast(e.message, true); } } };
}

const lessonShown = l => LESSON_FIELDS.filter(([k]) => l.pick.includes(k) && l[k]);
function lessonBlock(s) {
  if (s.lesson_hold && !s.lesson) return `<section class="lessonbox hold"><div class="row"><b>이번 주는 공과 쉼</b><span class="tag warn">한 주씩 밀림</span><span class="sp"></span><button class="sm noprint" data-act="lessonPull" data-id="${s.id}">공과 다시 넣기(뒤 공과 당기기)</button></div><p class="mute small" style="margin:6px 0 0">이 주일에 다른 예배가 들어와서, 이 주에 하려던 공과부터 한 주씩 뒤로 밀었어요.</p></section>`;
  if (!s.lesson) return s.kind === 'regular' ? `<section class="lessonbox empty noprint"><div class="row"><b>공과</b><span class="mute small">배치된 공과가 없어요.</span><span class="sp"></span><button class="sm" data-act="lessonEdit" data-id="${s.id}">공과 직접 넣기</button><button class="sm" data-go="#curricula">교재 연간 배치</button></div></section>` : '';
  const l = s.lesson; const shown = lessonShown(l);
  return `<section class="lessonbox"><div class="row"><b>${esc(l.cname)}</b><span class="tag">${esc(lessonLabel(l).split(' · ')[0])}</span><span class="sp"></span><button class="sm noprint" data-act="lessonEdit" data-id="${s.id}">항목 고르기·수정</button><button class="sm noprint" data-act="lessonSkip" data-id="${s.id}">이번 회차 건너뛰기</button><button class="sm noprint" data-act="lessonShift" data-id="${s.id}">다음 예배로 미루기</button><button class="sm ghost noprint" data-act="lessonClear" data-id="${s.id}">공과 빼기</button></div>
    <dl class="props lessonprops">${shown.map(([k, lab]) => `<dt>${lab}</dt><dd style="white-space:pre-wrap">${esc(l[k])}</dd>`).join('') || '<dt>공과</dt><dd class="mute">고른 항목에 적힌 내용이 없어요. ‘항목 고르기·수정’에서 적어 주세요.</dd>'}</dl></section>`;
}
function lessonEditor(id) {
  const s = store.service(id); if (!s) return; const l = s.lesson || { pick: ['title', 'scripture'], ...Object.fromEntries(LESSON_FIELDS.map(([k]) => [k, ''])) };
  const d = modal(`<form method="dialog" class="dlg"><h3>${md(s.date)} 공과 항목</h3><p class="help mute small">이 주에 필요한 항목만 체크하세요. 체크한 항목만 예배 화면·목록·인쇄에 보여요. 내용도 이 주에 맞게 고칠 수 있어요(교재 원본은 바뀌지 않아요).</p>
    ${LESSON_FIELDS.map(([k, lab]) => `<div class="lessonfield"><label class="chk"><input type="checkbox" name="pick" value="${k}"${l.pick.includes(k) ? ' checked' : ''}> ${lab}</label>${k === 'activity' || k === 'supplies' || k === 'note' ? `<textarea name="${k}" rows="2" maxlength="200">${esc(l[k])}</textarea>` : `<input name="${k}" value="${esc(l[k])}" maxlength="160">`}</div>`).join('')}
    <div class="err"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri">저장</button></div></form>`);
  $('[data-x]', d).onclick = () => d.close();
  $('form', d).onsubmit = e => { e.preventDefault(); const f = e.target; const v = Object.fromEntries(LESSON_FIELDS.map(([k]) => [k, f.elements[k].value])); const pick = [...f.querySelectorAll('[name=pick]:checked')].map(x => x.value);
    try { store.setServiceLesson(id, v, pick); d.close(); toast('공과 항목을 저장했어요.'); render(); } catch (err) { $('.err', d).textContent = err.message; } };
}
const GOSPEL_PRESETS = GOSPEL_LINES.map(l => ({ key: `gospel-${l.key}`, line: l.key, name: `가스펠 프로젝트 ${l.label} (목차 포함 · 두란노)`, note: `두란노 《가스펠 프로젝트》 ${l.label} 권·단원·과 제목을 목차째 넣어요. 교재 본문·활동과 과별 성경 본문은 들어 있지 않아요.` }));
const GOSPEL_RANGES = [{ key: 'all', name: '12권 모두 (3년 과정)', codes: GOSPEL_VOLUMES.map(v => v.code) }, ...[1, 2, 3].map(y => ({ key: `y${y}`, name: `${y}년차 4권만 (${GOSPEL_VOLUMES.slice(y * 4 - 4, y * 4).map(v => v.short).join('·')})`, codes: GOSPEL_VOLUMES.slice(y * 4 - 4, y * 4).map(v => v.code) }))];
function curriculumForm(v = {}) {
  const isNew = !v.id;
  form({ title: isNew ? '새 교재 만들기' : '교재 정보 수정', values: { dept_id: v.dept_id ?? workDept(), preset: 'custom', years: v.years || '', perYear: '', ...v },
    intro: isNew ? '<p class="help mute small">교재 ‘틀’을 고르면 몇 년 주기·과 수가 채워진 빈 교재가 만들어져요. 과 제목·본문은 가지고 있는 교재 목차를 보고 적거나 붙여 넣으세요(교재 틀에는 과 제목·본문이 들어 있지 않아요).</p>' : '',
    fields: [...(isNew ? [{ k: 'preset', label: '교재 틀', type: 'select', options: [...CURRICULUM_PRESETS, ...GOSPEL_PRESETS].map(p => [p.key, p.name]) }, { k: 'gvols', label: '넣을 권 (가스펠 프로젝트)', type: 'select', options: GOSPEL_RANGES.map(r => [r.key, r.name]), hint: '3년 과정 12권을 차례대로 한 해 4권씩 나눠요.' }] : []), { k: 'name', label: isNew ? '교재 이름 (비우면 틀 이름)' : '교재 이름', req: !isNew, ph: '예: 2027 유치부 공과' }, { k: 'dept_id', label: '부서', type: 'select', options: [[0, '모든 부서'], ...deptOpts()] },
      { k: 'years', label: '주기(년)', type: 'select', options: [['', isNew ? '틀에 맞춤' : String(v.years)], [1, '1년'], [2, '2년'], [3, '3년']], hint: '2~3년 교재도 배치할 때 ‘몇 년차’를 골라 한 해씩 끊어 쓸 수 있어요.' }, ...(isNew ? [{ k: 'perYear', label: '한 해 과 수 (비우면 틀에 맞춤)', type: 'number', hint: '교재 목차의 과 수에 맞춰 주세요. 예: 24, 26, 52' }] : [])],
    onOpen: d => { const sel = d.querySelector('[name=preset]'); if (!sel) return; const note = document.createElement('div'); note.className = 'tplnote'; sel.closest('label').after(note); const lab = n => d.querySelector(`[name=${n}]`).closest('label');
      const show = () => { const g = sel.value.startsWith('gospel-'); const p = g ? GOSPEL_PRESETS.find(x => x.key === sel.value) : CURRICULUM_PRESETS.find(x => x.key === sel.value); lab('gvols').hidden = !g; lab('years').hidden = g; lab('perYear').hidden = g;
        note.innerHTML = g ? `${esc(p.note)}<br><span class="mute"><a href="${GOSPEL_HOME}" target="_blank" rel="noopener noreferrer">출처: 두란노 공식 커리큘럼</a> (일부 권은 예스24·두란노몰 상품 목차 · ${GOSPEL_CHECKED} 확인)</span>` : `${esc(p.note)}<br><span class="mute">기본 ${p.years}년 · 한 해 ${p.perYear}과${p.source ? ` · <a href="${esc(p.source)}" target="_blank" rel="noopener noreferrer">출처</a>` : ''}</span>`;
        if (g) { const m = gospelDept(p.line, store.depts()); if (typeof m === 'number') d.querySelector('[name=dept_id]').value = String(m); } }; sel.onchange = show; show(); },
    onSubmit: o => { if (isNew && o.preset.startsWith('gospel-')) { const line = o.preset.slice(7); const [res] = store.addGospel([{ line, dept_id: Number(o.dept_id) }], (GOSPEL_RANGES.find(r => r.key === o.gvols) || GOSPEL_RANGES[0]).codes); if (o.name.trim()) store.saveCurriculum({ ...store.curriculum(res.id), name: o.name.trim() }); toast('가스펠 프로젝트 목차로 교재를 만들었어요. ‘연간 배치’로 주일예배에 넣으세요.'); location.hash = `#curriculum/${res.id}`; }
      else if (isNew) { const id = store.curriculumFromPreset(o.preset, { name: o.name.trim(), dept_id: Number(o.dept_id), years: Number(o.years) || 0, perYear: Number(o.perYear) || 0 }); toast('교재를 만들었어요. 과 제목·본문을 채워 주세요.'); location.hash = `#curriculum/${id}`; }
      else { store.saveCurriculum({ ...v, name: o.name, dept_id: Number(o.dept_id), years: Number(o.years) || v.years }); toast('저장했어요.'); render(); } } });
}
// 통째로 넣기: 교재 파일(여러 개 또는 묶음 파일)을 한 번에 만들고 부서마다 한 해 분량을 배치한다
function installForm(items) {
  const t = today(); const y0 = Number(t.slice(5, 7)) >= 11 ? Number(t.slice(0, 4)) + 1 : Number(t.slice(0, 4)); const start = y0 > Number(t.slice(0, 4)) ? `${y0}-01-01` : t;
  const depts = store.depts(); const used = new Set();
  const guess = items.map(c => { const g = guessCurriculumDept(c.name, depts); if (!g || used.has(g)) return 0; used.add(g); return g; });
  const exist = c => store.curricula().some(x => x.name === String(c.name).trim() && x.publisher === String(c.publisher || '').trim());
  const opt = (v, cur, lab) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${esc(lab)}</option>`;
  const d = modal(`<form method="dialog" class="dlg wide"><h3>교재 통째로 넣기 (${items.length}개)</h3>
    <p class="help mute small">교재마다 넣을 부서와 몇 년차를 고르면 교재를 만들고 그 부서 주일예배에 한 해 분량을 한 번에 배치해요. 넣은 뒤 교재 화면이나 예배마다 고칠 수 있어요. 부서를 ‘배치 안 함’으로 두면 교재만 넣어요.</p>
    <div class="tablewrap"><table class="t"><thead><tr><th>넣기</th><th>교재</th><th>부서</th><th>몇 년차</th><th>다섯째 주일 비우기</th></tr></thead><tbody>${items.map((c, i) => `<tr><td><input type="checkbox" name="on${i}" checked aria-label="${esc(c.name)} 넣기"></td><td><b>${esc(c.name)}</b><br><span class="mute small">${esc(c.publisher || '')} · ${Number(c.years) || 1}년 주기 · ${c.lessons.length}과 · 제목 ${c.lessons.filter(l => l.title).length}과${exist(c) ? ' · <span class="tag warn">같은 교재가 있어 새 내용으로 바꿔요</span>' : ''}</span></td>
      <td><select name="dept${i}" aria-label="부서">${opt(0, guess[i], '배치 안 함(교재만)')}${depts.map(x => opt(x.id, guess[i], x.name)).join('')}</select></td>
      <td><select name="year${i}" aria-label="몇 년차">${Array.from({ length: Number(c.years) || 1 }, (_, k) => opt(k + 1, 1, `${k + 1}년차 (${c.lessons.filter(l => Number(l.year) === k + 1).length}과)`)).join('')}</select></td>
      <td><input type="checkbox" name="skip${i}"${c.publisher === '히즈쇼' && c.lessons.filter(l => Number(l.year) === 1).length <= 48 ? ' checked' : ''} aria-label="다섯째 주일 비우기"></td></tr>`).join('')}</tbody></table></div>
    ${fld({ k: 'start', label: '시작 (이 날짜 이후 첫 주일부터)', type: 'date', req: true }, start)}${fld({ k: 'until', label: '마지막 날짜', type: 'date', req: true }, `${y0}-12-31`)}
    ${fld({ k: 'pick', label: '주마다 넣을 항목', type: 'select', options: Object.entries(PICK_PRESETS).map(([k, p]) => [k, p.label]) }, 'basic')}
    ${fld({ k: 'create', label: '주일예배가 없는 주일', type: 'select', options: [['yes', '주일예배를 새로 만들어 넣기'], ['no', '건너뛰기(이미 있는 예배에만 넣기)']] }, 'yes')}
    ${fld({ k: 'fill', label: '예배의 성경 본문·설교 제목 칸', type: 'select', options: [['yes', '비어 있으면 공과 본문·제목으로 채우기'], ['no', '그대로 두기']] }, 'yes')}
    <p class="help mute small">2~3년 주기 교재는 올해 쓸 한 해만 골라 끊어 넣어요. 그 주일에 특별예배만 있거나 ‘공과 쉼’인 주일은 건너뛰고 다음 주로 밀어요. 이미 공과가 있던 주일은 새 공과로 바뀌어요.</p>
    <div class="err"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri">통째로 넣기</button></div></form>`);
  $('[data-x]', d).onclick = () => d.close(); enhanceDates(d);
  $('form', d).onsubmit = e => { e.preventDefault(); const f = e.target; const v = k => f.elements[k].value;
    const plan = items.map((_, i) => ({ skip: !f.elements['on' + i].checked, dept_id: Number(v('dept' + i)), year: Number(v('year' + i)), skip5: f.elements['skip' + i].checked ? 'yes' : 'no' }));
    if (plan.every(p => p.skip)) { $('.err', d).textContent = '넣을 교재를 하나 이상 고르세요.'; return; }
    try { const res = store.installCurricula(items, { plan, start: v('start'), until: v('until'), pick: v('pick'), create: v('create'), fill: v('fill') }); d.close(); location.hash = '#curricula'; render(); installDone(res); }
    catch (err) { $('.err', d).textContent = err.message; } };
}
function installDone(res) {
  const line = r => r.dept_id ? `${esc((store.dept(r.dept_id) || {}).name || '')} · ${r.year}년차 · ${r.assigned}주 배치${r.first ? ` (${md(r.first)}~${md(r.last)})` : ''}${r.created ? ` · 주일예배 ${r.created}개 새로 만듦` : ''}${r.special ? ` · 특별예배 주일 ${r.special}번 건너뜀` : ''}${r.fifth ? ` · 다섯째 주일 ${r.fifth}번 비움` : ''}${r.leftover ? ` · <b>남은 과 ${r.leftover}개는 기간이 모자라 못 넣음</b>` : ''}` : '교재만 넣었어요(배치 안 함)';
  const d = modal(`<div class="dlg"><h3>교재를 넣었어요</h3><ul class="small">${res.map(r => `<li><a href="#curriculum/${r.id}" data-x>${esc(r.name)}</a>${r.replaced ? ' <span class="tag">새 내용으로 바꿈</span>' : ''}<br><span class="mute">${line(r)}</span></li>`).join('')}</ul>
    <p class="help mute small">고치는 방법: 교재 이름을 누르면 과 제목·본문을 표에서 고칠 수 있어요(고친 뒤 다시 ‘연간 배치’하면 예배에 반영돼요). 한 주만 바꾸려면 ‘공과 배치 현황’에서 ✏️ 수정을, 다른 예배가 끼면 ⤵ 한 주 밀기를 누르세요.</p><div class="dlg-foot"><button class="pri" data-x>확인</button></div></div>`);
  d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => d.close());
}
function applyForm(cid) {
  const c = store.curriculum(cid); if (!c) return; const t = today(); const y0 = Number(t.slice(5, 7)) >= 11 ? Number(t.slice(0, 4)) + 1 : Number(t.slice(0, 4)); const start = y0 > Number(t.slice(0, 4)) ? `${y0}-01-01` : t;
  form({ title: `‘${c.name}’ 연간 배치`, submit: '배치하기', values: { dept_id: c.dept_id || workDept(), year: 1, start, until: `${y0}-12-31`, pick: 'basic', create: 'yes', fill: 'yes', skip5: c.publisher === '히즈쇼' && c.lessons.filter(l => l.year === 1).length <= 48 ? 'yes' : 'no' },
    intro: '<p class="help mute small">고른 해의 과를 시작 주일부터 주일예배마다 한 과씩 넣어요. 그 주일에 <b>특별예배만</b> 있거나 ‘공과 쉼’으로 표시한 주일은 건너뛰고 다음 주로 밀어요. 이미 공과가 있던 주일은 새 공과로 바뀌어요.</p>',
    fields: [{ k: 'dept_id', label: '부서', type: 'select', options: deptOpts() }, { k: 'year', label: '몇 년차를 쓸까요', type: 'select', options: Array.from({ length: c.years }, (_, i) => [i + 1, `${i + 1}년차 (${c.lessons.filter(l => l.year === i + 1).length}과)`]), hint: c.years > 1 ? `${c.years}년 주기 교재예요. 올해 쓸 한 해만 골라 끊어 배치해요.` : '' },
      { k: 'start', label: '시작 (이 날짜 이후 첫 주일부터)', type: 'date', req: true }, { k: 'until', label: '마지막 날짜', type: 'date', req: true }, { k: 'pick', label: '주마다 넣을 항목', type: 'select', options: Object.entries(PICK_PRESETS).map(([k, p]) => [k, p.label]), hint: '배치한 뒤 예배마다 ‘항목 고르기’로 필요한 것만 다시 고를 수 있어요.' },
      { k: 'skip5', label: '매달 다섯째 주일', type: 'select', options: [['no', '공과 넣기'], ['yes', '비우기(복습·특별 프로그램)']], hint: '히즈쇼처럼 한 달 4과로 짠 교재는 ‘비우기’를 고르면 달과 호가 맞아요.' }, { k: 'create', label: '주일예배가 없는 주일', type: 'select', options: [['yes', '주일예배를 새로 만들어 넣기'], ['no', '건너뛰기(이미 있는 예배에만 넣기)']] }, { k: 'fill', label: '예배의 성경 본문·설교 제목 칸', type: 'select', options: [['yes', '비어 있으면 공과 본문·제목으로 채우기'], ['no', '그대로 두기']] }],
    onSubmit: o => { const r = store.applyCurriculum({ ...o, cid }); toast(`${r.assigned}주에 배치했어요${r.first ? ` (${md(r.first)}~${md(r.last)})` : ''}.${r.created ? ` 주일예배 ${r.created}개를 새로 만들었어요.` : ''}${r.special ? ` 특별예배 주일 ${r.special}번은 건너뛰었어요.` : ''}${r.fifth ? ` 다섯째 주일 ${r.fifth}번은 비웠어요.` : ''}${r.leftover ? ` 남은 과 ${r.leftover}개는 기간이 모자라 넣지 못했어요.` : ''}`); location.hash = '#curricula'; render(); } });
}
function vCurricula() {
  const list = store.curricula().filter(c => !did() || !c.dept_id || c.dept_id === did()); const t = today(); const d = workDept();
  const planAll = store.lessonPlan(d, t, `${Number(t.slice(0, 4)) + 1}-12-31`); const plan = UI.planAll ? planAll : planAll.slice(0, 16); const sel = new Set([...(UI.plansel || [])].filter(id => planAll.some(s => s.id === id))); UI.plansel = sel;
  page('📚', '교재·공과', '교재 틀을 만들고 한 해 분량을 주일예배에 자동으로 배치해요.', `<div class="row noprint" style="margin-bottom:12px"><button class="pri" data-act="bulkLesson">공과 일괄 배치</button><button data-go="#services">예배</button><label class="btnlike">교재 통째로 넣기<input type="file" accept=".json,application/json" multiple data-currfile hidden></label><button data-act="newCurr">+ 새 교재(빈 틀)</button></div>
  <p class="help mute small noprint">교재 파일(.json) 여러 개나 묶음 파일 하나를 고르면 교재를 만들고 부서마다 한 해 분량을 주일에 바로 배치해요. 넣은 뒤 아래에서 고치면 돼요.</p>
  <div class="res-grid">${list.map(c => { const filled = c.lessons.filter(l => l.title).length; return `<div class="res-card"><a class="res-name" href="#curriculum/${c.id}">${esc(c.name)}</a><p class="res-host mute small">${esc(c.publisher || '직접 만든 교재')} · ${c.years}년 주기 · ${c.lessons.length}과 ${c.dept_id ? '· ' + esc((store.dept(c.dept_id) || {}).name || '') : ''}</p><p class="res-desc small">제목을 적은 과 ${filled}/${c.lessons.length}</p><div class="row"><button class="sm" data-go="#curriculum/${c.id}">과 편집</button><button class="sm pri" data-act="applyCurr" data-id="${c.id}">연간 배치</button></div></div>`; }).join('') || emptyState('아직 교재가 없어요', '교재 파일이 있으면 ‘📦 교재 통째로 넣기’로 한 해 분량을 한 번에 넣으세요. 파일이 없으면 ‘+ 새 교재(빈 틀)’에서 파이디온·히즈쇼·감리회·통합 공과 틀을 골라 목차를 붙여 넣으면 돼요. 가스펠 프로젝트는 ‘+ 새 교재(빈 틀)’의 교재 틀에서 연령을 골라 목차째 만들 수 있어요.', '<label class="btnlike sm pri">교재 통째로 넣기<input type="file" accept=".json,application/json" multiple data-currfile hidden></label>')}</div>
  <h2>공과 배치 현황 <span class="mute small">${esc((store.dept(d) || {}).name || '')} · 오늘 이후</span></h2>
  <div class="tablewrap"><table class="t"><thead><tr><th class="noprint"><input type="checkbox" data-plansall aria-label="공과 배치 전체 선택"${planAll.length && sel.size === planAll.length ? ' checked' : ''}></th><th>주일</th><th>예배</th><th>공과</th><th class="noprint">고치기</th></tr></thead><tbody>${plan.map(s => `<tr><td class="noprint"><input type="checkbox" data-plansel="${s.id}" aria-label="${md(s.date)} 선택"${sel.has(s.id) ? ' checked' : ''}></td><td><a href="#service/${s.id}">${md(s.date)}</a></td><td>${esc(s.title)}</td><td>${s.lesson ? `<b>${esc(lessonLabel(s.lesson))}</b> <span class="mute small">${esc(s.lesson.cname)}</span>` : '<span class="tag warn">공과 쉼</span>'}</td><td class="noprint nowrap">${s.lesson ? `<button class="sm ghost" data-act="lessonEdit" data-id="${s.id}" title="이 주 공과 내용·항목 고치기">수정</button> <button class="sm ghost" data-act="lessonSkip" data-id="${s.id}" title="이 날짜의 공과만 풀기(뒤는 그대로)">건너뛰기</button> <button class="sm ghost" data-act="lessonShift" data-id="${s.id}" title="이 회차부터 뒤의 공과를 다음 예배로 한 칸씩 미루기">다음 예배로 미루기</button>` : `<button class="sm ghost" data-act="lessonPull" data-id="${s.id}">다시 넣기</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">아직 배치한 공과가 없어요.</td></tr>'}</tbody></table></div>
  ${planAll.length ? `<div class="row noprint" style="margin-top:8px"><span class="mute small">${sel.size ? `${sel.size}주 선택` : '체크하거나 맨 위 칸으로 전체 선택'}</span><button class="sm" data-act="planDelSel"${sel.size ? '' : ' disabled'}>선택한 공과 빼기</button>${sel.size ? '<button class="sm ghost" data-act="planSelClear">선택 해제</button>' : ''}</div>` : ''}
  ${planAll.length > 16 ? `<div class="row noprint" style="margin-top:8px"><button class="sm" data-act="togglePlanAll">${UI.planAll ? '16주만 보기' : `전체 ${planAll.length}주 보기`}</button></div>` : ''}
  <p class="help mute small">출판사 교재의 본문·활동은 저작권이 있어 앱에 넣지 않아요. 교재 틀의 ‘가스펠 프로젝트’는 공개된 단원·과 제목만 담고, 다른 교재 틀의 과 제목·본문은 비어 있어요. 교재 틀의 주기·과 수는 공개 자료로 확인한 값이고, ‘확인 필요’로 적힌 값은 교재 목차를 보고 고쳐 주세요.</p>`);
}
function vCurriculum(id) {
  const c = store.curriculum(id); if (!c) { page('📚', '교재', '', '<div class="callout bad">교재를 찾을 수 없습니다.</div>'); return; }
  const yr = Math.min(UI.cYear || 1, c.years); const rows = c.lessons.filter(l => l.year === yr);
  const gp = gospelSources(c); const unitRow = (l, i) => (gp.length && l.note && l.note !== (rows[i - 1] || {}).note ? `<tr class="unitrow"><th colspan="6">${esc(l.note)}</th></tr>` : '');
  const cell = (l, i, k, w) => `<td><input class="cell-in" data-lf="${i}" data-k="${k}" value="${esc(l[k])}" maxlength="${k === 'memory' || k === 'supplies' ? 160 : k === 'activity' ? 200 : 80}" style="min-width:${w}px" aria-label="${l.no}과 ${LESSON_FIELDS.find(f => f[0] === k)[1]}"></td>`;
  page('📚', c.name, `${esc(c.publisher || '직접 만든 교재')} · ${c.years}년 주기`, `<div class="row noprint" style="margin-bottom:12px"><button data-go="#curricula">교재 목록</button><button data-act="editCurr" data-id="${id}">정보 수정</button><button class="ghost" data-act="exportCurr" data-id="${id}">파일로 내보내기</button><button class="pri" data-act="applyCurr" data-id="${id}">연간 배치</button><span class="sp"></span><button class="dng" data-act="delCurr" data-id="${id}">교재 삭제</button></div>
  ${c.note ? `<div class="tplnote">${esc(c.note)}${c.source ? ` · <a href="${esc(c.source)}" target="_blank" rel="noopener noreferrer">출처</a>` : ''}</div>` : ''}
  ${gp.length ? `<details class="guide noprint"><summary>권별 출처 (${gp.length}권)</summary><ul class="small">${gp.map(v => `<li><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(v.short)} ${esc(v.title)}</a> <span class="mute">${esc(v.from)}</span></li>`).join('')}</ul></details>` : ''}
  ${c.years > 1 ? `<div class="tabs">${Array.from({ length: c.years }, (_, i) => `<a data-cyear="${i + 1}" class="${yr === i + 1 ? 'on' : ''}">${i + 1}년차 (${c.lessons.filter(l => l.year === i + 1).length}과)</a>`).join('')}</div>` : ''}
  <details class="guide noprint"><summary>목차 붙여 넣기 (${yr}년차를 통째로 바꾸기)</summary><p class="help mute small">한 줄에 한 과씩: <code>과 번호 | 공과 제목 | 성경 본문 | 암송 구절 | 활동 | 준비물</code>. 엑셀에서 복사하면 칸이 탭으로 나뉘어 그대로 붙여 넣을 수 있어요. 공과 제목만 있으면 되고, 과 번호와 나머지 칸은 비워도 돼요.</p><textarea id="cpaste" rows="6" placeholder="1 | 하나님이 세상을 만드셨어요 | 창 1:1-31 | 창 1:1&#10;2 | 노아와 방주 | 창 6:9-22 | 창 6:22"></textarea><div class="row" style="margin-top:8px"><button class="pri" data-act="pasteCurr" data-id="${id}" data-year="${yr}">미리 보고 넣기</button></div></details>
  <div class="tablewrap" style="margin-top:12px"><table class="t lessons"><thead><tr><th style="width:56px">과</th><th>공과 제목</th><th>성경 본문</th><th>암송 구절</th><th>활동</th><th>준비물</th></tr></thead><tbody>${rows.map((l, i) => `${unitRow(l, i)}<tr><td><input class="cell-in" type="number" min="1" max="200" data-lf="${i}" data-k="no" value="${l.no}" style="width:56px" aria-label="과 번호"></td>${cell(l, i, 'title', 180)}${cell(l, i, 'scripture', 120)}${cell(l, i, 'memory', 140)}${cell(l, i, 'activity', 140)}${cell(l, i, 'supplies', 120)}</tr>`).join('') || '<tr><td colspan="6" class="mute">이 해에 과가 없어요. ‘과 추가’나 ‘목차 붙여 넣기’를 쓰세요.</td></tr>'}</tbody></table></div>
  <div class="row noprint" style="margin-top:10px"><button class="pri" data-act="saveCurr" data-id="${id}" data-year="${yr}">${yr}년차 저장</button><button data-act="addLesson" data-id="${id}" data-year="${yr}">+ 과 추가</button><button class="ghost" data-act="delLesson" data-id="${id}" data-year="${yr}">마지막 과 빼기</button><span class="mute small">빈 과는 ‘${'1과'}’처럼 번호만 보여요.</span></div>`);
}

// ----- 일정(교사 기도회·회의 등. 예배·행사와 별도) -----
function scheduleForm(v = {}) {
  form({ title: v.id ? '일정 수정' : '일정 추가', values: { dept_id: newDept(), date: today(), type: '교사 기도회', repeat: 'none', ...v }, intro: '<p class="help mute small">교사 기도회·회의처럼 예배·행사가 아닌 모임을 적어요. 주일예배는 ‘예배’ 메뉴에서 관리합니다.</p>',
    fields: [{ k: 'dept_id', label: '부서', type: 'select', options: [...deptSelect(), ['0', '교회 공통(모든 부서)']] }, { k: 'type', label: '구분', type: 'select', options: [...store.scheduleTypes().map(x => [x, x]), ...(v.type && !store.scheduleTypes().includes(v.type) ? [[v.type, v.type]] : []), ['__new__', '＋ 내 단어로 추가…']] }, { k: 'newtype', label: '새 구분 이름 (20자까지)' }, { k: 'title', label: '일정 이름', req: true, ph: '예: 교사 기도회' }, { k: 'date', label: '날짜', type: 'date', req: true }, { k: 'time', label: '시간', type: 'time' }, { k: 'place', label: '장소' }, ...(!v.id ? REPEAT_FIELDS : []), COLOR_FIELD, { k: 'note', label: '메모', type: 'textarea' }],
    onOpen: d => {
      colorSwatches(d); churchHint(d); const ty = d.querySelector('[name=type]'), ti = d.querySelector('[name=title]'), nt = d.querySelector('[name=newtype]'); const ntl = nt.closest('label'); ntl.hidden = true; nt.maxLength = 20;
      const chips = document.createElement('div'); chips.className = 'tychips'; ty.closest('label').after(chips); // 내가 만든 구분: 눌러서 지우기
      const paintChips = () => { const c = store.customScheduleTypes(); chips.innerHTML = c.length ? '<span class="mute small">내 구분:</span> ' + c.map(x => `<button type="button" class="chip" data-rm="${esc(x)}" title="이 구분을 목록에서 지워요(이미 쓴 일정은 그대로)">${esc(x)} ✕</button>`).join(' ') : ''; };
      paintChips(); chips.onclick = async e => { const b = e.target.closest('[data-rm]'); if (!b) return; if (!(await ask(`내 구분 ‘${b.dataset.rm}’을 목록에서 지울까요? 이미 이 구분으로 만든 일정은 그대로 남아요.`, '지우기'))) return; store.removeScheduleType(b.dataset.rm); const opt = [...ty.options].find(o => o.value === b.dataset.rm); if (opt && ty.value !== b.dataset.rm) opt.remove(); else if (opt) { opt.remove(); ty.value = '기타'; } paintChips(); };
      if (!v.id && ty && ti) { ti.value = ti.value || ty.value; ti.dataset.auto = '1'; ti.oninput = () => { ti.dataset.auto = '0'; }; }
      ty.onchange = () => { const isNew = ty.value === '__new__'; ntl.hidden = !isNew; if (isNew) nt.focus(); else if (!v.id && ti.dataset.auto === '1') ti.value = ty.value; };
    },
    onSubmit: o => { if (o.dept_id === '') throw new ValidationError('부서를 고르세요. 모든 부서의 일정이면 ‘교회 공통’이에요.'); const type = o.type === '__new__' ? store.addScheduleType(o.newtype) : o.type; store.saveSchedule({ ...v, ...o, type, dept_id: Number(o.dept_id) }); seriesToast(); } });
}
function vSchedule(id) {
  const s = store.schedule(id); if (!s) { page('🗓️', '일정', '', '<div class="callout bad">일정을 찾을 수 없습니다.</div>'); return; }
  const n = store.seriesCount('schedule', id);
  page(typeIco({ type: 'schedule', kind: s.type }), s.title, `${deptTag(s.dept_id)} ${esc(s.type)}`, `<div class="row noprint"><button data-go="#plan">달력</button><button data-act="editSchedule" data-id="${id}">수정</button>${n > 1 ? `<button data-act="delSeries" data-kind="schedule" data-id="${id}">이 날짜부터 반복 ${n}개 삭제</button>` : ''}<span class="sp"></span><button class="dng" data-act="delSchedule" data-id="${id}">삭제</button></div>
  <dl class="props" style="margin-top:14px"><dt>날짜</dt><dd>${md(s.date)} ${esc(s.time)}</dd><dt>교회력</dt><dd>${esc(churchLabel(s.date))}</dd>${s.color ? `<dt>달력 색</dt><dd><span class="evdot ev-${esc(s.color)}"></span>${esc((EVENT_COLORS.find(c => c[0] === s.color) || [])[1] || '')}</dd>` : ''}<dt>장소</dt><dd>${esc(s.place) || '-'}</dd><dt>담당자</dt><dd>${esc(s.owner) || '-'}</dd><dt>메모</dt><dd style="white-space:pre-wrap">${esc(s.note) || '-'}</dd></dl>`);
}
function vScheduleList(tabs) {
  const t = today(); const all = store.schedules(did()).filter(s => inScope(s.dept_id)).map(s => ({ ...s, _t: 'schedule' }));
  const les = UI.calLes ? store.calendar(did(), t, `${Number(t.slice(0, 4)) + 1}-12-31`, { services: false, lessons: true }).filter(i => i.type === 'lesson').slice(0, 60).map(i => ({ _t: 'lesson', id: i.id, date: i.date, time: i.time, title: i.title, type: '공과', dept_id: i.dept_id, place: i.cname || '' })) : [];
  const rows = [...all.filter(s => s.date < t).slice(-5), ...[...all.filter(s => s.date >= t), ...les.filter(l => inScope(l.dept_id))].sort((x, y) => x.date.localeCompare(y.date))];
  page('🗓️', '일정·계획', '교사 기도회·회의 같은 모임을 등록해요. ‘반복’을 쓰면 여러 주를 한 번에 만들 수 있어요.', `${tabs}${fbar({ common: true })}<div class="row noprint" style="margin-bottom:12px"><button class="pri" data-act="newSchedule">+ 새 일정</button><button data-act="pdfImport">PDF에서 가져오기</button><span class="sp"></span><label class="small"><input type="checkbox" data-calles${UI.calLes ? ' checked' : ''}> 공과도 함께 보기</label></div><div class="tablewrap"><table class="t"><thead><tr><th>날짜</th><th>일정</th><th>구분</th><th>부서</th><th>장소</th></tr></thead><tbody>${rows.map(s => `<tr class="link${s.date < t ? ' former' : ''}${s._t === 'lesson' ? ' lesrow' : ''}" data-open="${s._t === 'lesson' ? 'service' : 'schedule'}/${s.id}"><td>${md(s.date)} <span class="mute small">${esc(s.time)}</span></td><td>${s.color ? `<span class="evdot ev-${esc(s.color)}"></span>` : ''}<b>${esc(s.title)}</b></td><td>${esc(s.type)}</td><td>${deptTag(s.dept_id)}</td><td>${esc(s.place)}</td></tr>`).join('') || `<tr><td colspan="5">${emptyState('등록된 일정이 없어요', '교사 기도회·교사 회의 같은 모임을 넣어 보세요. 매주 하는 모임은 ‘반복’을 매주로 하면 한 번에 만들어져요.', '<button class="sm pri" data-act="newSchedule">+ 일정 만들기</button>')}</td></tr>`}</tbody></table></div><p class="mute small">지난 일정은 최근 5개만 보여요.</p>`);
}

// ----- 인원·출석 -----
const peopleTabs = () => `<div class="tabs"><a data-pptab="att" class="${UI.peopleTab === 'att' ? 'on' : ''}">출석 현황</a><a data-pptab="roster" class="${UI.peopleTab === 'roster' ? 'on' : ''}">명단</a><a data-pptab="visit" class="${UI.peopleTab === 'visit' ? 'on' : ''}">심방·돌봄</a></div>`;
function vPeople() {
  { const g = store.get(); if (!UI.ppTouched && !g.demo && !g.people.length) UI.peopleTab = 'roster'; } // 아직 명단이 비어 있으면(처음 쓰는 사람) 0으로 가득한 통계 대신 명단(등록)부터 보여 준다. 탭을 직접 누르면 그 선택을 따른다
  const tabs = peopleTabs();
  if (UI.peopleTab === 'att' && !did()) return overview().attendance();
  if (UI.peopleTab === 'att') {
    const d = workDept(); const M = store.attendanceMatrix(d, { last: 8 });
    const recIdx = M.services.map((s, i) => i).filter(i => M.rows.some(r => r.cells[i] !== null && r.cells[i] !== undefined)); const lastI = recIdx[recIdx.length - 1];
    const avg = recIdx.length ? Math.round(recIdx.reduce((a, i) => a + (M.totals[i] || 0), 0) / recIdx.length * 10) / 10 : null; const lowN = M.rows.filter(r => !r.former && r.rate !== null && r.rate < 50).length; const memN = M.rows.filter(r => !r.former).length;
    const done = M.services.map(s => store.serviceStat(s.id)); const comp = done.reduce((a, x) => [a[0] + x.recorded.size, a[1] + x.enrolled.size], [0, 0]);
    const attStrip = recIdx.length ? `<div class="strip" role="group" aria-label="출석 요약"><div class="key"><div class="k">가장 최근 예배</div><div class="v">${M.totals[lastI]}명</div><div class="s">${md(M.services[lastI].date)} 출석</div></div><div><div class="k">평균 출석</div><div class="v">${avg}명</div><div class="s">${comp[1] ? `기록 완료율 ${Math.round(comp[0] / comp[1] * 100)}% · ` : ''}기록한 ${recIdx.length}회 평균</div></div><div class="${lowN ? 'warn' : ''}"><div class="k">출석률 50% 미만</div><div class="v">${lowN}명</div><div class="s">${lowN ? '연락해 볼 사람을 확인하세요' : '해당 없음'}</div></div><div><div class="k">현재 명단</div><div class="v">${memN}명</div><div class="s">최근 ${M.services.length}회 기준</div></div></div>` : '';
    page('👥', '인원·출석', `${deptTag(d)} 최근 정기예배 ${M.services.length}회 · ○ 출석 · × 결석 · 빈칸 미기록`, `${tabs}${attStrip}<div class="row noprint" style="margin-bottom:10px"><button class="pri" data-go="#checkin">출석 체크</button><span class="sp"></span><button class="ghost" data-act="print">인쇄</button><button class="ghost" data-act="csvAtt">엑셀(CSV)로 내려받기</button></div><div class="tablewrap"><table class="t att"><thead><tr><th>이름 (반)</th>${M.services.map(s => `<th title="${esc(s.title)}" class="${s.date === today() ? 'cur' : ''}"><a data-open="service/${s.id}" style="cursor:pointer">${Number(s.date.slice(5, 7))}/${Number(s.date.slice(8))}<small>${dow(s.date)}</small></a></th>`).join('')}<th>출석</th><th>출석률</th></tr></thead><tbody>${M.rows.map(r => `<tr class="${[r.former ? 'former' : '', !r.former && r.rate !== null && r.rate < 50 ? 'low' : ''].filter(Boolean).join(' ')}"><td><div class="who"><span class="avatar sm dk-${dk(d)}">${esc(r.person.name.slice(0, 1))}</span><span><b>${esc(r.person.name)}</b>${r.person.birth_year && M.rows.filter(x => x.person.name === r.person.name).length > 1 ? ` <span class="mute small">${r.person.birth_year}년생</span>` : ''}<br><span class="mute small">${esc(r.person.class_name)}${r.former ? ' · 이전 부서원' : ''}</span></span></div></td>${r.cells.map(c => `<td class="${c === 1 ? 'p' : c === 0 ? 'a' : 'n'}"><span class="mk" title="${c === 1 ? '출석' : c === 0 ? '결석' : '미기록'}">${c === 1 ? '✓' : c === 0 ? '✕' : '·'}</span></td>`).join('')}<td><b>${r.present}</b></td><td class="rate ${r.rate !== null && r.rate < 50 ? 'lo' : ''}">${r.rate === null ? '-' : r.rate + '%'}${r.rate === null ? '' : barHtml(r.rate, 100)}</td></tr>`).join('') || `<tr><td colspan="${M.services.length + 3}">${emptyState('아직 출석 기록이 없어요', '먼저 ‘인원’을 등록하고, ‘예배’에서 정기예배를 만들어 출석을 체크하면 이 표에 최근 8회가 모여요.', '<button class="sm" data-act="newPerson">+ 인원 등록</button><button class="sm" data-go="#services">예배로 가기</button>')}</td></tr>`}</tbody><tfoot><tr><td>합계(출석 인원)</td>${M.totals.map(n => `<td class="c">${n}</td>`).join('')}<td colspan="2"></td></tr></tfoot></table></div><p class="mute small">출석률이 50% 미만이면 빨간색으로 표시됩니다. 보호자 연락처·알레르기 같은 민감 정보는 이 앱이 수집하지 않습니다.</p>`);
  } else {
    if (UI.peopleTab === 'visit') return vVisits(tabs);
    const st = UI.pstatus || 'active'; const list = store.people({ deptId: did(), status: st }).filter(p => inScope(p.dept_id)); const sel = new Set([...UI.psel].filter(id => list.some(p => p.id === id))); UI.psel = sel;
    page('👥', '인원·출석', `${list.length}명`, `${tabs}${fbar()}<div class="row noprint" style="margin-bottom:10px"><button class="pri" data-act="newPerson">+ 인원 등록</button><button data-go="#dups">중복·소속 확인</button><input type="search" data-pq placeholder="이름으로 찾기" aria-label="명단에서 이름 찾기" value="${esc(UI.pq || '')}" class="namesearch"><span class="mute small" id="pq-count" aria-live="polite"></span><button data-act="peopleImport">양식으로 한꺼번에 등록</button><select data-pstatus><option value="active"${st === 'active' ? ' selected' : ''}>현재 명단</option><option value="graduated"${st === 'graduated' ? ' selected' : ''}>졸업·이동</option><option value="inactive"${st === 'inactive' ? ' selected' : ''}>비활성</option><option value="away"${st === 'away' ? ' selected' : ''}>장기 부재</option><option value="all"${st === 'all' ? ' selected' : ''}>전체</option></select>${(() => { const bd = list.filter(p => birthdayIn(p.info, today())); return bd.length ? `<span class="tag ok" title="${esc(bd.map(p => p.name + ' ' + p.info.birth.slice(5).replace('-', '/')).join(', '))}">이번 달 생일 ${bd.length}명</span>` : ''; })()}<label class="small"><input type="checkbox" data-pmask${UI.pmask ? ' checked' : ''}> 연락처 가리기</label><span class="sp"></span><button class="ghost" data-act="csvRoster">엑셀(CSV)로 내려받기</button><button class="ghost" data-act="peopleTemplate">등록 양식 내려받기</button><button class="ghost" data-act="pdfPeople">PDF에서 가져오기</button></div>${sel.size ? `<div class="callout noprint" style="margin-bottom:10px"><span class="ci">${IC.alert}</span><div class="sp"><b>${sel.size}명 선택</b></div><button class="sm pri" data-act="bulkMove">부서·반 이동</button><button class="sm" data-act="bulkRetire">명단 제외</button><button class="sm" data-act="bulkClear">선택 해제</button></div>` : ''}<div class="tablewrap"><table class="t"><thead><tr><th style="width:34px"><input type="checkbox" data-pselall aria-label="전체 선택"${list.length && sel.size === list.length ? ' checked' : ''}></th><th>이름</th><th>구분</th><th>부서</th><th>반·조</th><th>생일</th><th>연락처</th><th class="c">교회 등록</th><th>상태</th><th></th></tr></thead><tbody>${list.map(p => `<tr data-name="${esc(p.name)}" class="${sel.has(p.id) ? 'picked' : ''}"><td><input type="checkbox" data-psel="${p.id}"${sel.has(p.id) ? ' checked' : ''} aria-label="${esc(p.name)} 선택"></td><td><a class="plink" data-act="personCard" data-id="${p.id}"><b>${esc(p.display)}</b></a>${p.info && p.info.health ? ' <span class="tag warn" title="알레르기·건강 주의">주의</span>' : ''}</td><td>${KIND[p.kind]}</td><td>${deptTag(p.dept_id)}</td><td>${esc(p.class_name)}</td><td class="nowrap">${p.info && p.info.birth ? `<button class="sm ghost" data-act="birthEdit" data-id="${p.id}" title="${esc(p.info.birth)}">${Number(p.info.birth.slice(5, 7))}월 ${Number(p.info.birth.slice(8))}일</button>` : `<button class="sm ghost" data-act="birthEdit" data-id="${p.id}">+ 생일</button>`}</td><td class="nowrap">${(() => { const ph = mainPhone(p.info); if (!ph) return `<button class="sm ghost" data-act="personInfo" data-id="${p.id}">+ 정보</button>`; const who = p.info.phone ? '' : '<span class="mute small">보호자 </span>'; return UI.pmask ? who + esc(maskPhone(ph)) : `${who}<a href="${esc(telHref(ph))}">${esc(ph)}</a>`; })()}</td><td class="c">${p.info && p.info.church_reg ? '<span class="tag ok">등록</span>' : '<span class="mute">—</span>'}</td><td>${p.status === 'active' ? '' : '<span class="tag">' + ({ graduated: '졸업·이동', inactive: '비활성', away: `장기 부재${p.away ? ' · ' + esc(p.away.reason) : ''}` }[p.status] || '') + '</span>'}</td><td><button class="sm" data-act="editPerson" data-id="${p.id}">수정</button> <button class="sm" data-act="movePerson" data-id="${p.id}">이동</button> <button class="sm" data-act="personVisits" data-id="${p.id}">심방</button> ${p.status === 'active' ? `<button class="sm" data-act="awayPerson" data-id="${p.id}">장기 부재</button> <button class="sm" data-act="retire" data-id="${p.id}">명단 제외</button>` : p.status === 'away' ? `<button class="sm" data-act="backPerson" data-id="${p.id}">돌아왔어요</button>` : `<button class="sm" data-act="reactivate" data-id="${p.id}">복귀</button>`}</td></tr>`).join('') || `<tr><td colspan="8">${emptyState('명단이 비어 있어요', '아동·청년·교사를 반(조)과 함께 등록하세요. 출생년도를 넣으면 같은 이름도 구분돼요. 이름을 누르면 연락처·주소·보호자·건강 주의 같은 상세 정보를 적을 수 있어요.', '<button class="sm pri" data-act="newPerson">+ 인원 등록</button><button class="sm" data-act="peopleImport">양식으로 한꺼번에 등록</button>')}</td></tr>`}</tbody></table></div><p class="help mute small">‘명단 제외’는 현재 명단에서만 빼며 과거 출석·행사 기록은 그대로 남습니다.</p>`);
  }
  if (UI.pq) filterRoster();
}

// ----- 회계 -----
function txTable(rows) {
  const inc = rows.filter(t => t.kind === 'income').reduce((a, t) => a + t.amount, 0), exp = rows.filter(t => t.kind === 'expense').reduce((a, t) => a + t.amount, 0);
  return `<div class="tablewrap"><table class="t"><thead><tr><th>날짜</th>${did() ? '' : '<th>부서</th>'}<th>구분</th><th>항목</th><th>적요</th><th>행사</th><th class="num">금액</th><th>영수증</th><th></th></tr></thead><tbody>${rows.map(t => `<tr class="${t.kind === 'income' ? 'tx-in' : 'tx-out'}"><td>${md(t.date)}</td>${did() ? '' : `<td>${deptTag(t.dept_id)}</td>`}<td><span class="tag ${t.kind === 'income' ? 'in' : 'out'}">${t.kind === 'income' ? '수입' : '지출'}</span></td><td>${esc(t.category)}</td><td>${esc(t.memo)}</td><td class="mute small">${esc((store.ev(t.event_id) || {}).title || '')}</td><td class="num ${t.kind === 'income' ? 'amt-in' : 'amt-out'}">${t.kind === 'income' ? '+' : '−'}${won(t.amount)}</td><td>${t.receipt ? `<button class="sm" data-act="viewReceipt" data-id="${t.id}">보기</button>` : '<span class="mute small">-</span>'}</td><td><button class="sm" data-act="editTx" data-id="${t.id}">수정</button> <button class="sm ghost dng" data-act="voidTx" data-id="${t.id}">취소</button></td></tr>`).join('') || `<tr><td colspan="8">${emptyState('거래가 없어요', '지출이나 수입을 등록하면 여기와 예산 현황에 반영돼요. 행사와 관계있다면 ‘연결 행사’를 고르세요.', '<button class="sm pri" data-act="newTx">+ 지출 등록</button>')}</td></tr>`}</tbody><tfoot><tr><td colspan="5">합계 (<span class="amt-in">수입 ${won(inc)}</span> · <span class="amt-out">지출 ${won(exp)}</span>)</td><td class="num">${inc - exp < 0 ? '−' : '+'}${won(Math.abs(inc - exp))}</td><td></td><td></td></tr></tfoot></table></div>`;
}
function vMoney() {
  if (!did()) return overview().money();
  const ids = did() ? [did()] : store.depts().map(d => d.id); const sums = ids.map(i => ({ d: store.dept(i), s: store.deptSummary(i, UI.year) }));
  const tot = sums.reduce((a, { s }) => ({ b: a.b + s.budget, i: a.i + s.income, e: a.e + s.expense }), { b: 0, i: 0, e: 0 });
  const wd = workDept(); const mo = store.monthly(wd, UI.year); const month = UI.mmonth || ''; const kindF = UI.txkind || '';
  const allTx = store.transactions({ deptId: did(), year: UI.year, month: month || undefined }); const txs = kindF ? allTx.filter(t => t.kind === kindF) : allTx; const nIn = allTx.filter(t => t.kind === 'income').length; const nOut = allTx.length - nIn;
  page('💰', '회계', `${yearSel()} <span class="mute small">행사 지출은 부서 합계에 한 번만 포함됩니다.</span>`, `<div class="strip five" role="group" aria-label="회계 요약"><div><div class="k">예산</div><div class="v">${won(tot.b)}</div><div class="s">${UI.year}년 항목 합계</div></div><div><div class="k">지출</div><div class="v amt-out">${won(tot.e)}</div><div class="s">${tot.b ? `예산의 ${Math.round(tot.e / tot.b * 100)}% 사용` : '예산 없음'}</div>${tot.b ? `<div style="margin-top:6px">${barHtml(tot.e, tot.b)}</div>` : ''}</div><div class="key ${tot.b && tot.b - tot.e < 0 ? 'warn' : ''}"><div class="k">예산 잔액</div><div class="v">${tot.b ? won(tot.b - tot.e) : '예산 미설정'}</div><div class="s">예산 − 지출${tot.b - tot.e < 0 ? ' <span class="tag bad">초과</span>' : ''}</div></div><div><div class="k">수입</div><div class="v amt-in">${won(tot.i)}</div><div class="s">참가비·후원 등</div></div><div class="${tot.i - tot.e < 0 ? 'warn' : ''}"><div class="k">수입·지출 차액</div><div class="v" style="${tot.i - tot.e >= 0 ? 'color:var(--good)' : ''}">${won(tot.i - tot.e)}</div><div class="s">수입 − 지출 (예산 잔액과는 다른 값)</div></div></div>
  <h2>예산 대비 집행 <button class="sm noprint" data-act="editBudget">+ 예산 항목</button> <button class="sm ghost noprint" data-act="pdfBudget">PDF에서 가져오기</button></h2>${sums.map(({ d, s }) => `<h3 style="margin-top:14px">${deptTag(d.id)} <span class="mute small">행사 지출 ${won(s.event_expense)} · 행사 외 ${won(s.non_event_expense)}</span></h3><div class="tablewrap"><table class="t"><thead><tr><th>항목</th><th class="num">예산</th><th class="num">지출</th><th class="num">예산 잔액</th><th style="width:22%">집행률</th></tr></thead><tbody>${s.byCategory.map(c => `<tr><td>${esc(c.category)}</td><td class="num">${won(c.budget)}</td><td class="num">${won(c.spent)}</td><td class="num" style="color:${c.remaining < 0 ? 'var(--orange)' : 'inherit'};font-weight:600">${won(c.remaining)}</td><td><div class="row small" style="gap:6px;margin-bottom:4px"><b>${c.budget ? Math.round(c.spent / c.budget * 100) + '%' : '-'}</b>${c.remaining < 0 ? '<span class="tag bad">초과</span>' : ''}</div>${barHtml(c.spent, c.budget)}</td></tr>`).join('') || `<tr><td colspan="5">${emptyState('예산 항목이 없어요', `${UI.year}년 예산을 항목별로 넣으면 예산 잔액이 계산돼요. 예: ${BUDGET_SUGGESTIONS.slice(0, 4).join(' · ')}`, '<button class="sm pri" data-act="editBudget">+ 예산 항목 입력</button>')}</td></tr>`}</tbody><tfoot><tr><td>합계</td><td class="num">${won(s.budget)}</td><td class="num">${won(s.expense)}</td><td class="num">${won(s.budget_remaining)}</td><td>${barHtml(s.expense, s.budget)}</td></tr></tfoot></table></div>`).join('')}
  <h2>월별 수입·지출 <span class="mute small">${esc(store.dept(wd).name)}</span></h2><div class="tablewrap"><table class="t"><thead><tr><th>월</th><th class="num">수입</th><th class="num">지출</th><th class="num">차액</th></tr></thead><tbody>${mo.map(m => `<tr><td>${m.month}월</td><td class="num amt-in">${m.income ? won(m.income) : '-'}</td><td class="num amt-out">${m.expense ? won(m.expense) : '-'}</td><td class="num" style="color:${m.net < 0 ? 'var(--red)' : 'inherit'}">${m.income || m.expense ? won(m.net) : '-'}</td></tr>`).join('')}</tbody><tfoot><tr><td>합계</td><td class="num amt-in">${won(mo.reduce((a, m) => a + m.income, 0))}</td><td class="num amt-out">${won(mo.reduce((a, m) => a + m.expense, 0))}</td><td class="num">${won(mo.reduce((a, m) => a + m.net, 0))}</td></tr></tfoot></table></div>
  <h2>거래 내역</h2><div class="row noprint" style="margin-bottom:10px"><button class="pri" data-act="newTx">+ 지출·수입 등록</button><button data-go="#report">월 결산 보고서</button><button data-go="#annual">연말 보고서</button><select data-mmonth aria-label="월 선택"><option value="">전체 월</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${String(month) === String(i + 1) ? ' selected' : ''}>${i + 1}월</option>`).join('')}</select><span class="seg txseg" role="group" aria-label="거래 구분 거르기"><button class="sm ${!kindF ? 'on' : ''}" data-txkind="" aria-pressed="${!kindF}">전체 ${allTx.length}</button><button class="sm in ${kindF === 'income' ? 'on' : ''}" data-txkind="income" aria-pressed="${kindF === 'income'}">수입만 ${nIn}</button><button class="sm out ${kindF === 'expense' ? 'on' : ''}" data-txkind="expense" aria-pressed="${kindF === 'expense'}">지출만 ${nOut}</button></span><span class="sp"></span><button class="ghost" data-act="pdfTx">PDF에서 가져오기</button><button class="ghost" data-act="csvTx">엑셀(CSV)</button></div>${txTable(txs)}`);
}
function txForm(v = {}) {
  const wd = Number(v.dept_id || workDept()); const evs = store.get().events.filter(e => e.dept_id === wd);
  const cats = [...new Set([...store.get().budgets.filter(b => b.dept_id === wd).map(b => b.category), ...BUDGET_SUGGESTIONS])];
  form({ title: v.id ? '거래 수정' : '지출·수입 등록', values: { kind: 'expense', date: today(), dept_id: newDept(), event_id: '', ...v, event_id: v.event_id || '' }, fields: [{ k: 'kind', label: '구분', type: 'select', options: [['expense', '지출'], ['income', '수입']] }, { k: 'dept_id', label: '부서', type: 'select', options: deptSelect() }, { k: 'date', label: '날짜', type: 'date', req: true }, { k: 'amount', label: '금액 (원, 정수)', type: 'number', req: true, ph: '예: 45000', hint: '쉼표 없이 숫자만. 0은 입력할 수 없어요.' }, { k: 'category', label: '항목', list: cats, hint: '예산 항목과 같은 이름으로 쓰면 예산 대비 집행에 잡혀요.' }, { k: 'event_id', label: '연결 행사 (선택)', type: 'select', options: [['', '(행사와 무관한 부서 지출)'], ...evs.map(e => [e.id, `${e.start_date} ${e.title}`])], hint: '연결하면 행사 결산에도 보이고, 부서 합계에는 한 번만 더해져요.' }, { k: 'memo', label: '적요', ph: '예: 간식 구입' }, ...(v.receipt ? [{ k: 'receipt_act', label: '현재 영수증 사진', type: 'select', options: [['keep', '그대로 두기'], ['remove', '삭제하기']] }] : []), { k: 'receipt_file', label: v.receipt ? '영수증 사진 바꾸기 (선택)' : '영수증 사진 (선택)', type: 'file', accept: 'image/*', capture: true, hint: `휴대폰에서는 바로 촬영할 수 있어요. 카드번호·주민등록번호·실명 같은 개인정보는 가리고 찍어 주세요. 사진은 올리기 전에 작게 줄이고 위치 정보 등은 지워요. ${RCP.account ? '사진은 내 계정의 서버에만 저장돼요.' : '로그인 전에는 이 브라우저에만 저장돼요.'} 사진은 백업 파일(JSON)에 들어가지 않으니, 종이 영수증도 보관하세요.` }],
    onSubmit: async o => {
      const rec = { ...o, dept_id: Number(o.dept_id), amount: o.amount === '' ? NaN : Number(o.amount), receipt: v.receipt && o.receipt_act !== 'remove' ? v.receipt : null }; delete rec.receipt_file; delete rec.receipt_act; let fresh = null;
      if (o.receipt_file && GUEST) throw new Error('게스트 모드에서는 영수증 사진을 올릴 수 없어요. 로그인하면 쓸 수 있어요.');
      if (o.receipt_file) { fresh = await RCP.put(await compressImage(o.receipt_file)); rec.receipt = fresh; }
      try { if (v.id) store.updateTransaction(v.id, rec); else store.addTransaction(rec); } catch (e) { if (fresh) await RCP.remove(fresh); throw e; }
      if (v.receipt && rec.receipt !== v.receipt) RCP.remove(v.receipt); toast('저장했습니다.');
    } });
}

// ----- 심방·돌봄 기록 -----
const VISIT_HINT = '<p class="mute small">짧게 적어 주세요(300자). 질병·가정 사정 같은 민감한 내용, 연락처·주소는 적지 마세요. 교사·담당자가 다음 연락을 챙기기 위한 메모입니다.</p>';
function visitForm(v = {}) {
  const people = store.people({ deptId: did() });
  form({ title: v.id ? '기록 수정' : '심방·돌봄 기록', intro: VISIT_HINT, values: { date: today(), type: '심방', ...v },
    fields: [...(v.person_id ? [] : [{ k: 'person_id', label: '사람', type: 'select', options: people.map(p => [p.id, `${p.display} (${p.class_name || '-'})`]) }]), { k: 'date', label: '날짜', type: 'date', req: true }, { k: 'type', label: '방법', type: 'select', options: VISIT_TYPES.map(x => [x, x]) }, { k: 'note', label: '내용', type: 'textarea', ph: '예: 결석 안부 전화, 다음 주 출석 약속' }, { k: 'follow_up', label: '다음 연락 예정일 (선택)', type: 'date', hint: '정하면 이 날까지 ‘다음 연락’ 표시가 남아요.' }],
    onSubmit: o => { store.addVisit({ ...v, ...o }); toast('저장했습니다.'); } });
}
function visitRows(list, withName) {
  return list.map(v => `<tr><td>${md(v.date)}</td>${withName ? `<td><b>${esc(v.person ? v.person.name : '(삭제됨)')}</b><br><span class="mute small">${esc(v.person ? v.person.class_name : '')}</span></td>` : ''}<td>${esc(v.type)}</td><td style="white-space:pre-wrap">${esc(v.note)}${v.follow_up ? `<br><span class="tag ${v.follow_up < today() ? 'bad' : 'warn'}">다음 연락 ${md(v.follow_up)}</span>` : ''}</td><td class="noprint"><button class="sm" data-act="editVisit" data-id="${v.id}">수정</button> <button class="sm ghost dng" data-act="delVisit" data-id="${v.id}">삭제</button></td></tr>`).join('');
}
function vVisits(tabs) {
  const sum = store.visitSummary(did()).filter(r => inScope((r.person || r).dept_id)).sort((a, b) => (b.days ?? 99999) - (a.days ?? 99999)); const recent = store.visits({ deptId: did() }).filter(v => inScope((store.person(v.person_id) || {}).dept_id)).slice(0, 30);
  page('👥', '인원·출석', `심방·돌봄 기록 · 현재 명단 ${sum.length}명`, `${tabs}${fbar()}<div class="row noprint" style="margin-bottom:10px"><button class="pri" data-act="newVisit">+ 기록 추가</button><button class="ghost" data-act="csvVisits">엑셀(CSV)로 내려받기</button></div>${VISIT_HINT}
  <h2>오래 연락하지 못한 순서</h2><div class="tablewrap"><table class="t"><thead><tr><th>이름 (반)</th><th>마지막 기록</th><th>경과</th><th>다음 연락</th><th class="noprint"></th></tr></thead><tbody>${sum.map(r => `<tr><td><b>${esc(r.person.name)}</b> <span class="mute small">${esc(r.person.class_name)}</span></td><td>${r.last ? md(r.last) : '<span class="mute">기록 없음</span>'}</td><td>${r.days === null ? '<span class="tag warn">기록 없음</span>' : `<span class="tag ${r.days >= 60 ? 'warn' : ''}">${r.days}일 전</span>`}</td><td>${r.next ? md(r.next) : '-'}</td><td class="noprint"><button class="sm" data-act="personVisits" data-id="${r.person.id}">기록 보기</button></td></tr>`).join('') || `<tr><td colspan="5">${emptyState('명단이 비어 있어요', '인원을 먼저 등록하면 여기에서 심방·돌봄 기록을 챙길 수 있어요.', '<button class="sm pri" data-go="#people">명단으로 가기</button>')}</td></tr>`}</tbody></table></div>
  <h2>최근 기록</h2><div class="tablewrap"><table class="t"><thead><tr><th>날짜</th><th>이름</th><th>방법</th><th>내용</th><th class="noprint"></th></tr></thead><tbody>${visitRows(recent, true) || '<tr><td colspan="5" class="mute">아직 기록이 없어요. ‘+ 기록 추가’로 시작하세요.</td></tr>'}</tbody></table></div>`);
}

// ----- 비품 -----
function assetForm(v = {}) {
  form({ title: v.id ? '비품 수정' : '비품 추가', values: { dept_id: newDept(), category: ASSET_CATEGORIES[0], status: ASSET_STATUS[0], qty: 1, ...v },
    fields: [{ k: 'dept_id', label: '부서', type: 'select', options: deptSelect() }, { k: 'name', label: '품목 이름', req: true, ph: '예: 이동식 스피커' }, { k: 'category', label: '구분', type: 'select', options: ASSET_CATEGORIES.map(x => [x, x]) }, { k: 'place', label: '보관 장소', ph: '예: 교육관 창고' }, { k: 'qty', label: '수량', type: 'number' }, { k: 'status', label: '상태', type: 'select', options: ASSET_STATUS.map(x => [x, x]) }, { k: 'note', label: '메모', type: 'textarea', ph: '구입 시기, 관리 방법 등' }],
    onSubmit: o => { store.saveAsset({ ...v, ...o, dept_id: Number(o.dept_id) }); toast('저장했습니다.'); } });
}
function vAssets() {
  const all = store.assets(did()).filter(a => inScope(a.dept_id)); const places = [...new Set(all.map(a => a.place).filter(Boolean))]; const f = UI.asset;
  const list = all.filter(a => (!f.place || a.place === f.place) && (!f.status || a.status === f.status));
  page('🧰', '비품', `교구·악기·기기 등 ${all.length}종 ${all.some(a => a.status === '수리 중') ? '· <span class="tag warn">수리 중 ' + all.filter(a => a.status === '수리 중').length + '건</span>' : ''}`, `${fbar()}<div class="row noprint" style="margin-bottom:12px"><button data-go="#admin">행정</button><button class="pri" data-act="newAsset">+ 비품 추가</button><button data-act="pdfAssets">PDF에서 가져오기</button><select data-afilter="place"><option value="">모든 장소</option>${places.map(p => `<option${f.place === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select><select data-afilter="status"><option value="">모든 상태</option>${ASSET_STATUS.map(s => `<option${f.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select><span class="sp"></span><button data-act="csvAssets">엑셀(CSV)로 내려받기</button><button data-act="print">인쇄</button></div>
  <div class="tablewrap"><table class="t"><thead><tr><th>품목</th><th>구분</th><th>장소</th><th class="num">수량</th><th>상태</th><th>부서</th><th class="num">수리</th></tr></thead><tbody>${list.map(a => `<tr class="link" data-open="asset/${a.id}"><td><b>${esc(a.name)}</b></td><td>${esc(a.category)}</td><td>${esc(a.place)}</td><td class="num">${a.qty}</td><td><span class="tag ${a.status === '수리 중' ? 'warn' : a.status === '폐기' ? '' : 'ok'}">${esc(a.status)}</span></td><td>${deptTag(a.dept_id)}</td><td class="num">${(a.repairs || []).length || '-'}</td></tr>`).join('') || `<tr><td colspan="7">${emptyState('등록된 비품이 없어요', '교구·악기·음향 장비·의자처럼 부서에서 쓰는 물품을 적어 두면 어디에 무엇이 있는지, 수리는 언제 했는지 한눈에 볼 수 있어요.', '<button class="sm pri" data-act="newAsset">+ 비품 추가</button>')}</td></tr>`}</tbody></table></div>`);
}
function vAsset(id) {
  const a = store.asset(id); if (!a) { page('🧰', '비품', '', '<div class="callout bad">비품을 찾을 수 없습니다.</div>'); return; }
  const rep = (a.repairs || []).slice().sort((x, y) => y.date.localeCompare(x.date)); const total = rep.reduce((s, r) => s + (r.cost || 0), 0);
  page('🧰', a.name, `${deptTag(a.dept_id)} ${esc(a.category)}`, `<div class="row noprint"><button data-go="#assets">목록</button><button data-act="editAsset" data-id="${id}">수정</button><span class="sp"></span><button class="dng" data-act="delAsset" data-id="${id}">삭제</button></div>
  <dl class="props" style="margin-top:14px"><dt>보관 장소</dt><dd>${esc(a.place) || '-'}</dd><dt>수량</dt><dd>${a.qty}</dd><dt>상태</dt><dd>${esc(a.status)}</dd>${a.note ? `<dt>메모</dt><dd style="white-space:pre-wrap">${esc(a.note)}</dd>` : ''}</dl>
  <h2>수리 내역 <button class="sm noprint" data-act="newRepair" data-id="${id}">+ 추가</button></h2><div class="tablewrap"><table class="t"><thead><tr><th>날짜</th><th>내용</th><th class="num">수리비</th><th class="noprint"></th></tr></thead><tbody>${rep.map(r => `<tr><td>${md(r.date)}</td><td>${esc(r.note)}</td><td class="num">${r.cost ? won(r.cost) : '-'}</td><td class="noprint"><button class="sm ghost dng" data-act="delRepair" data-id="${id}/${r.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="4" class="mute">수리 기록이 없어요.</td></tr>'}</tbody>${rep.length ? `<tfoot><tr><td colspan="2">합계</td><td class="num">${won(total)}</td><td class="noprint"></td></tr></tfoot>` : ''}</table></div><p class="mute small noprint">수리비를 회계에도 남기려면 회계에서 지출로 따로 등록하세요(이 화면의 수리비는 기록용이에요).</p>`);
}

// ----- 월 결산 보고서(인쇄용) -----
function vReport() {
  const [y, m] = UI.rep.month.split('-').map(Number); const R = store.monthlyReport(did(), y, m); const scope = did() ? store.dept(did()).name : `${allScope()} 전체`; const withRc = R.rows.filter(t => t.receipt);
  page('💰', `${y}년 ${m}월 결산 보고서`, esc(scope), `<div class="row noprint" style="margin-bottom:12px"><button data-go="#money">회계</button><input type="month" data-repmonth value="${UI.rep.month}" aria-label="결산 월"><label class="small"><input type="checkbox" data-repimg${UI.rep.rc ? ' checked' : ''}> 영수증 사진도 함께 인쇄</label><span class="sp"></span><button class="pri" data-act="print">인쇄</button></div>
  <div class="statrow"><div class="card sc"><div class="k">이달 수입</div><div class="v">${won(R.income)}</div></div><div class="card sc"><div class="k">이달 지출</div><div class="v">${won(R.expense)}</div></div><div class="card sc key"><div class="k">수입 − 지출</div><div class="v" style="${R.net < 0 ? 'color:var(--orange)' : ''}">${won(R.net)}</div></div><div class="card sc"><div class="k">${y}년 ${m}월까지 누계 지출</div><div class="v">${won(R.ytdExpense)}</div></div></div>
  ${R.receipts.without ? `<div class="callout warn" style="margin-bottom:14px"><span class="ci">${IC.alert}</span><div class="sp">영수증이 붙지 않은 지출이 <b>${R.receipts.without}건 (${won(R.receipts.withoutAmount)})</b> 있어요. 종이 영수증과 맞춰 보세요.</div></div>` : (R.rows.some(t => t.kind === 'expense') ? '<div class="callout" style="margin-bottom:14px"><span class="ci">${IC.alert}</span><div class="sp">이달 지출은 모두 영수증이 붙어 있어요.</div></div>' : '')}
  <h2>예산 항목별 집행</h2><div class="tablewrap"><table class="t"><thead><tr><th>항목</th><th class="num">연 예산</th><th class="num">이달 지출</th><th class="num">누계 지출</th><th class="num">예산 잔액</th></tr></thead><tbody>${R.categories.map(c => `<tr><td>${esc(c.category)}</td><td class="num">${c.budget ? won(c.budget) : '-'}</td><td class="num">${c.month ? won(c.month) : '-'}</td><td class="num">${c.ytd ? won(c.ytd) : '-'}</td><td class="num" style="color:${c.budget && c.remaining < 0 ? 'var(--orange)' : 'inherit'}">${c.budget ? won(c.remaining) : '-'}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">예산 항목과 지출이 없어요.</td></tr>'}</tbody></table></div>
  <h2>거래 내역</h2><div class="tablewrap"><table class="t"><thead><tr><th>날짜</th><th>구분</th><th>항목</th><th>적요</th><th class="num">금액</th><th>영수증</th></tr></thead><tbody>${R.rows.map(t => `<tr><td>${md(t.date)}</td><td><span class="tag ${t.kind === 'income' ? 'in' : 'out'}">${t.kind === 'income' ? '수입' : '지출'}</span></td><td>${esc(t.category)}</td><td>${esc(t.memo)}</td><td class="num ${t.kind === 'income' ? 'amt-in' : 'amt-out'}">${t.kind === 'income' ? '+' : '−'}${won(t.amount)}</td><td>${t.receipt ? '있음' : t.kind === 'expense' ? '<span class="tag warn">없음</span>' : '-'}</td></tr>`).join('') || '<tr><td colspan="6" class="mute">이달 거래가 없어요.</td></tr>'}</tbody><tfoot><tr><td colspan="4">합계 (수입 ${won(R.income)} · 지출 ${won(R.expense)})</td><td class="num">${R.net < 0 ? '−' : '+'}${won(Math.abs(R.net))}</td><td></td></tr></tfoot></table></div>
  <div class="sign"><div><span>작성</span></div><div><span>검토</span></div><div><span>승인</span></div></div>
  ${UI.rep.rc && withRc.length ? `<h2 class="pagebreak">영수증 첨부</h2><div class="rc-grid">${withRc.map(t => { const s = RCP.src(t.receipt); return `<figure>${s ? `<img src="${esc(s)}" alt="영수증">` : '<div class="mute small">사진 없음</div>'}<figcaption>${md(t.date)} · ${esc(t.memo || t.category)} · ${won(t.amount)}</figcaption></figure>`; }).join('')}</div>` : ''}
  <p class="help mute small noprint">이 보고서는 입력한 거래로 자동 계산돼요. 인쇄 화면에서 ‘PDF로 저장’을 고르면 파일로 보관할 수 있어요.</p>`);
}

// ----- 연말 부서 보고서(인쇄용) -----
function vAnnual() {
  const d = workDept(); const y = UI.year; const R = store.annualReport(d, y, today()); const A = R.attendance, P = R.people, M = R.money;
  const pct = (a, b) => (b ? Math.round(a / b * 100) + '%' : '-'); const none = '<span class="mute">입력 안 함</span>';
  const evRows = R.events.map(({ e, s }) => `<tr><td>${esc(range(md(e.start_date), md(e.end_date)))}</td><td><b>${esc(e.title)}</b><br><span class="mute small">${esc(e.type)}</span></td><td>${e.status === 'done' ? '완료' : e.status === 'cancelled' ? '취소' : '예정'}</td><td class="num">${e.target_count || '-'}</td><td class="num">${s.registered}</td><td class="num">${s.attended}</td><td class="num">${won(s.expense)}<br><span class="mute small">예산 ${won(e.expected_budget)}</span></td></tr>`).join('');
  const retros = R.events.filter(({ e }) => e.retro && (e.retro.good || e.retro.change));
  const moRows = R.monthly.filter(m => m.income || m.expense);
  const themes = Object.entries(R.themes).filter(([, v]) => v).sort((a, b) => a[0] - b[0]);
  page('📑', `${y}년 ${R.dept.name} 연말 보고서`, `작성 기준일 ${md(R.asOf)}${R.partial ? ' · 아직 한 해가 끝나지 않아 지금까지의 기록만 담겨요' : ''}${UI.dept === 'all' ? ' <span class="mute small">(위에서 부서를 고를 수 있어요)</span>' : ''}`, `${focusBar()}<div class="row noprint" style="margin-bottom:12px"><button data-go="#plan">일정·계획</button>${yearSel()}<span class="sp"></span><button class="pri" data-act="print">인쇄·PDF 저장</button></div>
  <div class="callout noprint" style="margin-bottom:16px"><span class="ci">${IC.alert}</span><div class="sp">입력한 출석·행사·심방·회계 기록으로 자동으로 만든 보고서예요. <b>총평</b>과 <b>내년 사역 목표</b>만 직접 적으면 돼요. 제출 양식은 교회마다 다르니 필요한 부분만 골라 쓰세요.</div></div>
  <div class="strip" role="group" aria-label="한 해 요약"><div class="key"><div class="k">정기예배 평균 출석</div><div class="v">${A.avg === null ? '-' : A.avg + '명'}</div><div class="s">출석 기록 ${A.recorded}회 / 예배 ${A.held}회</div></div><div><div class="k">현재 명단</div><div class="v">${P.active}명</div><div class="s">올해 처음 출석 ${P.newcomers}명</div></div><div><div class="k">행사</div><div class="v">${R.events.length}건</div><div class="s">완료 ${R.events.filter(x => x.e.status === 'done').length} · 취소 ${R.events.filter(x => x.e.status === 'cancelled').length}</div></div><div class="${M.budget && M.expense > M.budget ? 'warn' : ''}"><div class="k">지출</div><div class="v">${won(M.expense)}</div><div class="s">예산 ${won(M.budget)} 중 ${pct(M.expense, M.budget)}</div></div></div>

  <h2>1. 사역 목표와 총평</h2>
  <dl class="props"><dt>올해 사역 목표</dt><dd style="white-space:pre-wrap">${esc(R.goal) || none}</dd></dl>
  <label class="f noprint" style="margin-top:12px">총평 (한 해를 돌아보며 감사한 일, 아쉬운 점, 함께 기도할 일)<textarea id="review" maxlength="3000" rows="5" placeholder="예: 새친구 초청 주일 이후 출석이 늘었습니다. 교사가 부족해 두 반을 합쳐 운영했습니다.">${esc(R.review)}</textarea></label>
  <div class="row noprint"><button data-act="saveReview">총평 저장</button></div>
  <div class="printonly"><p style="white-space:pre-wrap"><b>총평</b><br>${esc(R.review) || '(작성 안 함)'}</p></div>

  <h2>2. 예배와 출석</h2>
  <dl class="props"><dt>정기예배</dt><dd>${A.held}회 (출석 기록 ${A.recorded}회)</dd><dt>특별예배</dt><dd>${A.special}회</dd><dt>평균 출석</dt><dd>${A.avg === null ? '-' : A.avg + '명'} <span class="mute small">(출석을 기록한 예배만 계산)</span></dd><dt>가장 많이 온 주일</dt><dd>${A.top ? `${md(A.top.date)} · ${A.top.present}명` : '-'}</dd><dt>가장 적게 온 주일</dt><dd>${A.low ? `${md(A.low.date)} · ${A.low.present}명` : '-'}</dd></dl>
  <div class="tablewrap" style="margin-top:12px"><table class="t"><thead><tr><th>월</th>${A.months.map(m => `<th class="num">${m.month}월</th>`).join('')}</tr></thead><tbody><tr><td>평균 출석</td>${A.months.map(m => `<td class="num">${m.avg === null ? '-' : m.avg}</td>`).join('')}</tr><tr><td class="mute small">기록 회수</td>${A.months.map(m => `<td class="num mute small">${m.count || '-'}</td>`).join('')}</tr></tbody></table></div>

  <h2>3. 인원 현황 <span class="mute small">작성 기준일 현재</span></h2>
  <dl class="props"><dt>현재 명단</dt><dd>${P.active}명 (아동 ${P.child} · 청소년 ${P.teen} · 청년 ${P.youth} · 교사 ${P.teacher} · 봉사자 ${P.volunteer})</dd><dt>올해 처음 출석</dt><dd>${P.newcomers}명 <span class="mute small">(이 부서 예배에 처음 ‘출석’으로 기록된 날이 올해인 사람)</span></dd></dl>

  <h2>4. 행사</h2>
  <div class="tablewrap"><table class="t"><thead><tr><th>일정</th><th>행사</th><th>상태</th><th class="num">목표</th><th class="num">신청</th><th class="num">참석</th><th class="num">지출</th></tr></thead><tbody>${evRows || '<tr><td colspan="7" class="mute">올해 등록한 행사가 없어요.</td></tr>'}</tbody></table></div>
  ${retros.length ? `<h3 style="margin-top:16px">행사 회고</h3>${retros.map(({ e }) => `<dl class="props" style="margin-bottom:10px"><dt>행사</dt><dd><b>${esc(e.title)}</b></dd><dt>잘된 점</dt><dd style="white-space:pre-wrap">${esc(e.retro.good) || '-'}</dd><dt>바꿀 점</dt><dd style="white-space:pre-wrap">${esc(e.retro.change) || '-'}</dd></dl>`).join('')}` : ''}

  <h2>5. 심방·돌봄</h2>
  <dl class="props"><dt>기록</dt><dd>${R.visits.count}건 · ${R.visits.people}명</dd><dt>방법별</dt><dd>${Object.entries(R.visits.byType).map(([k, n]) => `${esc(k)} ${n}건`).join(' · ') || '-'}</dd></dl>

  <h2>6. 결산</h2>
  <dl class="props"><dt>예산</dt><dd>${won(M.budget)}</dd><dt>지출</dt><dd>${won(M.expense)} (예산의 ${pct(M.expense, M.budget)}) · 행사 지출 ${won(M.event_expense)} · 행사 외 ${won(M.non_event_expense)}</dd><dt>예산 잔액</dt><dd>${won(M.budget_remaining)}</dd><dt>수입</dt><dd>${won(M.income)}</dd><dt>수입 − 지출</dt><dd>${won(M.net)}</dd></dl>
  <div class="tablewrap" style="margin-top:12px"><table class="t"><thead><tr><th>예산 항목</th><th class="num">예산</th><th class="num">지출</th><th class="num">잔액</th><th class="num">집행률</th></tr></thead><tbody>${M.byCategory.map(c => `<tr><td>${esc(c.category)}</td><td class="num">${won(c.budget)}</td><td class="num">${won(c.spent)}</td><td class="num">${won(c.remaining)}</td><td class="num">${pct(c.spent, c.budget)}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">예산 항목이 없어요.</td></tr>'}</tbody></table></div>
  ${moRows.length ? `<div class="tablewrap" style="margin-top:12px"><table class="t"><thead><tr><th>월</th><th class="num">수입</th><th class="num">지출</th><th class="num">차액</th></tr></thead><tbody>${moRows.map(m => `<tr><td>${m.month}월</td><td class="num">${won(m.income)}</td><td class="num">${won(m.expense)}</td><td class="num">${won(m.net)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  ${themes.length ? `<h2>7. 월별 교육 주제</h2><div class="tablewrap"><table class="t"><tbody>${themes.map(([m, v]) => `<tr><td style="width:60px">${m}월</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>` : ''}

  <h2 class="pagebreak">${themes.length ? 8 : 7}. ${y + 1}년 계획 초안</h2>
  <p class="help mute small">올해 기록으로 만든 <b>초안</b>이에요. 날짜·예산은 교회 일정과 재정 계획에 맞게 꼭 고쳐 쓰세요.</p>
  <label class="f noprint">${y + 1}년 사역 목표<textarea id="nextgoal" maxlength="1000" rows="3" placeholder="예: 말씀을 삶으로 살아내는 어린이">${esc(R.nextGoal)}</textarea></label>
  <div class="row noprint"><button data-act="saveNextGoal">${y + 1}년 목표 저장</button><span class="help mute small">‘일정·계획 → 연간·절기 계획’의 ${y + 1}년 사역 목표에 저장돼요.</span></div>
  <div class="printonly"><p style="white-space:pre-wrap"><b>${y + 1}년 사역 목표</b><br>${esc(R.nextGoal) || '(작성 안 함)'}</p></div>
  <h3 style="margin-top:16px">행사 일정 초안 <span class="mute small">올해 날짜에서 52주 뒤 같은 요일</span></h3>
  <div class="tablewrap"><table class="t"><thead><tr><th>예상 날짜</th><th>행사</th><th>올해 회고에서 바꿀 점</th></tr></thead><tbody>${R.draft.events.map(x => `<tr><td>${md(x.date)}</td><td>${esc(x.title)} <span class="mute small">${esc(x.type)}</span></td><td class="small" style="white-space:pre-wrap">${esc(x.change) || '-'}</td></tr>`).join('') || '<tr><td colspan="3" class="mute">올해 행사가 없어요.</td></tr>'}</tbody></table></div>
  <h3 style="margin-top:16px">예산 초안 <span class="mute small">올해 예산과 실제 지출(만 원 단위 올림) 중 큰 값</span></h3>
  <div class="tablewrap"><table class="t"><thead><tr><th>항목</th><th class="num">${y}년 예산</th><th class="num">${y}년 지출</th><th class="num">${y + 1}년 제안</th></tr></thead><tbody>${R.draft.budget.map(c => `<tr><td>${esc(c.category)}</td><td class="num">${c.budget ? won(c.budget) : '-'}</td><td class="num">${c.spent ? won(c.spent) : '-'}</td><td class="num"><b>${won(c.suggest)}</b></td></tr>`).join('') || '<tr><td colspan="4" class="mute">예산·지출 기록이 없어요.</td></tr>'}</tbody><tfoot><tr><td>합계</td><td></td><td></td><td class="num">${won(R.draft.total)}</td></tr></tfoot></table></div>
  <div class="sign"><div><span>작성</span></div><div><span>검토</span></div><div><span>승인</span></div></div>
  <p class="mute small noprint">사용 전에 확인하세요: 출석·인원 숫자는 입력한 기록만 센 것이라 실제와 다를 수 있어요. 아이 이름이나 심방 내용은 보고서에 넣지 않았어요. 제출 전에 담당 교역자와 함께 확인하세요.</p>`);
}

// ----- 안내 문구(복사용) -----
function noticeModal(kind, id) {
  const lsv = k => lsGet('ms:' + k) || ''; let edited = false;
  const m = modal(`<div class="dlg"><h3>안내 문구 만들기</h3><p class="mute small">복사해서 단체 대화방이나 문자에 붙여넣으세요. 아이 이름·연락처 같은 개인정보는 넣지 않았고, 내용은 자유롭게 고칠 수 있어요.</p><div class="row"><label class="f" style="flex:1;min-width:140px">교회 이름 (선택)<input data-church value="${esc(lsv('church'))}"></label><label class="f" style="flex:1;min-width:140px">문의 연락처 (선택)<input data-contact value="${esc(lsv('contact'))}" placeholder="교사 연락처 등"></label></div><textarea data-text style="min-height:230px;width:100%"></textarea><div class="dlg-foot"><button data-c>닫기</button><button class="pri" data-copy>복사하기</button></div></div>`);
  const ta = $('[data-text]', m);
  const build = () => {
    const o = { church: $('[data-church]', m).value.trim(), contact: $('[data-contact]', m).value.trim() };
    if (kind === 'event') { const e = store.ev(id); return eventNotice(e, { ...o, dept: (store.dept(e.dept_id) || {}).name, supplies: store.supplies(id).map(x => x.name) }); }
    if (kind === 'service') { const s = store.service(id); return serviceNotice(s, { ...o, dept: (store.dept(s.dept_id) || {}).name, label: churchLabel(s.date) }); }
    const H = store.home(did()); return weekNotice(H.week.map(i => ({ date: i.date, time: i.time, title: i.title, place: i.type === 'event' ? ((store.ev(i.id) || {}).place || '') : i.type === 'service' ? ((store.service(i.id) || {}).place || '') : ((store.schedule(i.id) || {}).place || '') })), { ...o, dept: did() ? (store.dept(did()) || {}).name : '' });
  };
  ta.value = build(); ta.addEventListener('input', () => { edited = true; });
  for (const k of ['church', 'contact']) $(`[data-${k}]`, m).addEventListener('input', e => { lsSet('ms:' + k, e.target.value.trim()); if (!edited) ta.value = build(); });
  $('[data-c]', m).onclick = () => m.close();
  $('[data-copy]', m).onclick = async () => { try { await navigator.clipboard.writeText(ta.value); } catch { ta.select(); document.execCommand('copy'); } toast('복사했어요. 대화방에 붙여넣으세요.'); };
}

// ----- 자료실(자료 포털) -----
let PORTAL = null;
const portal = () => (PORTAL = PORTAL || makeResources({ store, UI, esc, page, form, ask, toast, render, modal, did, deptOpts, emptyState, ValidationError, $, scope: A.mode === 'account' && A.user ? `account:${A.user.email.toLowerCase()}` : A.mode }));
function vResources() { portal().view(); }
// 업무 화면 아래에 지금 하는 일과 관련 있는 자료를 붙인다
function addRelated(view, id) {
  let kind = '', opt = {};
  if (view === 'service') { const s = store.service(id); if (s) { kind = 'service'; opt = { text: `${s.title} ${churchLabel(s.date)}`, deptId: s.dept_id }; } }
  else if (view === 'event') { const e = store.ev(id); if (e) { kind = 'event'; opt = { text: `${e.title} ${e.type}`, deptId: e.dept_id }; } }
  else if (view === 'money') kind = 'money';
  else if (view === 'people' && UI.peopleTab === 'visit') kind = 'care';
  if (kind) $('#main').insertAdjacentHTML('beforeend', portal().related(kind, opt));
}
// 일정·행사 색 고르기: 선택 상자를 색 단추로 보여 준다
const COLOR_FIELD = { k: 'color', label: '달력 색', type: 'select', options: [['', '부서 색(기본)'], ...EVENT_COLORS.map(c => [c[0], c[1]])] };
function colorSwatches(d) {
  const sel = d.querySelector('[name=color]'); if (!sel) return; const box = document.createElement('div'); box.className = 'swatches evpick'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '달력 색');
  const paint = () => { box.innerHTML = [['', '부서 색', ''], ...EVENT_COLORS].map(([v, l, h]) => `<button type="button" class="swatch${sel.value === v ? ' on' : ''}" data-v="${v}" aria-pressed="${sel.value === v}"><i style="background:${h || 'linear-gradient(135deg,#1d7565 50%,#405385 50%)'}" aria-hidden="true"></i>${l}</button>`).join(''); };
  box.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { sel.value = b.dataset.v; sel.dispatchEvent(new Event('change', { bubbles: true })); paint(); } };
  sel.hidden = true; sel.closest('label').after(box); paint();
}

// ----- 설정 -----
function deptCard() {
  const depts = store.depts(); const have = new Set(depts.map(d => d.name)); const addable = PRESET_DEPTS.filter(([n]) => !have.has(n));
  return `<h2 ${A.mode === 'account' ? '' : 'style="margin-top:0"'}>부서 관리</h2><div class="box pad" id="deptbox"><p class="help mute small">기본 부서(아동부·중고등부·청년부)는 그대로 두고 필요한 부서를 더할 수 있어요. 더한 부서는 종류에 맞는 <b>부서 사역 도구</b>와 주간 체크 항목이 함께 만들어져요. 기록이 있는 부서는 지울 수 없어요.</p>
    <div class="tablewrap" style="border:0"><table class="t"><thead><tr><th>부서</th><th>종류</th><th class="num">인원</th><th class="num">기록</th><th></th></tr></thead><tbody>${depts.map(d => { const u = store.deptUsage(d.id); return `<tr><td>${deptTag(d.id)} ${d.custom ? '' : '<span class="tag">기본</span>'}</td><td>${esc(DEPT_KINDS[d.kind] || '')}</td><td class="num">${u.people}명</td><td class="num">${u.total - u.people}건</td><td class="nowrap"><button class="sm" data-act="deptRename" data-id="${d.id}">이름 고치기</button>${d.custom ? ` <button class="sm ghost dng" data-act="deptDel" data-id="${d.id}">지우기</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="row" style="margin-top:10px">${addable.map(([n, k]) => `<button class="sm pri" data-act="deptAdd" data-name="${n}" data-kind="${k}">+ ${n} 추가</button>`).join('')}<button class="sm" data-act="deptAddCustom">+ 다른 이름으로 추가</button>${depts.length > 1 ? '<button class="sm" data-act="deptMerge">두 부서 합치기</button>' : ''}<span class="mute small">부서는 ${DEPT_MAX}개까지</span></div></div>`;
}
// 저장 방식 카드(설치형 앱): 이 컴퓨터(파일) ↔ 서버 계정
function storageCard() {
  if (!desktopFile()) return '';
  const file = A.reason === 'file';
  return `<h2 ${A.mode === 'account' ? '' : 'style="margin-top:0"'}>저장 방식</h2><div class="box pad" id="stbox">${file ? '<p class="mute small">확인 중…</p>' : `<p class="small" style="margin:0 0 8px">지금은 <b>서버 계정</b>에 저장하고 있어요. 이 컴퓨터에만 저장하려면 아래 버튼으로 바꿀 수 있어요(서버의 데이터는 그대로 남아요).</p><div class="row"><button class="sm" data-act="storageToFile">이 컴퓨터에만 저장으로 바꾸기</button></div>`}</div>`;
}
async function paintStorage() {
  const box = $('#stbox'); const ld = desktopFile(); if (!box || !ld || A.reason !== 'file') return; let i; try { i = await ld.info(); } catch { i = null; } if (!i || !i.ok) { box.innerHTML = '<p class="mute small">저장 상태를 읽지 못했어요.</p>'; return; }
  const kb = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
  box.innerHTML = `<p class="small" style="margin:0 0 6px"><b>이 컴퓨터(파일)에 저장 중</b> · 서버·로그인을 쓰지 않아요.</p><dl class="props small"><dt>저장 위치</dt><dd>${esc(i.path)}</dd><dt>크기·마지막 저장</dt><dd>${kb(i.bytes)} · ${i.savedAt ? esc(new Date(i.savedAt).toLocaleString('ko-KR')) : '-'}</dd><dt>자동 백업</dt><dd>하루에 한 번 이전 상태를 backup 폴더에 남겨요(30일치). 지금 ${i.backups}개</dd></dl>
    <div class="row" style="margin-top:8px"><button class="sm" data-act="storageOpen">폴더 열기</button><button class="sm" data-act="storageBackup">지금 백업</button><button class="sm" data-act="storageRestore">백업에서 되돌리기</button><span class="sp"></span><button class="sm ghost" data-act="storageToAccount">서버 계정으로 옮기기</button></div>
    <p class="mute small" style="margin:8px 0 0">이 폴더(내 문서\\목회비서)를 다른 곳에도 복사해 두세요. 컴퓨터가 고장 나면 데이터도 함께 사라져요. 영수증 사진은 앱 안에 따로 저장돼요.</p>`;
}
function offlineCard() {
  const on = offlineOn(); let at = ''; try { const c = on ? readCopy(window.localStorage, A.user.email) : null; at = c ? new Date(c.at).toLocaleString('ko-KR') : ''; } catch { /* 무시 */ }
  return `<h2>오프라인 사용</h2><div class="box pad"><label class="row" style="gap:8px;align-items:flex-start"><input type="checkbox" data-offline ${on ? 'checked' : ''}><span class="sp"><b>이 기기에서 인터넷 없이도 쓰기</b><br><span class="mute small">켜면 내 데이터의 복사본을 <b>이 기기에</b> 두어, 인터넷이 없어도 앱을 열고 고칠 수 있어요. 연결되면 자동으로 서버에 저장돼요. 개인정보가 기기에 남으니 <b>내 컴퓨터·내 폰에서만</b> 켜세요. 로그아웃하면 복사본은 지워지고, 켜 둔 기기에서는 30분 자동 로그아웃을 하지 않아요.</span></span></label>${on ? `<p class="help small" style="margin:8px 0 0">${at ? `마지막 복사: ${esc(at)}` : '복사본을 만드는 중이에요.'} · 처음 설치와 처음 로그인에는 인터넷이 필요해요.</p>` : ''}</div>`;
}
// 버전 기록: 처음에는 큰 버전(MB12, MB11)만 보이고, 소수점 이하 버전은 ‘자세히 보기’에 들어 있다
function changelogHtml() {
  const major = v => v.split('.')[0]; const list = x => `<ul class="small">${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
  return [...new Set(CHANGELOG.map(x => major(x.v)))].map(k => { const all = CHANGELOG.filter(x => major(x.v) === k); const base = all.find(x => x.v === k) || all[all.length - 1]; const minor = all.filter(x => x !== base);
    return `<section class="vgroup"><div class="row"><b>${esc(k)}</b> <span class="mute small">${esc(base.date)}</span>${major(VERSION) === k ? ' <span class="tag ok">현재</span>' : ''}</div>${list(base)}${minor.length ? `<details class="vmore"><summary>자세히 보기 (소수점 버전 ${minor.length}개)</summary>${minor.map(x => `<details><summary><b>${esc(x.v)}</b> <span class="mute small">${esc(x.date)}</span>${x.v === VERSION ? ' <span class="tag ok">현재</span>' : ''}</summary>${list(x)}</details>`).join('')}</details>` : ''}</section>`; }).join('');
}
function vConsole(tab) {
  consoleView({ A, api: accountApi, page, esc, ask, toast, modal, root: () => $('#main'), onCount: n => { A.pending = n; paintAcct(); } }, tab || 0);
}
// 관리자가 올린 공지: 홈 화면 위에 보이고, 닫으면 새 공지가 올라올 때까지 다시 보이지 않는다
function paintNotice(view) {
  if (view !== 'home' || !A.notice || lsGet('ms:notice') === String(A.notice.at)) return;
  $('#main').insertAdjacentHTML('afterbegin', `<div class="callout noprint" id="notice"><span class="ci">${IC.alert}</span><div class="sp"><b>공지</b><br><span style="white-space:pre-wrap">${esc(A.notice.text)}</span></div><button class="sm" data-act="noticeHide">닫기</button></div>`);
}
function vSettings() {
  setTimeout(paintStorage, 0);
  const S = store.get(); const acct = A.mode === 'account';
  const ds = store.daysSinceExport();
  const where = acct ? `<b>${esc(A.user.email)}</b> 계정의 서버 저장소에 저장됩니다. 같은 사이트를 써도 계정마다 데이터가 따로이고, 다른 기기에서 같은 계정으로 로그인하면 같은 데이터를 볼 수 있어요.` : `<b>이 브라우저(이 기기)</b>에만 저장되며 서버로 전송되지 않습니다. 다른 기기와 자동으로 공유되지 않으므로 아래 ‘내보내기’로 백업하세요.${A.reason === 'not-configured' ? ' (로그인 서버가 아직 연결되지 않았어요. README의 ‘로그인 켜기’를 따라 하면 사용자별 로그인이 켜져요.)' : ''}`;
  page('⚙️', '설정', '데이터 관리와 배포 정보', `
  ${acct && A.admin ? `<h2 style="margin-top:0">관리자</h2><div class="card"><div class="row"><div class="sp">인원·서버 사용량, 가입 승인, 회원 관리, 공지${A.pending ? ` · <b>가입 신청 ${A.pending}건</b>` : ''}</div><button class="pri" data-go="#console">관리자 화면 열기</button></div></div>` : ''}
  ${acct ? `<h2${A.admin ? '' : ' style="margin-top:0"'}>내 계정</h2><div class="card"><div class="row"><div class="sp"><b>${esc(A.user.name || A.user.email)}</b><br><span class="mute small">${esc(A.user.email)}</span></div><button data-act="logout">로그아웃</button><button data-act="changePw">비밀번호 변경</button><button data-act="history">이전 저장본으로 되돌리기</button><button data-act="logoutAll">모든 기기에서 로그아웃</button><button class="dng" data-act="deleteAcct">계정 삭제</button></div><p class="mute small" style="margin:10px 0 0">가입 방식: ${A.signup ? '신청 후 관리자 승인' : '<span class="tag ok">새 신청 닫힘</span>'}<br>저장 상태: ${esc(saveInfo().title || saveInfo().text)} · 계정을 삭제하면 서버의 내 데이터가 모두 지워져요(되돌릴 수 없음). 삭제 전에 ‘내보내기’로 백업하세요.</p></div>` : ''}
  ${acct ? offlineCard() : ''}
  ${acct ? `<h2>2단계 인증</h2><div class="box pad" id="totpbox"><p class="mute small">확인 중…</p></div>` : ''}
  ${acct ? `<h2>간편 로그인·로그인 정보 저장</h2><div class="box pad" id="pinbox"><p class="mute small">확인 중…</p></div>` : ''}
  ${storageCard()}
  ${deptCard()}
  <h2 ${acct ? '' : 'style="margin-top:0"'}>인수인계</h2><div class="callout"><span class="ci">${IC.alert}</span><div class="sp">부서를 다른 교사에게 넘길 때 쓰는 <b>인수인계 도우미</b>예요.<span class="help"> 순서(4주 전~한 달 뒤), 인수인계서 양식과 칸마다 적을 내용·예시가 있고, 포네 기록(인원·공과·일정·회계·비품)으로 초안을 채울 수 있어요.</span></div><button class="pri" data-go="#handover">인수인계 열기</button></div>
  <h2>설명 보기</h2><div class="box pad"><label class="row" style="gap:8px"><input type="checkbox" data-detail ${detailOn() ? 'checked' : ''}> <b>자세한 설명 보기</b></label><p class="mute small" style="margin:6px 0 0">끄면 화면이 간단해져요. 이 기기에만 적용돼요.</p></div>
  ${themeSection()}
  ${fontSection()}
  <h2>데이터</h2><div class="callout ${S.demo ? 'warn' : ''}"><span>${S.demo ? '' : '📒'}</span><div>현재 <b>${S.demo ? '가상 데이터' : '실제 데이터'}</b>를 사용 중입니다. 데이터는 ${where}${ds === null ? '' : ` (마지막 내보내기: ${ds === 0 ? '오늘' : ds + '일 전'})`}</div></div>
  <div class="row" style="margin:12px 0"><button data-act="resetDemo">가상 데이터로 초기화</button>${GUEST ? '' : '<button class="pri" data-act="startEmpty">실제 데이터로 시작 (비움)</button>'}</div>
  <h2>백업·복원 (JSON 파일)</h2><div class="row"><button data-act="export">내보내기(.json 다운로드)</button><button data-act="import">파일에서 가져오기</button><input type="file" id="file" accept="application/json,.json" hidden></div>
  <p class="mute small">내보낸 파일에는 이름 등 개인정보가 들어 있을 수 있으니 안전한 곳에만 보관하세요. 가져오면 현재 데이터가 파일 내용으로 바뀝니다(바꾸기 전에 확인합니다).</p>
  <h2>화면 미리보기</h2><div class="row"><button data-act="loginPreview">로그인 화면 미리보기</button><span class="mute small">서버 없이 모양만 보여 줘요(실제 로그인 아님).</span></div>
  ${acct ? `<h2>이미지 만들기 (AI)</h2><div class="box pad" id="imgbox"><p class="mute small" id="imgstatus">확인 중…</p><div id="imgform" hidden>
    <label class="f">만들 그림 자리<select id="imgslot">${IMG_SLOTS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
    <label class="f" id="imgsizewrap" hidden>크기<select id="imgsize"><option value="1024x1024">정사각</option><option value="1536x1024">가로</option><option value="1024x1536">세로</option></select></label>
    <label class="f">그림 설명 (5~500자)<textarea id="imgprompt" maxlength="500" placeholder="예: 구유 옆에서 양들과 함께 있는 따뜻한 성탄 장면, 부드러운 노란 불빛"></textarea><span class="hint">이름·연락처·실제 아이의 사진 같은 개인정보는 적지 마세요. 설명은 만들기 위해 OpenAI로 전송돼요. 글자는 그림 안에 넣지 않도록 요청돼요.</span></label>
    <label class="f">품질<select id="imgq"><option value="medium">보통</option><option value="low">빠르게(낮은 품질)</option></select></label>
    <div class="row"><button class="pri" id="imggo">그림 만들기</button><span class="mute small" id="imgleft"></span></div></div><div id="imgresult" style="margin-top:12px"></div></div>` : ''}
  <h2>앱으로 설치 (컴퓨터·휴대폰)</h2><div class="callout"><span class="ci">${IC.alert}</span><div class="sp">${isStandalone() ? '지금 <b>설치된 앱</b>으로 실행 중이에요.' : '이 사이트를 <b>앱처럼 설치</b>하면 바탕화면·작업 표시줄에서 바로 열 수 있어요.'} 설치한 앱은 열 때마다 <b>최신 버전</b>(지금 ${esc(VERSION)})을 불러와서 <b>자동으로 업그레이드</b>돼요. ${acct ? '로그인한 계정의 데이터는 서버에 있어서 앱에서도 <b>그대로 이어져요</b>.' : '지금은 데이터가 이 브라우저에만 저장돼요. 설치 전에 아래 ‘내보내기’로 백업하세요.'}</div></div>
  <div class="row" style="margin:12px 0">${!isStandalone() && canPromptInstall() ? '<button class="pri" data-act="installApp">앱으로 설치</button>' : ''}<button data-act="installGuide" data-os="ios">아이폰·아이패드 설치법</button><button data-act="installGuide" data-os="galaxy">갤럭시 설치법</button><button data-act="checkUpdate">새 버전 확인</button></div>
  ${(() => { const dv = desktopVersion(); if (dv) { const old = cmpSemver(dv, DESKTOP.version) < 0; return `<div class="callout ${old ? 'warn' : ''}"><span class="ci">${IC.alert}</span><div class="sp">지금 <b>데스크톱 프로그램 ${esc(dv)}</b>로 실행 중이에요(화면과 기능은 사이트 ${esc(VERSION)}).${old ? ` 새 설치 파일 <b>${esc(DESKTOP.version)}</b>이 있어요. <a href="${esc(/Macintosh/.test(navigator.userAgent) ? DESKTOP.macDownload : DESKTOP.download)}" target="_blank" rel="noopener noreferrer">다운로드</a>` : ' 프로그램 파일도 최신이에요.'}</div></div>`; }
    return `<h3 style="margin:16px 0 6px">컴퓨터 프로그램 내려받기</h3><p class="help small" style="margin:0 0 8px">프로그램은 사이트를 앱 창으로 여는 것이라, <b>사이트 버전(${esc(VERSION)})이 올라가면 열 때마다 자동으로 새 버전</b>이 돼요. 데이터는 로그인한 계정에 그대로 이어져요.</p><div class="dlgrid"><section class="dlbox" data-os="win"><h4>Windows</h4><p class="small mute">Windows 10·11 (64비트)</p><a class="btnlike pri" href="${esc(DESKTOP.download)}" target="_blank" rel="noopener noreferrer">Windows 설치 파일 받기 (${esc(DESKTOP.file)})</a><div class="callout warn"><span class="ci">${IC.alert}</span><div class="sp"><b>코드 서명이 없는 파일이에요.</b> Windows가 ‘알 수 없는 게시자’ 경고를 띄우면 ‘추가 정보 → 실행’을 누르세요. <b>스마트 앱 컨트롤이 켜진 PC에서는 실행이 막힐 수 있어요.</b> 그럴 때는 위의 ‘앱으로 설치’(브라우저 설치)를 쓰세요. 출처가 의심되면 받은 파일의 SHA-256 해시를 릴리스 페이지의 값과 비교하세요.</div></div></section><section class="dlbox" data-os="mac"><h4>Mac</h4><p class="small mute">Intel · Apple 실리콘 겸용</p><a class="btnlike pri" href="${esc(DESKTOP.macDownload)}" target="_blank" rel="noopener noreferrer">Mac 설치 파일 받기 (${esc(DESKTOP.macFile)})</a><div class="callout warn"><div class="sp"><b>Apple의 확인(공증)을 받지 않은 파일이에요.</b> 파일을 열어 ‘포네’를 응용 프로그램 폴더로 옮긴 뒤 실행하세요. 처음에 차단되면 <b>시스템 설정 → 개인정보 보호 및 보안 → ‘그래도 열기’</b>를 누르세요. 이 페이지의 주소에서 받은 파일일 때만 여세요.</div></div></section></div><p class="small"><a href="${esc(DESKTOP.page)}" target="_blank" rel="noopener noreferrer">릴리스 페이지·해시값</a> · 설치 프로그램 ${esc(DESKTOP.version)}</p>`; })()}
  <details class="small"><summary>설치 방법과 알아 둘 점</summary><ul><li><b>컴퓨터(Chrome·Edge)</b>: 주소창 오른쪽의 설치 아이콘, 또는 브라우저 메뉴에서 ‘앱으로 설치’(이름은 버전에 따라 조금 달라요)를 고르세요. 위의 ‘앱으로 설치’ 버튼이 보이면 그 버튼으로도 설치돼요.</li><li><b>Mac Safari</b>: 파일 메뉴 → ‘Dock에 추가’. <b>휴대폰</b>: 브라우저 메뉴의 ‘홈 화면에 추가’.</li><li>설치 버튼이 안 보이면 이미 설치했거나 이 브라우저가 지원하지 않는 경우예요. 그래도 사이트 주소로 그대로 쓸 수 있어요.</li><li>설치한 앱도 <b>인터넷 연결이 필요</b>해요(오프라인에서는 열리지 않아요).</li><li>설치한 앱에서 로그인 상태나 로컬 데이터가 브라우저와 따로 보이면, 설정의 ‘내보내기’·‘가져오기’로 옮기세요.</li><li>지우려면 앱 창의 메뉴(또는 운영체제의 앱 목록)에서 제거하세요. 로그인한 데이터는 지워지지 않아요.</li></ul></details>
  <h2>버전 기록 <span class="mute small">현재 ${esc(VERSION.split('.')[0])}</span></h2><div class="changelog">${changelogHtml()}</div>
  <h2>글꼴·오픈소스 고지</h2><p class="small">이 사이트의 기본 글꼴은 <b>Pretendard</b> v1.3.9(Copyright © 2021 Kil Hyung-jin, SIL Open Font License 1.1)이며 수정 없이 그대로 사용합니다. 라이선스 전문: <a href="fonts/pretendard/LICENSE.txt" target="_blank" rel="noopener">LICENSE.txt</a><br>한글(HWPX) 파일 만들기에는 <b>python-hwpx</b>의 빈 문서 틀(airmang, Apache License 2.0, 표 모양만 추가)을 씁니다. 라이선스 전문: <a href="vendor/hwpx/LICENSE.txt" target="_blank" rel="noopener">LICENSE.txt</a> · <a href="vendor/hwpx/NOTICE.txt" target="_blank" rel="noopener">NOTICE</a><br>PDF 글자 읽기에는 <b>pdf.js</b> 6.5.438(Mozilla, Apache License 2.0)을 수정 없이 사용합니다. 라이선스 전문: <a href="vendor/pdfjs/LICENSE.txt" target="_blank" rel="noopener">LICENSE.txt</a><br>달력·타임라인·차트·디자인 변수에는 <b>vanilla-calendar-pro</b> 3.4.0, <b>frappe-gantt</b> 1.2.2, <b>uPlot</b> 1.6.32, <b>Open Props</b> 1.7.23(모두 MIT License)을 수정 없이 사용합니다. 라이선스 전문: <a href="vendor/vanilla-calendar-pro/LICENSE.txt" target="_blank" rel="noopener">달력</a> · <a href="vendor/frappe-gantt/LICENSE.txt" target="_blank" rel="noopener">타임라인</a> · <a href="vendor/uplot/LICENSE.txt" target="_blank" rel="noopener">차트</a> · <a href="vendor/open-props/LICENSE.txt" target="_blank" rel="noopener">변수</a></p>
  <h2>개인정보 안내</h2><ul class="small"><li>명단의 상세 정보에 연락처·주소·보호자·알레르기 같은 개인정보를 적을 수 있어요(모두 선택). 주민등록번호·계좌번호는 입력받지 않습니다.</li><li>개인정보는 당사자(만 14세 미만은 법정대리인)의 동의를 받고 필요한 만큼만 적으세요(개인정보 보호법 제22조의2). 건강 정보처럼 민감한 정보는 따로 동의가 필요할 수 있으니 교회의 개인정보 방침을 확인하세요.</li><li>30분 동안 쓰지 않으면 자동으로 로그아웃돼요. 공용 컴퓨터에서는 간편 로그인·비밀번호 저장을 쓰지 마세요.</li>${acct ? '<li>입력한 이름·출석·지출 기록은 이 사이트 관리자의 Cloudflare 계정(D1 데이터베이스)에 저장됩니다. 관리자는 기술적으로 저장된 데이터를 볼 수 있으니, 아이들 이름을 입력하는 것에 대해 교회의 개인정보 방침과 보호자 안내를 확인하세요.</li><li>비밀번호는 원문이 아닌 해시로 저장됩니다.</li><li>사고에 대비해 서버가 이전 저장본을 최근 30개까지 보관해요(편집 중 30분마다, 데이터를 비우거나 크게 줄일 때). 지운 사람의 정보도 이 저장본에는 남아 있을 수 있고, 계정을 삭제하면 함께 지워져요. 이 기기에는 서버에 올리지 못한 변경이 올릴 때까지만 임시로 남아요.</li><li>커뮤니티에 올린 글·댓글·대화방 글은 이 포네에 로그인한 모든 계정에 보이고 서버 관리자도 볼 수 있어요(아이들의 개인정보는 올리지 마세요). 대화방 글은 방마다 최근 500개만 남아요. 쪽지는 보낸 사람과 받은 사람만 볼 수 있지만 서버에는 암호화되지 않은 채 저장돼 서버 관리자가 기술적으로 열람할 수 있어요(신고한 쪽지는 그 쪽지만 관리자에게 보여요). 계정을 삭제하면 내 글·댓글·좋아요·쪽지·소개가 함께 지워져요.</li><li>‘이미지 만들기(AI)’를 쓰면 입력한 그림 설명이 OpenAI로 전송됩니다(이메일·이름은 보내지 않고, 만든 그림은 서버에 저장하지 않아요). 개인정보는 설명에 적지 마세요.</li>' : '<li>사이트 주소를 아는 사람은 누구나 앱을 열 수 있지만, 입력한 데이터는 각자의 브라우저에만 있어 서로 보이지 않습니다.</li><li>공용 PC에서는 사용 후 브라우저 데이터를 삭제해 정리하세요.</li>'}</ul>
  <h2>정보</h2><dl class="props"><dt>버전</dt><dd><b>${esc(VERSION)}</b></dd><dt>저장 방식</dt><dd>${acct ? '계정별 서버 저장(Cloudflare D1)' : `localStorage (${window.__memOnly ? '사용 불가 → 임시 메모리' : '사용 중'})`}</dd><dt>통화·시간대</dt><dd>원화(정수) · Asia/Seoul</dd></dl>`);
  if (acct) { initImageBox(); initPinBox(); initTotpBox(); }
}

// ----- 간편 로그인(6자리)·로그인 정보 저장 -----
// 2단계 인증(인증 앱의 6자리 코드): 켜면 로그인할 때 비밀번호 다음에 코드를 한 번 더 묻는다
async function initTotpBox() {
  const box = $('#totpbox'); if (!box) return; let st;
  try { st = await accountApi.totpStatus(); } catch (e) { box.innerHTML = `<p class="mute small">상태를 불러오지 못했어요: ${esc(e.message)}</p>`; return; }
  box.innerHTML = `<p class="small" style="margin-top:0">비밀번호가 새어 나가도 계정에 들어오지 못하게, 로그인할 때 <b>인증 앱(Google Authenticator·Microsoft Authenticator 등)의 6자리 코드</b>를 한 번 더 확인해요.${A.admin ? ' <b>관리자 계정은 켜 두기를 권해요</b>(모든 회원 관리 권한이 있어요).' : ''}</p>
    <div class="row"><span class="tag ${st.enabled ? 'ok' : 'warn'}">${st.enabled ? `켜짐 · 복구 코드 ${st.recovery}개 남음` : '꺼짐'}</span><button class="${st.enabled ? 'ghost' : 'pri'}" data-act="${st.enabled ? 'totpOff' : 'totpOn'}">${st.enabled ? '끄기' : '2단계 인증 켜기'}</button></div>
    <p class="mute small" style="margin-bottom:0">간편 로그인(6자리 번호)은 이미 로그인했던 기기에서만 쓰이므로 2단계 인증을 다시 묻지 않아요. 휴대폰을 잃어버리면 복구 코드로 로그인하세요(코드마다 한 번만).</p>`;
}
async function initPinBox() {
  const box = $('#pinbox'); if (!box) return; const cred = desktopCred(); let st;
  try { st = await accountApi.pinStatus(); } catch (e) { box.innerHTML = `<p class="mute small">간편 로그인 상태를 불러오지 못했어요: ${esc(e.message)}</p>`; return; }
  const ago = ms => { const d = Math.floor((Date.now() - ms) / 864e5); return d <= 0 ? '오늘' : d + '일 전'; };
  box.innerHTML = `<p class="small" style="margin-top:0"><b>간편 로그인</b>: 비밀번호 대신 <b>숫자 6자리</b>로 로그인해요. 번호는 <b>설정한 이 기기에서만</b> 쓸 수 있고(다른 기기에서는 비밀번호 필요), 5번 틀리면 자동으로 해제돼요. 180일 동안 쓰지 않으면 만료돼요.</p>
    <div class="row"><span class="tag ${st.here ? 'ok' : ''}">${st.here ? '이 기기: 켜짐' : '이 기기: 꺼짐'}</span><button class="${st.here ? '' : 'pri'}" data-act="pinSetup">${st.here ? '번호 바꾸기' : '이 기기에 간편 로그인 만들기'}</button>${st.here ? '<button class="ghost" data-act="pinRemove">이 기기 해제</button>' : ''}${st.devices.length ? '<button class="ghost dng" data-act="pinRemoveAll">모든 기기 해제</button>' : ''}</div>
    ${st.devices.length ? `<table class="t" style="margin-top:10px"><thead><tr><th>기기</th><th>만든 날</th><th>마지막 사용</th></tr></thead><tbody>${st.devices.map(d => `<tr><td>${esc(d.label)}${d.here ? ' <span class="tag ok">이 기기</span>' : ''}</td><td>${new Date(d.created_at).toLocaleDateString('ko-KR')}</td><td>${ago(d.last_used)}</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="small" style="margin-bottom:0"><b>비밀번호 저장</b>: ${cred ? '데스크톱 프로그램에서는 로그인 화면의 ‘이 컴퓨터에 이메일·비밀번호 저장’을 고르면 Windows 계정 암호화로 저장돼요. <button class="sm ghost" data-act="credClear">저장한 로그인 정보 지우기</button>' : '사이트에서는 로그인할 때 브라우저가 묻는 ‘비밀번호 저장’을 누르세요(Chrome·Edge·Safari의 비밀번호 관리자). 로그인 화면의 ‘이메일 기억하기’로 이메일만 기억할 수도 있어요. <button class="sm ghost" data-act="credClear">기억한 이메일 지우기</button>'} 여러 사람이 함께 쓰는 컴퓨터에서는 저장하지 마세요.</p>`;
}

// ----- 사람 상세 정보 -----
function personCard(id) {
  const p = store.person(id); if (!p) return; const i = p.info || {}; const groups = [...new Set(INFO_FIELDS.map(f => f.group))];
  const val = f => { const v = i[f.k]; if (!v) return ''; if (f.type === 'tel') return `<a href="${esc(telHref(v))}">${esc(v)}</a> <a class="sm ghost btnlike" href="${esc(smsHref(v))}">문자</a>`; if (f.type === 'email') return `<a href="mailto:${esc(v)}">${esc(v)}</a>`; return `<span style="white-space:pre-wrap">${esc(v)}</span>`; };
  const filled = INFO_FIELDS.some(f => i[f.k]);
  const d = modal(`<div class="dlg"><h3>${esc(p.name)} <span class="mute small">${esc(KIND[p.kind] || '')} · ${esc((store.dept(p.dept_id) || {}).name || '')}${p.class_name ? ' · ' + esc(p.class_name) : ''}</span></h3>
    ${filled ? groups.map(g => { const fs = INFO_FIELDS.filter(f => f.group === g && i[f.k]); return fs.length ? `<h4 style="margin:12px 0 4px">${esc(g)}</h4><dl class="props">${fs.map(f => `<dt>${esc(f.label)}</dt><dd>${val(f)}</dd>`).join('')}</dl>` : ''; }).join('') : '<p class="mute">아직 적은 상세 정보가 없어요.</p>'}
    ${['child', 'teen'].includes(p.kind) && filled && !i.consent ? '<div class="callout warn small"><span></span><div>개인정보 수집 동의가 기록되지 않았어요. 만 14세 미만은 보호자(법정대리인) 동의가 필요해요.</div></div>' : ''}
    <div class="dlg-foot"><button data-x>닫기</button><button class="pri" data-edit>정보 고치기</button></div></div>`);
  $('[data-x]', d).onclick = () => d.close(); $('[data-edit]', d).onclick = () => { d.close(); personInfoForm(id); };
}
function personInfoForm(id) {
  const p = store.person(id); if (!p) return; const i = p.info || {}; const groups = [...new Set(INFO_FIELDS.map(f => f.group))]; const minor = ['child', 'teen'].includes(p.kind);
  const input = f => f.type === 'check' ? `<input name="${f.k}" type="checkbox"${i[f.k] ? ' checked' : ''}>` : f.type === 'area' ? `<textarea name="${f.k}" rows="2" maxlength="${f.max}">${esc(i[f.k] || '')}</textarea>` : `<input name="${f.k}" type="${f.type === 'tel' ? 'tel' : f.type === 'email' ? 'email' : f.type === 'date' && isoOrEmpty(i[f.k]) ? 'date' : 'text'}"${f.type === 'tel' ? ' inputmode="tel" placeholder="010-0000-0000"' : ''} maxlength="${f.max}" value="${esc(i[f.k] || '')}" autocomplete="off">`;
  const d = modal(`<form method="dialog" class="dlg"><h3>${esc(p.name)} 상세 정보</h3>
    <p class="mute small">모두 선택 입력이에요. 계정 서버에만 저장되고 화면을 같이 볼 때는 명단의 ‘연락처 가리기’를 켜세요.${minor ? ' <b>만 14세 미만은 보호자(법정대리인) 동의를 받은 뒤 적고</b>, 동의 날짜를 아래 ‘개인정보 수집 동의’에 남겨 두세요.' : ''} 건강 정보는 꼭 필요한 것(알레르기 등)만 적으세요.</p>
    ${groups.filter(g => minor || g !== '보호자').map(g => `<fieldset class="infogrp"><legend>${esc(g)}</legend>${INFO_FIELDS.filter(f => f.group === g).map(f => `<label class="f${f.type === 'check' ? ' checkf' : ''}">${esc(f.label)}${input(f)}${f.hint ? `<span class="${hintClass(f.hint)}">${esc(f.hint)}</span>` : ''}</label>`).join('')}</fieldset>`).join('')}
    <div class="err"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri">저장</button></div></form>`);
  $('[data-x]', d).onclick = () => d.close();
  $('form', d).onsubmit = e => { e.preventDefault(); const f = e.target; const v = { ...i }; INFO_FIELDS.forEach(x => { const el = f.elements[x.k]; if (el) v[x.k] = x.type === 'check' ? (el.checked ? '등록' : '') : el.value; });
    try { store.setPersonInfo(id, v); if (v.birth && /^\d{4}/.test(v.birth) && !p.birth_year) store.updatePerson(id, { ...p, birth_year: Number(v.birth.slice(0, 4)) }); d.close(); toast('상세 정보를 저장했어요.'); render(); } catch (err) { $('.err', d).textContent = err.message; } };
}

// ----- 예배 순서 짜기 -----
function orderBlock(s) {
  const it = s.order_items; if (!it || !it.length) return '';
  const at = orderTimes(it, s.time); const tot = orderTotal(it);
  return `<section class="box" style="margin-top:14px"><div class="cardh"><h3>예배 순서</h3><span class="sub">총 ${tot}분${s.time ? ` · ${esc(s.time)} 시작` : ''}</span><span class="sp"></span><button class="sm noprint" data-act="orderEdit" data-id="${s.id}">고치기</button></div><div class="tablewrap" style="border:0"><table class="t"><thead><tr><th style="width:36px">#</th><th>순서</th><th>담당</th><th class="num">시간</th><th>시각</th><th>준비물</th><th>메모</th></tr></thead><tbody>${(() => { let n = 0; return it.map((x, i) => x.part ? `<tr class="partrow"><td colspan="7"><b>■ ${esc(x.title)}</b></td></tr>` : `<tr><td>${++n}</td><td><b>${esc(x.title)}</b></td><td>${esc(x.who)}</td><td class="num">${x.min ? x.min + '분' : ''}</td><td>${at[i] || ''}</td><td>${esc(x.prep)}</td><td class="small" style="white-space:pre-wrap">${esc(x.memo)}</td></tr>`).join(''); })()}</tbody></table></div></section>`;
}
// ----- 예배 순서지(MB12.16): 블록을 끌어서 정리하는 화면 -----
const W = { sheet: null, timer: null, open: new Set(), sel: -1 };
function saveWorship() {
  if (!W.sheet) return; const el = $('#wsave');
  if (!String(W.sheet.title).trim()) { if (el) el.textContent = '제목을 적으면 저장돼요'; return; }
  try { store.saveOrder(W.sheet); if (el) el.textContent = '✓ 저장됨'; } catch (e) { if (el) el.textContent = ''; toast(e.message, true); }
}
function flushWorship() { if (W.timer) { clearTimeout(W.timer); W.timer = null; saveWorship(); } }
function queueSave() { const el = $('#wsave'); if (el) el.textContent = '저장 중…'; clearTimeout(W.timer); W.timer = setTimeout(() => { W.timer = null; saveWorship(); }, 500); }
window.addEventListener('pagehide', flushWorship, true);

function vWorship(id) {
  if (!id) return vWorshipList();
  const o = store.order(id); if (!o) { page('🧩', '순서지를 찾을 수 없어요', '', '<div class="row"><button data-go="#worship">목록</button></div>'); return; }
  W.sheet = JSON.parse(JSON.stringify(o)); W.open = new Set(); W.sel = -1; drawWorship();
}
function vWorshipList() {
  const f = UI.wtype || ''; const all = store.orders(did()); const list = f ? all.filter(o => o.type === f) : all;
  const chips = [['', '전체'], ...Object.entries(WS.SHEET_TYPES)].map(([k, l]) => `<button class="chip${f === k ? ' on' : ''}" data-act="wfilter" data-t="${k}">${l} ${k ? all.filter(o => o.type === k).length : all.length}</button>`).join('');
  const card = o => { const sv = o.service_id ? store.service(o.service_id) : null; const parts = o.blocks.filter(b => b.kind === 'part').length;
    return `<section class="box wcard"><div class="cardh"><h3><a href="#worship/${o.id}">${esc(o.title)}</a></h3><span class="tag">${WS.SHEET_TYPES[o.type]}${o.season ? ' · ' + esc(o.season) : ''}</span> ${deptTag(o.dept_id)}</div>
      <p class="small mute">순서 ${WS.countItems(o.blocks)}개${parts ? ` · 파트 ${parts}개` : ''} · 총 ${WS.totalMin(o.blocks)}분${o.time ? ` · ${esc(o.time)} 시작` : ''} · 수정 ${esc(o.updated || '')}${sv ? ` · 🔗 ${md(sv.date)} ${esc(sv.title)}` : ''}</p>
      <div class="row"><button class="sm pri" data-act="orderOpen" data-id="${o.id}">열기</button><button class="sm" data-act="orderDupList" data-id="${o.id}">복제</button><span class="sp"></span><button class="sm dng" data-act="orderDelList" data-id="${o.id}">삭제</button></div></section>`; };
  page('🧩', '예배 순서지', `${UI.dept === 'all' ? '모든 부서' : deptTag(did())} 블록으로 순서를 짜고, 일반·절기·특별 예배로 나눠 보관해요. 예배 화면의 ‘순서 짜기’를 눌러도 여기서 열려요.`,
    `<div class="row noprint" style="margin-bottom:12px"><button class="pri" data-act="orderNew">+ 새 순서지</button><button data-go="#services">예배</button><span class="sp"></span>${chips}</div>
    ${list.length ? `<div class="wcards">${list.map(card).join('')}</div>` : `<section class="box"><p>${all.length ? '이 구분에는 순서지가 없어요.' : '아직 만든 순서지가 없어요.'} ‘+ 새 순서지’에서 어린이·중고등부·청년 예배, 대림절·성탄절 같은 절기 예배 틀을 골라 시작할 수 있어요.</p></section>`}`);
}
function drawWorship() {
  const sh = W.sheet; const sv = sh.service_id ? store.service(sh.service_id) : null;
  const lib = WS.LIBRARY.map((g, gi) => `<details class="wlib"${gi < 3 ? ' open' : ''}><summary>${esc(g.name)}</summary><div class="wchips">${g.items.map(([t, m]) => `<button type="button" class="chip" data-lib="${esc(t)}" data-m="${m}">+ ${esc(t)}</button>`).join('')}</div></details>`).join('');
  page('🧩', '예배 순서지', `${deptTag(sh.dept_id)} 손잡이(⠿)를 잡고 끌어서 순서를 바꿔요. 고치는 즉시 저장돼요.`,
    `<div class="wgrid"><div class="wmainc">
      <section class="box wmeta"><div class="wmetag">
        <label class="f wfull">제목<input id="w-title" maxlength="60" value="${esc(sh.title)}"></label>
        <label class="f">구분<select id="w-type">${Object.entries(WS.SHEET_TYPES).map(([k, l]) => `<option value="${k}"${sh.type === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f" id="w-season-f"${sh.type === 'season' ? '' : ' hidden'}>절기<select id="w-season"><option value="">고르세요</option>${WS.SEASONS.map(s => `<option${sh.season === s ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="f">부서<select id="w-dept">${deptOpts().map(([i, n]) => `<option value="${i}"${i === sh.dept_id ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label class="f">시작 시각<input id="w-time" type="time" value="${esc(sh.time)}"></label>
        <label class="f wfull">전체 메모<textarea id="w-note" rows="2" maxlength="600" placeholder="예: 대림 첫째 주 · 보라색 초 · 설교자 확인">${esc(sh.note)}</textarea></label>
      </div><div class="row small" style="margin-top:6px">${sv ? `<span class="tag">${md(sv.date)} ${esc(sv.title)}에 연결됨 — 고치면 그 예배의 순서도 바뀌어요</span><button class="sm noprint" data-act="orderUnlink">연결 풀기</button>` : '<span class="mute">아직 어느 예배에도 붙이지 않았어요. 위의 ‘예배에 적용’으로 붙일 수 있어요.</span>'}</div></section>
      <div class="wbar"><b id="wsum"></b><span class="sp"></span><span class="mute small" id="wsave"></span></div>
      <div id="wlist" class="wlist" role="list"></div>
      <div class="row noprint" style="margin-top:10px"><button class="pri" data-w="addItem">+ 순서 추가</button><button data-w="addPart">+ 파트 구분</button></div>
    </div>
    <aside class="wpal noprint"><h3>블록 보관함</h3><p class="help mute small">누르면 선택한 블록 아래(없으면 맨 끝)에 들어가요. 찬양 제목·본문은 직접 적어 주세요.</p>${lib}<details class="wlib" open><summary>파트 구분</summary><div class="wchips">${WS.PART_NAMES.map(t => `<button type="button" class="chip" data-part="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div></details></aside></div>`,
    `<button data-go="#worship">목록</button><button data-act="orderApply">예배에 적용</button><button data-act="orderCopy">글로 복사</button><button data-act="print">인쇄</button><button data-act="orderDup">복제</button><button class="dng" data-act="orderDel">삭제</button>`);
  const list = $('#wlist'); paintBlocks();
  WS.enableDrag(list, (from, to) => { sh.blocks = WS.moveBlock(sh.blocks, from, to); W.sel = to; paintBlocks(); queueSave(); });
  const meta = { 'w-title': 'title', 'w-type': 'type', 'w-season': 'season', 'w-time': 'time', 'w-note': 'note' };
  const onMeta = e => { const k = meta[e.target.id]; if (k) { sh[k] = e.target.value; if (k === 'type') { if (sh.type !== 'season') sh.season = ''; $('#w-season-f').hidden = sh.type !== 'season'; } if (k === 'time') paintTimes(); queueSave(); } else if (e.target.id === 'w-dept') { sh.dept_id = Number(e.target.value); queueSave(); } };
  $('.wmeta').addEventListener('input', onMeta); $('.wmeta').addEventListener('change', onMeta);
  list.addEventListener('input', e => { const el = e.target.closest('[data-f]'); const b = el && sh.blocks[Number(el.closest('.wblk').dataset.i)]; if (!b) return; b[el.dataset.f] = el.dataset.f === 'min' ? Math.max(0, Math.min(240, Math.round(Number(el.value) || 0))) : el.value; if (el.dataset.f === 'min') paintTimes(); queueSave(); });
  list.addEventListener('focusin', e => { const bl = e.target.closest('.wblk'); if (!bl) return; W.sel = Number(bl.dataset.i); $$('.wblk.sel', list).forEach(x => x.classList.remove('sel')); bl.classList.add('sel'); });
  list.addEventListener('keydown', e => {
    const bl = e.target.closest('.wblk'); if (!bl) return; const i = Number(bl.dataset.i);
    if (e.target.classList.contains('whandle') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); wMove(i, i + (e.key === 'ArrowUp' ? -1 : 1), true); }
    else if (e.key === 'Enter' && e.target.matches('[data-f=title]') && !e.isComposing) { e.preventDefault(); wInsert(WS.newBlock(sh.blocks[i].kind, ''), i + 1, true); }
  });
  list.addEventListener('click', async e => {
    const b = e.target.closest('button[data-w]'); if (!b) return; const bl = b.closest('.wblk'); const i = Number(bl.dataset.i); const x = sh.blocks[i];
    if (b.dataset.w === 'memo') { const id = x.id; if (W.open.has(id) || x.memo) { if (x.memo) { toast('적어 둔 메모가 있어 계속 열어 둬요. 메모를 지우면 접혀요.'); return; } W.open.delete(id); } else W.open.add(id); paintBlocks(); const ta = $(`.wblk[data-i="${i}"] textarea`, list); if (ta) ta.focus(); }
    else if (b.dataset.w === 'up') wMove(i, i - 1); else if (b.dataset.w === 'down') wMove(i, i + 1);
    else if (b.dataset.w === 'dup') wInsert({ ...x, id: WS.newBlock('item').id }, i + 1);
    else if (b.dataset.w === 'del') { if ((x.who || x.prep || x.memo) && !(await ask(`‘${x.title || '이 블록'}’을 지울까요? 적어 둔 담당·준비물·메모도 함께 지워져요.`, '지우기'))) return; sh.blocks.splice(i, 1); W.sel = Math.min(W.sel, sh.blocks.length - 1); paintBlocks(); queueSave(); }
  });
  $('.wgrid').addEventListener('click', e => {
    const l = e.target.closest('[data-lib]'), p = e.target.closest('[data-part]'), w = e.target.closest('.wmainc > .row [data-w]');
    if (l) wInsert(WS.newBlock('item', l.dataset.lib, Number(l.dataset.m) || 0), null, false);
    else if (p) wInsert(WS.newBlock('part', p.dataset.part), null, false);
    else if (w && w.dataset.w === 'addItem') wInsert(WS.newBlock('item', '', 0), sh.blocks.length, true);
    else if (w && w.dataset.w === 'addPart') wInsert(WS.newBlock('part', WS.PART_NAMES[sh.blocks.filter(b => b.kind === 'part').length] || ''), sh.blocks.length, true);
  });
}
function wInsert(blk, at, focus) {
  const sh = W.sheet; if (sh.blocks.length >= WS.BLOCK_MAX) { toast(`블록은 ${WS.BLOCK_MAX}개까지 넣을 수 있어요.`, true); return; }
  const i = at ?? (W.sel >= 0 && W.sel < sh.blocks.length ? W.sel + 1 : sh.blocks.length); sh.blocks.splice(i, 0, blk); W.sel = i; paintBlocks(); queueSave();
  const el = $(`.wblk[data-i="${i}"]`); if (el) { if (focus) { const t = $('[data-f=title]', el); if (t) t.focus(); } el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}
function wMove(i, to, keepFocus) {
  const sh = W.sheet; if (to < 0 || to >= sh.blocks.length) return; sh.blocks = WS.moveBlock(sh.blocks, i, to); W.sel = to; paintBlocks(); queueSave();
  const el = $(`.wblk[data-i="${to}"]`); if (el) { if (keepFocus) $('.whandle', el).focus(); else el.scrollIntoView({ block: 'nearest' }); }
}
function paintTimes() {
  const sh = W.sheet; const at = WS.blockTimes(sh.blocks, sh.time); const tot = WS.totalMin(sh.blocks); const run = [];
  sh.blocks.forEach((b, i) => { if (b.kind === 'part') run.push({ i, min: 0 }); else if (run.length) run[run.length - 1].min += b.min || 0; });
  $$('#wlist .wat').forEach(el => { el.textContent = at[Number(el.dataset.i)] || ''; });
  run.forEach(r => { const el = $(`#wlist [data-pt="${r.i}"]`); if (el) el.textContent = `${r.min}분`; });
  $('#wsum').textContent = `순서 ${WS.countItems(sh.blocks)}개 · 총 ${tot}분${sh.time && sh.blocks.length ? ` · ${WS.blockTimes([...sh.blocks, { kind: 'item', min: 0 }], sh.time).pop()} 끝` : ''}`;
}
function paintBlocks() {
  const sh = W.sheet; const at = WS.blockTimes(sh.blocks, sh.time); const no = WS.itemNumbers(sh.blocks); const list = $('#wlist');
  list.innerHTML = sh.blocks.length ? sh.blocks.map((b, i) => {
    const sel = W.sel === i ? ' sel' : ''; const handle = '<button class="whandle noprint" type="button" aria-label="끌어서 순서 바꾸기 (손잡이에서 ↑↓ 키로도 옮겨요)" title="끌어서 옮기기">⠿</button>';
    const act = memo => `<div class="wact noprint">${memo ? `<button type="button" data-w="memo" class="${b.memo ? 'has' : ''}" aria-label="메모" aria-pressed="${W.open.has(b.id) || !!b.memo}" title="메모"></button>` : ''}<button type="button" data-w="up" aria-label="위로">↑</button><button type="button" data-w="down" aria-label="아래로">↓</button>${memo ? '<button type="button" data-w="dup" aria-label="복제" title="복제"></button>' : ''}<button type="button" data-w="del" aria-label="지우기">✕</button></div>`;
    if (b.kind === 'part') return `<div class="wblk part${sel}" data-i="${i}" role="listitem">${handle}<div class="wbody"><div class="wpartrow"><span class="wpl">파트</span><input class="wtitle" data-f="title" value="${esc(b.title)}" maxlength="${WS.LIMITS.title}" aria-label="파트 이름"><span class="wat" data-i="${i}"></span><span class="wpt" data-pt="${i}"></span></div></div>${act(false)}</div>`;
    const open = W.open.has(b.id) || !!b.memo;
    return `<div class="wblk item${sel}" data-i="${i}" role="listitem">${handle}<span class="wno">${no[i]}</span><div class="wbody"><input class="wtitle" data-f="title" value="${esc(b.title)}" maxlength="${WS.LIMITS.block}" placeholder="순서 이름" aria-label="순서 이름">
      <div class="wfields"><label>담당<input data-f="who" value="${esc(b.who)}" maxlength="${WS.LIMITS.who}" placeholder="이름"></label><label>분<input data-f="min" type="number" min="0" max="240" inputmode="numeric" value="${b.min || ''}" placeholder="0"></label><span class="wat" data-i="${i}" title="시작 시각"></span><label class="wprep">준비물<input data-f="prep" value="${esc(b.prep)}" maxlength="${WS.LIMITS.prep}" placeholder="예: 대림초, 성냥"></label></div>
      ${open ? `<label class="wmemo">진행 메모<textarea data-f="memo" rows="2" maxlength="${WS.LIMITS.memo}" placeholder="예: 찬양 후 바로 대표기도" title="대본, 멘트, 주의할 점을 적어요. 성경 본문은 개역개정으로 확인해 주세요.">${esc(b.memo)}</textarea></label>` : ''}</div>${act(true)}</div>`;
  }).join('') : '<div class="wempty">블록이 없어요. 오른쪽 보관함에서 눌러 넣거나 ‘+ 순서 추가’를 눌러 시작하세요.</div>';
  paintTimes();
}

// ----- 설교 작업대·주석 서가(MB12.40): 화면은 sermon-view.js · library-view.js -----
let SERMON = null;
const sermonUI = () => (SERMON = SERMON || makeSermonUI({ store, $, $$, esc, page, form, modal, ask, toast, md, today, deptTag, did, inScope, fbar, deptOpts, churchLabel, render, IC, WS, downloadHwpx, copyText,
  sermonKey: s => sermonKeyOf(dk(s.dept_id)),
  related: o => portal().related('sermon', o),
  scope: A.mode === 'account' && A.user ? `account:${A.user.email.toLowerCase()}` : A.mode }));
function flushSermon() { if (SERMON) SERMON.flush(); }
window.addEventListener('pagehide', flushSermon, true);
// 파일 어댑터의 일반 이벤트 처리보다 먼저 편집기의 마지막 입력을 반영한다.
function commitEditors() { flushWorship(); flushSermon(); }
window.addEventListener('beforeunload', commitEditors, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') commitEditors();
}, true);
function vSermon(id) { sermonUI().view(id); }
function vShelf() { sermonUI().shelf(); }

// ----- 행정: 서식·연간 계획서·추천·비품 -----
let HWPX_BASE = null;
async function downloadHwpx(title, blocks) {
  try {
    if (!HWPX_BASE) { const pairs = await Promise.all(HWPX_BASE_FILES.map(async f => { const r = await fetch('vendor/hwpx/' + f); if (!r.ok) throw new Error(); return [f, await r.text()]; })); HWPX_BASE = Object.fromEntries(pairs); }
    const bytes = buildHwpx(blocks, { title, text: blocksText(blocks), base: HWPX_BASE });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/hwp+zip' })); a.download = `${String(title).replace(/[\\/:*?"<>|]/g, '_')}.hwpx`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('한글(HWPX) 파일을 내려받았어요. 한글 2014 이후 버전에서 열 수 있어요.');
  } catch { toast('한글 파일을 만들지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.', true); }
}
function docLabel(doc) { const f = formByKey(doc.form); const c = doc.ctx || {}; const ev = c.event_id ? store.get().events.find(e => e.id === c.event_id) : null; return `${f ? f.name : doc.form}${ev ? ' · ' + ev.title : c.year ? ` · ${c.year}년` : c.month ? ` · ${Number(c.month.slice(5))}월` : ''}`; }
async function newDocFlow(key, preset) {
  const f = formByKey(key); const d0 = workDept(); const t = today(); let ctx = preset || null;
  if (!ctx && f.ctx === 'event') { const evs = store.get().events.filter(e => e.dept_id === d0 && e.status !== 'cancelled').sort((a, b) => b.start_date.localeCompare(a.start_date));
    if (!evs.length) ctx = {}; else { ctx = await new Promise(res => form({ title: `${f.name}: 행사 고르기`, submit: '만들기', fields: [{ k: 'ev', label: '행사', type: 'select', options: [[0, '(행사 없이 빈 서식)'], ...evs.map(e => [e.id, `${md(e.start_date)} ${e.title}`])] }], values: { ev: (evs.find(e => e.start_date >= t) || evs[0]).id }, onSubmit: o => res({ event_id: Number(o.ev) || undefined }) })); } }
  if (!ctx && f.ctx === 'year') { const Y = Number(t.slice(0, 4)) + (key === 'annual' && Number(t.slice(5, 7)) >= 10 ? 1 : 0); ctx = await new Promise(res => form({ title: `${f.name}: 연도`, submit: '만들기', fields: [{ k: 'y', label: '연도', type: 'select', options: [Y - 1, Y, Y + 1].map(y => [y, y + '년']) }], values: { y: Y }, onSubmit: o => res({ year: Number(o.y) }) })); }
  if (!ctx && f.ctx === 'month') { const pm = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7); ctx = await new Promise(res => form({ title: `${f.name}: 보고 월`, submit: '만들기', fields: [{ k: 'm', label: '보고 월 (YYYY-MM)', req: true }], values: { m: pm }, onSubmit: o => { if (!/^\d{4}-\d{2}$/.test(o.m)) throw new Error('YYYY-MM 형식으로 적어 주세요.'); res({ month: o.m }); } })); }
  ctx = ctx || {}; const values = store.formDraft(key, d0, ctx); const ev = ctx.event_id ? store.get().events.find(e => e.id === ctx.event_id) : null;
  const id = guard(() => store.saveDoc({ form: key, dept_id: d0, ctx, values, title: `${f.name}${ev ? ' - ' + ev.title : ctx.year ? ` - ${ctx.year}년` : ctx.month ? ` - ${ctx.month}` : ''}` }));
  if (id) { location.hash = `#doc/${id}`; toast('기록으로 채운 초안이에요. 확인하고 고쳐 쓰세요.'); }
}
function vAdmin() {
  const d = workDept(); const rec = store.recommendForms(d); const docs = store.docs(did()).filter(x => !x.dept_id || inScope(x.dept_id)).slice(0, 30); const assets = store.assets(did()).filter(a => inScope(a.dept_id));
  const card = f => `<div class="res-card"><div class="res-name">${esc(f.name)}</div><p class="res-desc small">${esc(f.use)}</p><div class="row"><button class="sm pri" data-act="newDoc" data-key="${f.key}">기록으로 채워 쓰기</button><button class="sm ghost" data-act="blankHwpx" data-key="${f.key}">빈 서식 한글 받기</button><button class="sm ghost" data-act="blankPrint" data-key="${f.key}">빈 서식 인쇄</button></div></div>`;
  page('🗂️', '행정', `${deptTag(d)} 서식을 앱에서 채워 저장하고, 인쇄하거나 한글(HWPX) 파일로 받아요.`, `${fbar()}${focusBar()}
  ${rec.length ? `<section class="box" style="margin-bottom:16px"><div class="cardh"><h3>지금 쓰면 좋은 서식</h3><span class="sub">일정·기록을 보고 골랐어요</span></div><div class="cardb"><ul class="recs">${rec.map(r => { const f = formByKey(r.key); return `<li><span><b>${esc(f.name)}</b><br><span class="mute small">${esc(r.reason)}</span></span><button class="sm pri" data-act="newDoc" data-key="${r.key}" data-ctx="${esc(JSON.stringify(r.ctx))}">만들기</button></li>`; }).join('')}</ul></div></section>` : ''}
  <section class="callout" style="margin-bottom:16px"><div class="sp"><b>연간 교육 계획서</b><br><span class="help small">표어·주제 성구·교육 목표·중점 사업·월별 계획(교회력·교육 주제·행사)·교사 조직·예산을 한 문서로. 월별 주제와 행사, 공과, 예산은 포네 기록으로 채워져요.</span></div><div class="row"><button class="pri" data-act="newDoc" data-key="annual">연간 계획서 만들기</button><button class="sm ghost" data-act="blankHwpx" data-key="annual">빈 서식 한글 받기</button><button class="sm ghost" data-act="blankPrint" data-key="annual">빈 서식 인쇄</button></div></section>
  ${ADMIN_CATS.map(([c, label]) => { const fs = ADMIN_FORMS.filter(f => f.cat === c && f.key !== 'annual'); return fs.length ? `<h2>${esc(label)}</h2><div class="res-grid">${fs.map(card).join('')}</div>` : ''; }).join('')}
  <h2>내 문서</h2>
  <div class="tablewrap"><table class="t"><thead><tr><th>문서</th><th>서식</th><th>고친 날</th></tr></thead><tbody>${docs.map(x => `<tr class="link" data-open="doc/${x.id}"><td><b>${esc(x.title)}</b>${did() || !x.dept_id ? '' : ' ' + deptTag(x.dept_id)}</td><td class="small">${esc(docLabel(x))}</td><td>${esc(x.updated || '')}</td></tr>`).join('') || '<tr><td colspan="3" class="mute">아직 만든 문서가 없어요.</td></tr>'}</tbody></table></div>
  <h2>비품</h2><div class="callout"><div class="sp">교구·악기·기기 <b>${assets.length}종</b>${assets.some(a => a.status === '수리 중') ? ` · 수리 중 ${assets.filter(a => a.status === '수리 중').length}건` : ''}.<span class="help"> 장소·상태별로 관리하고, 빌려줄 때는 ‘장소·비품 사용 신청서’를 쓰세요.</span></div><button data-go="#assets">비품 관리 열기</button></div>
  <p class="mute small">서식 항목은 교회 행사 계획·결과 보고, 결산, 연간 계획표 예시와 개인정보 보호법의 동의 고지 항목(목적·항목·보유 기간·거부 권리)을 참고해 정리했어요. 우리 교회·교단 규정에 맞게 고쳐 쓰세요.</p>`);
}
function vDoc(id) {
  const doc = store.doc(id); if (!doc) { page('🗂️', '문서', '', '<div class="callout bad">문서를 찾을 수 없습니다.</div>'); return; } const f = formByKey(doc.form); const v = docValues(f, doc.values);
  const filled = x => x.type === 'table' ? v[x.k].some(r => r.some(c => String(c).trim())) : x.type === 'check' ? v[x.k].length > 0 : !!String(v[x.k] || '').trim();
  const hint = x => x.hint ? `<span class="hint">${esc(x.hint)}</span>` : '';
  const pick = (attrs, options, val) => `<select ${attrs}>${options.map(([k, t]) => `<option value="${esc(k)}"${k === val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const fld2 = x => { const val = v[x.k];
    if (x.legacy === 'consent') return f.fields.some(y => y.consentLegacy && v[y.k].length) ? `<p class="small docnote">${esc(x.text)}</p>` : '';
    if (x.legacy && !filled(x)) return '';
    if (x.type === 'note') return x.auto || x.text ? `<p class="small docnote" data-note="${x.k}">${esc(x.text)}</p>` : '';
    if (x.type === 'sign' || x.type === 'compare') return '';
    if (x.type === 'part') return `<h3>${esc(x.text)}</h3>`;
    if (x.type === 'text' || x.type === 'date') return `<label class="f" data-wrap="${x.k}"><span data-label="${x.k}">${esc(x.label)}</span><input data-dv="${x.k}" ${x.type === 'date' ? (isoOrEmpty(val) ? 'type="date"' : 'placeholder="예: 2026-12-25"') : x.money ? 'inputmode="numeric"' : ''} value="${esc(val || '')}" maxlength="200">${hint(x)}</label>`;
    if (x.type === 'choice') return `<label class="f">${esc(x.label)}${pick(`data-dv="${x.k}"`, [['', x.consent ? '선택 안 함(보호자가 직접 표시)' : '선택 안 함'], ...x.options.map(o => [o, o])], val)}${hint(x)}</label>`;
    if (x.type === 'area') return `<label class="f">${esc(x.label)}<textarea data-dv="${x.k}" rows="3" maxlength="3000"${x.hint ? ` placeholder="${esc(x.hint)}"` : ''}>${esc(val || '')}</textarea></label>`;
    if (x.type === 'check') return `<fieldset class="infogrp"><legend>${esc(x.label)}${x.consentLegacy ? ' (예전 양식)' : ''}</legend>${x.items.map((it, i) => `<label class="chk" style="display:flex;gap:6px;margin:4px 0"><input type="checkbox" data-dc="${x.k}" value="${i}"${val.includes(i) ? ' checked' : ''}> <span>${esc(it)}</span></label>`).join('')}</fieldset>`;
    if (x.type === 'status') return `<fieldset class="infogrp"><legend>${esc(x.label)}</legend>${x.items.map((it, i) => `<label class="docstatus"><span>${esc(it)}</span>${pick(`data-ds="${x.k}" data-i="${i}"`, ['', 'done', 'no', 'na'].map(k => [k, STATUS_NAMES[k]]), statusOf(x, v, i))}</label>`).join('')}</fieldset>`;
    if (x.type === 'table') return `<div class="f"><b data-label="${x.k}">${esc(x.label)}</b>${hint(x)}<div class="tablewrap"><table class="t doctable"><thead><tr>${x.cols.map((c, ci) => `<th data-col="${x.k}-${ci}" style="width:${x.widths[ci]}%">${esc(c)}</th>`).join('')}</tr></thead><tbody>${val.map((r, ri) => `<tr>${x.cols.map((c, ci) => `<td><input class="cell-in" data-dt="${x.k}" data-r="${ri}" data-c="${ci}" aria-label="${esc(`${c} ${ri + 1}줄`)}" value="${esc(r[ci] || '')}" maxlength="300"></td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="sm ghost noprint" data-act="docRow" data-id="${id}" data-k="${x.k}">+ 줄 추가</button></div>`;
    return ''; };
  const B = formBlocks(f, v, { title: doc.title, sub: deptName(doc.dept_id) });
  page(f.icon, doc.title, `${esc(docLabel(doc))} · 고친 날 ${esc(doc.updated || '')}`, `<div class="row noprint" style="margin-bottom:12px"><button data-go="#admin">행정</button><button class="pri" data-act="saveDocAct" data-id="${id}">저장</button><button data-act="refillDoc" data-id="${id}">기록으로 빈 칸 채우기</button><button data-act="docPrint" data-id="${id}">인쇄·PDF</button><button data-act="docHwpx" data-id="${id}">한글(HWPX)로 받기</button><span class="sp"></span><button class="dng" data-act="delDoc" data-id="${id}">삭제</button></div>
  <div class="noprint docform"><label class="f">문서 이름<input data-dtitle value="${esc(doc.title)}" maxlength="80"><span class="hint">인쇄·PDF·한글 파일의 제목으로 쓰여요.</span></label>${f.fields.map(fld2).join('')}</div>
  <div class="printonly docprint">${docHtml(B)}</div>
  <p class="mute small noprint">포네 기록으로 채운 칸은 꼭 확인하세요. 성경 구절은 개역개정으로 확인하고, 개인정보가 들어간 문서는 필요한 사람에게만 나누세요.</p>`);
  const mode = f.key === 'expense' ? $('[data-dv="mode"]') : null;
  if (mode) { const apply = () => { for (const x of viewFields(f, { mode: mode.value })) { const w = $(`[data-wrap="${x.k}"]`); if (w) w.hidden = !!x.off; const l = $(`[data-label="${x.k}"]`); if (l) l.textContent = x.label; if (x.type === 'table') x.cols.forEach((c, i) => { const th = $(`[data-col="${x.k}-${i}"]`); if (th) th.textContent = c; }); if (x.auto) { const n = $(`[data-note="${x.k}"]`); if (n) { n.textContent = x.text; n.hidden = !x.text; } } } }; mode.onchange = apply; apply(); }
}
const deptName = id => (store.dept(id) || {}).name || '';
function collectDoc(id) {
  const doc = store.doc(id); const f = formByKey(doc.form); const values = JSON.parse(JSON.stringify(docValues(f, doc.values)));
  $$('[data-dv]').forEach(i => { values[i.dataset.dv] = i.value; });
  for (const x of f.fields.filter(y => y.type === 'check')) values[x.k] = $$(`[data-dc="${x.k}"]`).filter(c => c.checked).map(c => Number(c.value));
  for (const x of f.fields.filter(y => y.type === 'status')) for (const [k, s] of [[x.k, 'done'], [x.no, 'no'], [x.na, 'na']]) values[k] = $$(`[data-ds="${x.k}"]`).filter(e => e.value === s).map(e => Number(e.dataset.i));
  $$('[data-dt]').forEach(i => { const a = values[i.dataset.dt]; const r = Number(i.dataset.r), c = Number(i.dataset.c); if (a && a[r]) a[r][c] = i.value; });
  const t = $('[data-dtitle]'); return { ...doc, title: t ? t.value : doc.title, values };
}
// 저장 전 확인(지출결의서 합계) 뒤 저장하고, 저장된 문서를 돌려준다. 취소하거나 저장하지 못하면 null
async function saveDocChecked(id, msg) {
  const cur = collectDoc(id); const warn = amountCheck(formByKey(cur.form), cur.values);
  if (warn && !(await ask(`${warn}\n이대로 저장할까요?`, '이대로 저장'))) return null;
  return guard(() => { store.saveDoc(cur); return true; }, msg) ? store.doc(id) : null;
}
const docBlocksOf = doc => formBlocks(formByKey(doc.form), doc.values, { title: doc.title, sub: deptName(doc.dept_id) });
const blankBlocksOf = key => formBlocks(formByKey(key), {}, { blank: true, sub: deptName(workDept()) });
// 빈 서식 인쇄: 문서를 만들지 않고 바로 인쇄 화면을 연다
function printBlank(key) {
  let el = $('#printblank'); if (!el) { el = document.createElement('div'); el.id = 'printblank'; el.className = 'docprint'; document.body.appendChild(el); }
  el.innerHTML = docHtml(blankBlocksOf(key)); printNamed(formByKey(key).name, 'printing-blank');
}
// 인쇄하는 동안 창 제목을 문서 이름으로 둔다(PDF 파일 이름)
function printNamed(name, cls) {
  const was = document.title; document.title = name; if (cls) document.body.classList.add(cls);
  window.addEventListener('afterprint', () => { document.title = was; if (cls) document.body.classList.remove(cls); }, { once: true });
  window.print();
}

// ----- 주간 가정 메시지 -----
async function copyText(text, area) { try { await navigator.clipboard.writeText(text); toast('복사했어요.'); } catch { if (area) area.select(); toast('복사하지 못했어요. 글을 선택해 Ctrl+C로 복사하세요.', true); } }
function familyForm(serviceId) {
  const data = store.weeklyData(serviceId); const s = data.service; const season = churchLabel(s.date); const mode = s.date < today() ? 'after' : 'before';
  const withPhone = data.recipients.filter(r => r.phone); const noPhone = data.recipients.filter(r => !r.phone).reduce((a, r) => a + r.ids.length, 0);
  const d = modal(`<div class="dlg wide"><h3>${esc(data.dept.name)} 가정 메시지 <span class="mute small">${md(s.date)} ${esc(s.title)}</span></h3>
    ${!s.lesson ? '<div class="callout warn small"><span></span><div>이 예배에는 공과가 없어서 예배의 본문·설교 제목으로 만들었어요.</div></div>' : ''}
    <div class="row" style="margin-bottom:8px"><label class="small">보낼 때 <select id="fmMode"><option value="before"${mode === 'before' ? ' selected' : ''}>예배 전(미리 안내)</option><option value="after"${mode === 'after' ? ' selected' : ''}>예배 후(오늘 배운 말씀)</option></select></label><span class="sp"></span><button class="sm" data-reset>다시 만들기</button></div>
    <textarea id="fmText" rows="16" style="width:100%"></textarea><p class="help mute small">질문·미션은 일반 틀이에요. 우리 부서 말투로 고쳐 쓰세요. 고친 글이 아래 문자 보내기에도 그대로 쓰여요.</p>
    <h4 style="margin:12px 0 6px">받는 가정 ${withPhone.length}곳${noPhone ? ` <span class="mute small">(연락처 없는 사람 ${noPhone}명: 명단에서 이름을 눌러 ${SELF_CONTACT.has(data.kind) ? '휴대폰' : '보호자 연락처'}를 적으세요)</span>` : ''}</h4>
    ${withPhone.length ? `<div class="row" style="margin-bottom:8px"><label class="small"><input type="checkbox" id="fmName" checked> 한 사람씩 보낼 때 이름 넣기</label><span class="sp"></span><button class="sm" data-allnum>번호 모두 복사(단체 문자용)</button></div>
      <div class="tablewrap" style="max-height:220px;overflow:auto"><table class="t"><tbody>${withPhone.map(r => `<tr><td><b>${esc(r.name)}</b> <span class="mute small">${esc(r.who)}</span></td><td>${esc(r.phone)}</td><td class="nowrap"><a class="btnlike sm" data-sms="${r.id}" href="#">문자 보내기</a></td></tr>`).join('')}</tbody></table></div>
      <p class="help mute small">‘문자 보내기’는 휴대폰(또는 문자 앱이 있는 기기)에서 문자 앱을 열어요. 컴퓨터에서는 ‘복사’ 후 단체방에 붙여 넣으세요. 같은 번호(형제·자매)는 한 번만 보내요.</p>` : ''}
    <div class="dlg-foot"><button data-x>닫기</button><button class="pri" data-copy>글 복사</button></div></div>`);
  const ta = $('#fmText', d); const make = () => { ta.value = familyMessage(data, { mode: $('#fmMode', d).value, season }); }; make();
  $('#fmMode', d).onchange = make; $('[data-reset]', d).onclick = make; $('[data-x]', d).onclick = () => d.close(); $('[data-copy]', d).onclick = () => copyText(ta.value, ta);
  const all = $('[data-allnum]', d); if (all) all.onclick = () => copyText(withPhone.map(r => r.phone.split(/[,/]/)[0].trim()).join(', '));
  d.querySelectorAll('[data-sms]').forEach(a => { a.onclick = e => { e.preventDefault(); const r = withPhone.find(x => x.id === Number(a.dataset.sms)); let body = ta.value;
    if ($('#fmName', d).checked) body = body.replace(/\n(오늘 함께 나눈|이번 주일에 함께 배울)/, `\n${SELF_CONTACT.has(data.kind) ? r.name + '님' : r.name + ' 보호자님'}, $1`);
    location.href = `${smsHref(r.phone)}?body=${encodeURIComponent(body)}`; }; });
}

// ----- 교사 브리핑(한 장) -----
function vBrief(id) {
  const sv = store.service(id); if (!sv) { page('🧑‍🏫', '교사 브리핑', '', '<div class="callout bad">예배를 찾을 수 없습니다.</div>'); return; }
  const b = store.weeklyData(id); const s = b.service; const l = s.lesson; const season = churchLabel(s.date);
  const others = store.services(s.dept_id).filter(x => x.kind === 'regular').sort((a, c) => a.date.localeCompare(c.date)); const i = others.findIndex(x => x.id === id);
  const li = (arr, f) => arr.length ? `<ul>${arr.map(x => `<li>${f(x)}</li>`).join('')}</ul>` : '<p class="mute small">없음</p>';
  page('🧑‍🏫', `${b.dept.name} 교사 브리핑`, `${md(s.date)} ${esc(s.time)} ${esc(s.place)} · ${esc(season)}`, `<div class="row noprint" style="margin-bottom:12px"><button data-go="#service/${id}">예배</button>${i > 0 ? `<button data-go="#brief/${others[i - 1].id}">지난주</button>` : ''}${i >= 0 && i < others.length - 1 ? `<button data-go="#brief/${others[i + 1].id}">다음 주 ▶</button>` : ''}<span class="sp"></span><button data-act="familyMsg" data-id="${id}">가정 메시지</button><button data-act="briefCopy" data-id="${id}">글 복사(단체방용)</button><button class="pri" data-act="print">인쇄</button></div>
  <div class="briefgrid">
    <section class="box pad"><h3>예배</h3><dl class="props"><dt>예배</dt><dd>${esc(s.title)}</dd><dt>인도</dt><dd>${esc(s.leader) || '-'}</dd><dt>본문</dt><dd>${esc(s.scripture) || '-'}</dd><dt>설교</dt><dd>${esc(s.sermon_title) || '-'}</dd></dl>${s.order_text ? `<h4>순서</h4><div class="small" style="white-space:pre-wrap">${esc(s.order_text)}</div>` : ''}</section>
    <section class="box pad"><h3>공과</h3>${l ? `<p><b>${esc(lessonLabel(l))}</b><br><span class="mute small">${esc(l.cname || '')}</span></p><dl class="props">${l.scripture ? `<dt>본문</dt><dd>${esc(l.scripture)}</dd>` : ''}${l.memory ? `<dt>암송</dt><dd>${esc(l.memory)}</dd>` : ''}${l.activity ? `<dt>활동</dt><dd>${esc(l.activity)}</dd>` : ''}${l.supplies ? `<dt>준비물</dt><dd><b>${esc(l.supplies)}</b></dd>` : ''}${l.note ? `<dt>메모</dt><dd>${esc(l.note)}</dd>` : ''}</dl>` : s.lesson_hold ? '<p>이번 주는 <b>공과 쉼</b>이에요.</p>' : '<p class="mute small">배치된 공과가 없어요.</p>'}${b.next && b.next.lesson ? `<p class="small mute">다음 주(${md(b.next.date)}): ${esc(lessonLabel(b.next.lesson))}</p>` : ''}</section>
    <section class="box pad"><h3>준비할 일 <span class="mute small">2주 안</span></h3>${li(b.tasks, k => `${k.overdue ? '<span class="tag bad">지남</span> ' : ''}${k.due ? md(k.due) + ' ' : ''}<b>${esc(k.title)}</b> <span class="mute small">${esc(k.event)}${k.assignee ? ' · ' + esc(k.assignee) : ''}</span>`)}
      ${b.schedules.length ? `<h4>이번 주 모임</h4>${li(b.schedules, x => `${md(x.date)} ${esc(x.time || '')} ${esc(x.title)}${x.place ? ' <span class="mute small">' + esc(x.place) + '</span>' : ''}`)}` : ''}
      ${b.events.length ? `<h4>다가오는 행사</h4>${li(b.events.slice(0, 4), e => `${md(e.start_date)} ${esc(e.title)}`)}` : ''}</section>
    <section class="box pad"><h3>돌봄 <span class="tag warn">교사만</span></h3>
      ${b.lastAtt ? `<p class="small">지난 예배(${md(b.lastAtt.date)}) 출석 <b>${b.lastAtt.present}명</b></p>` : ''}
      ${b.health.length ? `<h4>건강 주의</h4>${li(b.health, h => `<b>${esc(h.name)}</b>: ${esc(h.health)}`)}` : ''}
      ${b.birthdays.length ? `<h4>이번 주 생일</h4>${li(b.birthdays, x => `${esc(x.name)} ${md(x.date)}`)}` : ''}
      ${b.newcomers.length ? `<h4>새친구·새가족</h4>${li(b.newcomers, n => `${esc(n.name)}${n.next ? ' <span class="mute small">다음: ' + esc(n.next) + '</span>' : ''}`)}` : ''}
      ${b.low.length ? `<h4>연락해 볼 사람 <span class="mute small">최근 출석률 50% 미만</span></h4><p>${b.low.map(esc).join(', ')}</p>` : ''}
      ${!b.lastAtt && !b.health.length && !b.birthdays.length && !b.newcomers.length && !b.low.length ? '<p class="mute small">표시할 내용이 없어요.</p>' : ''}</section>
  </div>
  <p class="mute small noprint">돌봄 칸에는 개인정보가 있어요. 단체방에 올릴 때는 ‘글 복사’ 후 필요 없는 부분을 지우고, 인쇄물은 교사 모임 뒤 정리하세요.</p>`);
}

// ----- 커뮤니티(게시판, MB12.9): 화면은 community.js, 서버는 /api/community -----
const COMM = makeCommunity({ $, $$, esc, page, toast, ask, modal, A, UI, api: communityApi, render });
const { vCommunity, vPost, vDm, vChat } = COMM;
const { vChurch, vShare, vNews } = makeChurch({ $, $$, esc, page, toast, ask, modal, A, UI, store, api: churchApi });

// ----- Phone-Teacher 연동(교역자 쪽): 화면은 teacher-view.js, 서버는 /api/teacher -----
const TEACH = makeTeacher({ $, $$, esc, page, toast, ask, modal, md, today, render, A, UI, store, api: teacherApi });
const { vTeacher } = TEACH;

// ----- 저장 이력(서버)·불러오기 실패 복구 (MB12.7) -----
const kb = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1e3)) + 'KB');
const hist = async () => { try { return (await accountApi.history()).items; } catch (e) { toast(e.message, true); return null; } };
function historyRows(items) {
  return items.length ? `<div class="tablewrap" style="max-height:300px;overflow:auto"><table class="t"><thead><tr><th>저장한 때</th><th class="num">인원</th><th class="num">출석 기록</th><th class="num">크기</th><th></th></tr></thead><tbody>${items.map(x => `<tr><td>${esc(new Date(x.at).toLocaleString('ko-KR'))}</td><td class="num">${x.people}</td><td class="num">${x.att}</td><td class="num">${kb(x.bytes)}</td><td class="nowrap"><button class="sm pri" data-hrestore="${x.id}">이 저장본으로 되돌리기</button> <button class="sm ghost" data-hdown="${x.id}">내려받기</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="help mute small">아직 보관된 저장본이 없어요. 편집하면 30분마다 이전 상태가 자동으로 보관돼요.</p>';
}
function wireHistory(root) {
  $$('[data-hdown]', root).forEach(b => { b.onclick = async () => { try { const r = await accountApi.historyGet(b.dataset.hdown); download(`목회비서_저장본_${new Date(r.at).toISOString().slice(0, 16).replace(/[-:T]/g, '')}.json`, r.state, 'application/json'); toast('저장본을 내려받았어요. 개인정보가 들어 있으니 안전하게 보관하세요.'); } catch (e) { toast(e.message, true); } }; });
  $$('[data-hrestore]', root).forEach(b => { b.onclick = async () => {
    if (!(await ask('이 저장본으로 되돌립니다. 지금 데이터는 되돌리기 직전에 이력에 한 번 보관되니 다시 돌아올 수 있어요. 계속할까요?', '되돌리기'))) return;
    try { await accountApi.historyRestore(b.dataset.hrestore); A.discardPending(); toast('되돌렸어요. 새로 불러옵니다.'); setTimeout(() => location.reload(), 600); } catch (e) { toast(e.message, true); } }; });
}
async function openHistory() {
  if (A.mode !== 'account') return toast('로그인한 계정에서만 쓸 수 있어요.', true);
  if (A.status !== 'saved') return toast('저장이 끝난 뒤에 열어 주세요.', true);
  const items = await hist(); if (!items) return;
  const d = modal(`<div class="dlg wide"><h3>이전 저장본으로 되돌리기</h3><p class="help mute small">편집하는 동안 30분에 한 번, 그리고 데이터를 비우거나 크게 줄이는 저장 직전에 서버가 이전 상태를 보관해요(최근 30개). 되돌리면 되돌리기 직전 상태도 보관돼요. 영수증 사진은 들어 있지 않아요.</p>${historyRows(items)}<div class="dlg-foot"><button data-x>닫기</button></div></div>`);
  $('[data-x]', d).onclick = () => d.close(); wireHistory(d);
}
async function showRecovery() {
  const f = store.loadFailure(); const el = document.createElement('div'); el.id = 'recover'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el);
  const items = A.mode === 'account' ? await hist() : null;
  el.innerHTML = `<div class="recover-card"><h2>저장된 데이터를 읽지 못했어요</h2>
    <p><b>데이터는 지우지 않았어요.</b> 여기서 고를 때까지 아무것도 덮어쓰지 않고, 저장도 멈춰 둡니다.</p>
    <p class="mute small">원인: ${esc(f.message)} (원본 ${kb(f.size)})</p>
    <ol class="recover-steps">
      <li><b>먼저 원본을 내려받아 보관하세요.</b> <button data-rawdown>원본 내려받기</button></li>
      ${A.mode === 'account' ? `<li><b>서버에 보관된 이전 저장본으로 되돌리기</b>${items ? historyRows(items) : '<p class="mute small">저장본 목록을 불러오지 못했어요.</p>'}</li>` : ''}
      <li><b>문제가 된 부분만 비우고 열기</b> ${f.canSalvage ? '<button data-salvage>비우고 열기</button><span class="mute small"> 비운 항목은 저장하면 사라져요(서버에는 이전 상태가 이력으로 남아요).</span>' : '<span class="mute small">이 데이터는 자동으로 열 수 없어요.</span>'}</li>
      <li><b>비어 있는 데이터로 새로 시작</b> <button class="dng" data-fresh>새로 시작</button></li></ol>
    <p class="mute small">문제가 계속되면 내려받은 원본 파일을 개발자에게 보내 주세요.</p></div>`;
  const done = () => { el.remove(); render(); };
  $('[data-rawdown]', el).onclick = () => { download(`목회비서_원본_${today()}.json`, store.loadFailureRaw(), 'application/json'); toast('원본을 내려받았어요. 개인정보가 들어 있으니 안전하게 보관하세요.'); };
  wireHistory(el);
  const sv = $('[data-salvage]', el); if (sv) sv.onclick = async () => { if (!(await ask('문제가 된 항목을 비우고 엽니다. 이때부터 저장하면 서버 데이터가 이 상태로 바뀌어요(서버에는 이전 상태가 이력으로 남아요). 원본은 내려받으셨나요?', '비우고 열기'))) return; A.snapNext = true; try { const dropped = store.openSalvaged(); toast(dropped.length ? `${dropped.join(', ')} 항목을 비우고 열었어요.` : '열었어요.'); done(); } catch (e) { toast(e.message, true); } };
  $('[data-fresh]', el).onclick = async () => { if (!(await ask('비어 있는 데이터로 새로 시작합니다. 읽지 못한 원본은 서버 이력(이 브라우저에서는 따로 보관본)에 남지만 화면에서는 사라져요. 원본은 내려받으셨나요?', '새로 시작'))) return; A.snapNext = true; try { store.recoverStartFresh(); location.hash = '#home'; toast('새로 시작했어요.'); done(); } catch (e) { toast(e.message, true); } };
}
function pendingConflictDialog() {
  const p = A.pendingConflict; const d = modal(`<div class="dlg"><h3>이 기기에 저장하지 못한 변경이 남아 있어요</h3><p>${esc(new Date(p.at).toLocaleString('ko-KR'))}에 한 변경을 서버에 올리지 못했는데, 그 사이 다른 기기에서 먼저 저장해서 자동으로 합칠 수 없어요.</p><p class="mute small">내려받아 보관한 뒤 필요한 내용만 다시 입력하거나, 설정의 ‘가져오기’로 비교해 볼 수 있어요. ‘버리기’를 누르면 이 기기의 임시 보관이 지워져요.</p><div class="dlg-foot"><button data-keep>나중에 정할게요</button><button data-down>내려받기</button><button class="dng" data-drop>버리기</button></div></div>`);
  d.addEventListener('cancel', e => e.preventDefault());
  $('[data-keep]', d).onclick = () => d.close(); $('[data-down]', d).onclick = () => { download(`목회비서_저장못한변경_${today()}.json`, p.state, 'application/json'); toast('내려받았어요. 개인정보가 들어 있으니 안전하게 보관하세요.'); };
  $('[data-drop]', d).onclick = async () => { if (await ask('이 기기에 남은 변경을 지울까요? 되돌릴 수 없어요.', '버리기')) { A.discardPending(); d.close(); toast('지웠어요.'); } };
}

// ----- 인수인계 도우미 -----
function vHandover() {
  const d = workDept(); const h = store.handover(d); const meta = h.meta || {}, fields = h.fields || {}; const facts = UI.hoFacts && UI.hoFacts.dept === d ? UI.hoFacts.out : null;
  page('🤝', '인수인계', `${deptTag(d)} 부서를 넘길 때 순서대로 따라 하고, 인수인계서를 채워 인쇄하세요.${UI.dept === 'all' ? ' <span class="help mute small">(아래에서 부서를 고르세요)</span>' : ''}`, `${focusBar()}<div class="row noprint" style="margin-bottom:12px"><button data-go="#settings">설정</button></div>
  <section class="noprint"><h2 style="margin-top:0">인수인계 순서</h2><ol class="hosteps">${HANDOVER_STEPS.map(st => `<li><div class="hwhen">${esc(st.when)}</div><div><b>${esc(st.title)}</b><ul class="small">${st.do.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></li>`).join('')}</ol>
  <div class="callout warn"><span class="ci">${IC.alert}</span><div class="sp">인수인계서에는 연락처·건강 주의·돌봄 메모처럼 꼭 필요한 개인정보가 들어가요. 인쇄물이나 글 파일은 인수자에게만 직접 건네고, 다 쓴 뒤에는 파기하세요. 비밀번호는 적지 말고, 계정은 인수자 계정을 새로 만들거나 관리자 권한을 넘기세요. 포네 데이터는 설정 → ‘내보내기’ 파일을 인수자가 자기 계정에서 ‘가져오기’ 하면 옮겨져요.</div></div></section>
  <h2>인수인계서 <span class="mute small">${esc(store.dept(d).name)}${h.updated ? ' · 마지막 저장 ' + esc(h.updated) : ''}</span></h2>
  <div class="row noprint" style="margin-bottom:10px"><button data-act="hoFacts">기록에서 채우기 (빈 칸만)</button><button data-act="hoExample">예시로 채우기 (빈 칸만)</button><span class="sp"></span><button class="pri" data-act="hoSave">저장</button><button data-act="hoPrint">인쇄·PDF</button><button class="ghost" data-act="hoTxt">글 파일로 받기</button></div>
  <div class="hometa">${HANDOVER_META.map(([k, l]) => `<label class="f">${esc(l)}<input data-hm="${k}" ${k === 'date' ? 'type="date"' : 'maxlength="40"'} value="${esc(meta[k] || '')}"></label>`).join('')}</div>
  ${HANDOVER_FIELDS.map(f => `<section class="hofield"><h3>${esc(f.label)}</h3><p class="mute small noprint">적을 내용: ${esc(f.hint)}</p>
    <details class="noprint small"><summary>예시 보기</summary><p class="hoex">${esc(f.ex)}</p></details>
    ${facts && facts[f.k] && facts[f.k].length ? `<div class="hofacts noprint small"><b>기록에서 찾은 내용</b><ul>${facts[f.k].map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    <textarea data-hf="${f.k}" rows="4" maxlength="${HANDOVER_MAX}" aria-label="${esc(f.label)}">${esc(fields[f.k] || '')}</textarea><div class="printonly hoprint">${esc(fields[f.k] || '')}</div></section>`).join('')}
  <div class="hosign"><div>인계자 <span>${esc(meta.from || '')}</span> (서명)</div><div>인수자 <span>${esc(meta.to || '')}</span> (서명)</div><div>확인자 <span>${esc(meta.witness || '')}</span> (서명)</div></div>
  <p class="help mute small noprint">이 양식과 순서는 교회학교 현장에서 쓰기 쉽게 정리한 안내예요. 회계 이관·결재는 교회 재정 규정과 담당 교역자의 안내를 먼저 따르세요.</p>`);
  $$('[data-hf]').forEach(t => { const pr = t.nextElementSibling; t.oninput = () => { pr.textContent = t.value; }; });
}
const hoCollect = () => ({ meta: Object.fromEntries($$('[data-hm]').map(i => [i.dataset.hm, i.value])), fields: Object.fromEntries($$('[data-hf]').map(t => [t.dataset.hf, t.value])) });
function hoText() { const d = workDept(); const o = hoCollect(); const L = [`[${store.dept(d).name}] 인수인계서`, ...HANDOVER_META.map(([k, l]) => `${l}: ${o.meta[k] || ''}`), ''];
  HANDOVER_FIELDS.forEach(f => L.push(f.label, o.fields[f.k] || '(비어 있음)', '')); L.push('인계자 (서명)        인수자 (서명)        확인자 (서명)'); return L.join('\r\n'); }

// ----- 이벤트 -----
// ----- PDF에서 가져오기 공통 마법사: 파일 고르기 → 글자 읽기 → 후보 확인·수정 → 등록 (PDF는 브라우저 안에서만 처리) -----
function pdfWizard(cfg) {
  let cands = [];
  const d = modal(`<div class="dlg"><h3>PDF에서 ${esc(cfg.title)} 가져오기</h3>
    <ul class="small"><li>PDF는 <b>이 브라우저 안에서만</b> 읽어요. 서버나 외부로 올라가지 않아요.</li><li>글자가 드래그로 선택되는 PDF(워드·한글에서 ‘PDF로 저장’)만 읽을 수 있어요. <b>스캔본(그림 PDF)은 읽지 못해요.</b></li><li>규칙으로 찾는 방식이라 <b>틀릴 수 있어요.</b> 목록을 확인·수정한 뒤 등록하세요. 이름·연락처가 든 문서는 올리지 마세요.${cfg.tip ? `</li><li>${esc(cfg.tip)}` : ''}</li></ul>
    <div class="row"><label class="f" style="flex:1;min-width:130px">부서<select data-o="dept">${deptOpts().map(([v, l]) => `<option value="${v}"${Number(v) === workDept() ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>${cfg.year ? `<label class="f" style="width:120px">기본 연도<input type="number" data-o="year" value="${UI.year}" min="2000" max="2100"></label>` : ''}</div>
    <label class="f">PDF 파일 (15MB 이하, 50쪽까지)<input type="file" accept="application/pdf,.pdf" data-file></label>
    <div data-msg class="callout warn" hidden></div><div data-list></div>
    <div class="dlg-foot"><button data-x>닫기</button><button data-read>읽기</button><button class="pri" data-run hidden>선택한 항목 등록</button></div></div>`);
  d.style.width = 'min(900px, 94vw)'; d.style.maxWidth = 'min(900px, 94vw)';
  const q = s => $(s, d); const opts = () => ({ dept: Number(q('[data-o=dept]').value), year: q('[data-o=year]') ? Number(q('[data-o=year]').value) || UI.year : UI.year });
  const msg = (t, bad = true) => { const m = q('[data-msg]'); m.hidden = !t; m.className = 'callout ' + (bad ? 'warn' : ''); m.style.margin = '8px 0'; m.textContent = t || ''; };
  q('[data-x]').onclick = () => d.close();
  const cell = (col, i, v) => col.type === 'select' ? `<select data-f="${col.k}" data-i="${i}">${col.options.map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v ?? '') ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>` : `<input data-f="${col.k}" data-i="${i}" type="${col.type === 'number' ? 'number' : col.type}" value="${esc(v ?? '')}" ${col.type === 'number' ? 'min="0" inputmode="numeric"' : col.type === 'text' ? 'maxlength="80"' : ''} style="width:100%;min-width:${col.type === 'date' ? 140 : col.type === 'time' ? 100 : col.type === 'number' ? 90 : 120}px">`;
  const draw = () => {
    q('[data-list]').innerHTML = `<p class="small"><b>${cands.length}개</b>를 찾았어요. 맞는 것만 체크하고 내용을 고친 뒤 등록하세요. ⚠️는 확인이 필요한 줄이에요.</p><div class="tablewrap" style="max-height:46vh;overflow:auto"><table class="t"><thead><tr><th></th>${cfg.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>원문</th></tr></thead><tbody>${cands.map((c, i) => `<tr><td><input type="checkbox" data-c="${i}" ${c.warn.length ? '' : 'checked'} aria-label="가져오기"></td>${cfg.columns.map((col, ci) => `<td>${cell(col, i, c[col.k])}${ci === 0 && c.warn.length ? `<div class="small" style="color:var(--orange)">${esc(c.warn.join(' '))}</div>` : ''}</td>`).join('')}<td class="mute small">${c.line}번째 줄</td></tr>`).join('')}</tbody></table></div>`;
    q('[data-run]').hidden = false;
  };
  q('[data-read]').onclick = async () => {
    const f = q('[data-file]').files[0]; if (!f) return msg('PDF 파일을 먼저 고르세요.'); const btn = q('[data-read]'); btn.disabled = true; msg('읽는 중…', false); q('[data-list]').innerHTML = ''; q('[data-run]').hidden = true;
    try {
      const { extractPdfLines } = await import('./pdfimport.js'); const r = await extractPdfLines(f, (p, n) => msg(`읽는 중… ${p}/${n}쪽`, false));
      cands = cfg.parse(r.lines, opts()).slice(0, 500); msg(r.truncated ? `${r.pages}쪽 중 앞의 50쪽만 읽었어요.` : '', false);
      if (!cands.length) q('[data-list]').innerHTML = `<p>${esc(cfg.noun)}(으)로 읽을 수 있는 줄을 찾지 못했어요. 표나 목록의 모양이 달라서일 수 있어요.</p><details><summary class="small">읽은 글자 앞부분 보기</summary><pre class="small" style="white-space:pre-wrap">${esc(r.lines.slice(0, 40).join('\n'))}</pre></details>`;
      else draw();
    } catch (e) { msg(e.message || 'PDF를 읽지 못했어요.'); } finally { btn.disabled = false; }
  };
  q('[data-run]').onclick = () => {
    const picked = []; $$('[data-c]:checked', d).forEach(cb => { const i = Number(cb.dataset.c); const row = { ...cands[i], date0: cands[i].date }; for (const col of cfg.columns) row[col.k] = q(`[data-f="${col.k}"][data-i="${i}"]`).value.trim(); picked.push(row); });
    if (!picked.length) return msg('가져올 항목을 체크하세요.');
    try { const m = cfg.commit(picked, opts()); d.close(); render(); toast(m); } catch (e) { msg(e.message); }
  };
}const closeDialogs = () => $$('dialog').forEach(x => x.close());
// 교재 편집 표의 입력값을 모은다(저장 전 ‘과 추가·빼기’를 해도 적던 내용이 사라지지 않게)
const collectLessons = (cid, yr) => { const c = store.curriculum(cid); const edits = []; $$('[data-lf]').forEach(inp => { const i = Number(inp.dataset.lf); edits[i] = edits[i] || {}; edits[i][inp.dataset.k] = inp.value; });
  const rows = c.lessons.filter(l => l.year === yr).map((l, i) => ({ ...l, ...(edits[i] || {}), year: yr })); return { c, rows, others: c.lessons.filter(l => l.year !== yr) }; };
const ACT = {
  fontUse: d => { try { localStorage.setItem(d.for === 'head' ? 'ms:fontHead' : 'ms:fontBody', d.id); } catch { /* 저장 불가여도 이번 화면에는 적용 */ } applyFonts(); const sm = $(`#font-${d.for}`), item = $(`.fp-item[data-for="${d.for}"][data-id="${d.id}"]`); if (sm && item) { sm.innerHTML = item.innerHTML; $$(`.fp-item[data-for="${d.for}"]`).forEach(x => x.classList.toggle('on', x === item)); sm.parentElement.open = false; } toast(`${d.for === 'head' ? '제목' : '본문'} 글꼴을 바꿨어요.`); },
  fontReset: () => { try { localStorage.removeItem('ms:fontBody'); localStorage.removeItem('ms:fontHead'); } catch { /* */ } applyFonts(); render(); toast('기본 글꼴로 되돌렸어요.'); },
  goRosterAway: () => { UI.peopleTab = 'roster'; UI.pstatus = 'active'; location.hash = '#people'; toast('명단에서 사람 옆의 ‘장기 부재’를 누르세요.'); },
  editChecks: d => { const id = Number(d.id); const cur = store.checks(id); const rows = Array.from({ length: MAX_CHECKS }, (_, i) => cur[i] || { key: '', label: '', points: 0 });
    const m = modal(`<form method="dialog" class="dlg"><h3>${esc((store.dept(id) || {}).name)} 주간 체크 항목</h3><p class="help mute small">예배마다 사람별로 체크할 항목이에요(최대 ${MAX_CHECKS}개). 점수를 0보다 크게 하면 달란트로 모아요. 이름을 비우면 그 항목은 빠져요.</p>
      ${rows.map((c, i) => `<div class="row" style="margin-bottom:8px"><input name="label${i}" value="${esc(c.label)}" maxlength="20" placeholder="예: 말씀 암송" style="flex:1" aria-label="항목 ${i + 1} 이름"><input name="points${i}" type="number" min="0" max="100" value="${c.points || 0}" style="width:80px" aria-label="항목 ${i + 1} 점수"><input type="hidden" name="key${i}" value="${esc(c.key)}"><span class="mute small">점</span></div>`).join('')}
      <div class="err"></div><div class="dlg-foot"><button type="button" data-reset>부서 기본값으로</button><span class="sp"></span><button type="button" data-x>취소</button><button class="pri">저장</button></div></form>`);
    $('[data-x]', m).onclick = () => m.close();
    $('[data-reset]', m).onclick = () => { const S0 = store.get(); delete (S0.deptCfg[id] || {}).checks; store.save(); m.close(); toast('기본 항목으로 되돌렸어요.'); render(); };
    $('form', m).onsubmit = e => { e.preventDefault(); const F = e.target.elements; const list = rows.map((_, i) => ({ key: F['key' + i].value, label: F['label' + i].value, points: F['points' + i].value })).filter(c => c.label.trim());
      try { store.saveChecks(id, list); m.close(); toast('체크 항목을 저장했어요.'); render(); } catch (err) { $('.err', m).textContent = err.message; } }; },
  newExam: d => scheduleForm({ dept_id: Number(d.id), type: EXAM_TYPE, title: '중간고사' }),
  ncStart: d => { const id = Number(d.id); const cand = store.people({ deptId: id }).filter(p => !p.newcomer || p.newcomer.done);
    form({ title: '새가족(새친구) 등록', values: { who: '', reg: today() }, intro: '<p class="mute small">이미 명단에 있으면 고르고, 처음이면 이름을 적으세요. 연락처 같은 민감 정보는 적지 마세요.</p>',
      fields: [{ k: 'who', label: '명단에서 고르기', type: 'select', options: [['', '(새로 등록)'], ...cand.map(p => [p.id, p.display])] }, { k: 'name', label: '새로 등록할 이름', ph: '명단에서 골랐으면 비워 두세요' }, { k: 'reg', label: '처음 온 날', type: 'date', req: true }],
      onSubmit: o => { let pid = Number(o.who); if (!pid) pid = store.addPerson({ name: o.name, kind: personKindOf(dk(id)), dept_id: id }); store.startNewcomer(pid, o.reg); toast('등록했어요. 단계마다 체크해 주세요.'); render(); } }); },
  ncEnd: async d => { if (await ask('정착 과정을 마쳤다고 표시할까요? 목록에서 빠져요.', '정착 완료')) { store.endNewcomer(Number(d.id)); render(); } },
  awayPerson: d => { const p = store.person(Number(d.id)); form({ title: `${p.name} 장기 부재`, values: { reason: AWAY_REASONS[0], start: today(), until: '', every: AWAY_EVERY[AWAY_REASONS[0]] }, intro: '<p class="help mute small">출석부·출석률에서 잠시 빠지고, 연락 주기가 되면 홈 브리핑에 나와요. 돌아오면 ‘돌아왔어요’를 누르세요.</p>',
    fields: [{ k: 'reason', label: '사유', type: 'select', options: AWAY_REASONS.map(x => [x, x]) }, { k: 'start', label: '시작일', type: 'date', req: true }, { k: 'until', label: '돌아올 예정일 (전역 예정일 등)', type: 'date' }, { k: 'every', label: '연락 주기(일)', type: 'number', hint: '예: 30이면 한 달에 한 번. 연락은 ‘심방·돌봄’ 기록으로 남겨요.' }, { k: 'note', label: '메모', ph: '예: 육군 ○○사단(부대명은 적지 않아도 돼요)' }],
    onOpen: m => { const r = m.querySelector('[name=reason]'), e = m.querySelector('[name=every]'); r.onchange = () => { e.value = AWAY_EVERY[r.value] || 30; }; },
    onSubmit: o => { store.setAway(p.id, o); toast('장기 부재로 표시했어요.'); render(); } }); },
  backPerson: d => { store.returnFromAway(Number(d.id)); toast('현재 명단으로 돌아왔어요.'); render(); },
  exportCurr: d => { const j = store.exportCurriculum(Number(d.id)); download(`${j.name}.json`, JSON.stringify(j, null, 1), 'application/json'); toast('교재 파일을 내려받았어요. 교회 안에서만 나눠 쓰세요.'); },
  newCurr: () => curriculumForm(),
  editCurr: d => curriculumForm(store.curriculum(Number(d.id))),
  applyCurr: d => applyForm(Number(d.id)),
  delCurr: async d => { if (await ask('이 교재를 삭제할까요? 이미 예배에 배치한 공과 내용은 그대로 남아요.', '삭제')) { store.deleteCurriculum(Number(d.id)); location.hash = '#curricula'; toast('삭제했어요.'); } },
  saveCurr: d => { const { c, rows, others } = collectLessons(Number(d.id), Number(d.year)); guard(() => store.saveCurriculum({ ...c, lessons: [...others, ...rows] }), '저장했어요.'); render(); },
  addLesson: d => { const { c, rows, others } = collectLessons(Number(d.id), Number(d.year)); const no = rows.reduce((m, l) => Math.max(m, Number(l.no) || 0), 0) + 1; guard(() => store.saveCurriculum({ ...c, lessons: [...others, ...rows, { year: Number(d.year), no }] })); render(); },
  delLesson: d => { const { c, rows, others } = collectLessons(Number(d.id), Number(d.year)); if (!rows.length) return; guard(() => store.saveCurriculum({ ...c, lessons: [...others, ...rows.slice(0, -1)] })); render(); },
  pasteCurr: async d => { const rows = parseLessonText($('#cpaste').value); if (!rows.length) { toast('넣을 줄을 찾지 못했어요. 한 줄에 한 과씩 적어 주세요.', true); return; }
    if (await ask(`${d.year}년차를 아래 ${rows.length}과로 바꿀까요?\n\n${rows.slice(0, 5).map(r => `${r.no}과 ${r.title} ${r.scripture}`).join('\n')}${rows.length > 5 ? `\n…외 ${rows.length - 5}과` : ''}`, '넣기')) { guard(() => store.setCurriculumYear(Number(d.id), Number(d.year), rows), `${rows.length}과를 넣었어요.`); render(); } },
  lessonEdit: d => lessonEditor(Number(d.id)),
  history: () => openHistory(),
  personCard: d => personCard(Number(d.id)),
  orderEdit: d => {
    const sid = Number(d.id); const s = store.service(sid); if (!s) return; let blocks = [];
    if (!(s.order_items && s.order_items.length) && !store.orderOfService(sid)) {
      const t = String(s.order_text || '').trim(); const lbl = churchLabel(s.date);
      const key = /성탄/.test(lbl) ? 'christmas' : /대림/.test(lbl) ? 'advent' : /사순/.test(lbl) ? 'lent' : /부활/.test(lbl) ? 'easter' : starterKeyOf(dk(s.dept_id));
      blocks = t ? WS.cleanBlocks((t.includes('\n') ? parseOrderText(t).map(x => x.title) : t.split(/\s*[·,]\s*/)).map(title => ({ kind: 'item', title }))) : WS.starterBlocks(key);
    }
    const id = store.orderForService(sid, blocks); location.hash = '#worship/' + id;
  },
  storageOpen: async () => { const r = await desktopFile().open(); if (!r.ok) toast(r.error || '폴더를 열지 못했어요.', true); },
  storageBackup: async () => { const r = await desktopFile().backup(); if (r.ok) { toast('지금 상태를 백업했어요.'); paintStorage(); } else toast(r.error || '백업하지 못했어요.', true); },
  storageRestore: async () => {
    const ld = desktopFile(); const L = await ld.list(); if (!L.ok || !L.items.length) { toast('되돌릴 백업이 아직 없어요. 하루가 지나거나 ‘지금 백업’을 누르면 생겨요.', true); return; }
    const d = modal(`<div class="dlg"><h3>백업에서 되돌리기</h3><p class="help mute small">고른 백업으로 지금 데이터를 바꿔요. 바꾸기 직전의 상태는 ‘지금 백업’으로 자동으로 남겨요.</p><label class="f">백업<select id="bk">${L.items.map(x => `<option value="${esc(x.name)}">${esc(x.name.replace(/^data-/, '').replace(/\.json$/, '').replace('-manual', ' (직접)'))} · ${Math.max(1, Math.round(x.bytes / 1024))}KB</option>`).join('')}</select></label><div class="err"></div><div class="dlg-foot"><button data-x>취소</button><button class="pri" data-ok>되돌리기</button></div></div>`);
    $('[data-x]', d).onclick = () => d.close();
    $('[data-ok]', d).onclick = async () => { const name = $('#bk', d).value; const b = await ld.readBackup(name); if (!b.ok) { $('.err', d).textContent = b.error; return; } if (A.fileAdapter) A.fileAdapter.flushSync(); await ld.backup(); const w = await ld.write(b.state); if (!w.ok) { $('.err', d).textContent = w.error; return; } if (A.fileAdapter) A.fileAdapter.close(); location.reload(); };
  },
  storageToAccount: async () => { if (!(await ask('서버 계정으로 옮길까요? 앱이 다시 시작되고 로그인 화면이 나와요. 로그인(또는 가입)한 계정이 새 계정이면 이 컴퓨터의 데이터가 그대로 올라가고, 이미 데이터가 있는 계정이면 옮기지 않아요. 컴퓨터의 파일은 그대로 남아요.', '옮기기'))) return; if (A.fileAdapter) A.fileAdapter.flushSync(); try { localStorage.setItem(STORAGE_KEY, 'account'); localStorage.setItem(MIGRATE_KEY, '1'); } catch { /* 저장소를 못 쓰면 옮기지 못해요 */ } location.reload(); },
  storageToFile: async () => {
    const ld = desktopFile(); if (!(await ask('이 컴퓨터에만 저장으로 바꿀까요? 지금 데이터를 내 문서\\목회비서 폴더에 저장하고, 앞으로는 서버·로그인 없이 써요. 서버에 있는 데이터는 그대로 남아요(계정 삭제는 따로 해야 해요).', '바꾸기'))) return;
    const i = await ld.info(); if (i.ok && i.exists && !(await ask('이 컴퓨터에 이미 저장된 데이터가 있어요. 지금 데이터로 덮어쓸까요? (덮어쓰기 전 상태는 backup 폴더에 남아요)', '덮어쓰기'))) return;
    if (AUTH_BUSY()) { toast('저장 중이에요. 잠시 후 다시 눌러 주세요.', true); return; } if (A.flushNow) A.flushNow();
    if (i.ok && i.exists) await ld.backup(); // 덮어쓰기 직전 상태를 남긴다
    const w = await ld.write(JSON.stringify(store.get())); if (!w.ok) { toast(w.error || '파일에 저장하지 못했어요.', true); return; }
    try { localStorage.setItem(STORAGE_KEY, 'file'); } catch { /* 무시 */ } location.reload();
  },
  deptAdd: d => { store.addDept(d.name, d.kind); toast(`${d.name}를 추가했어요. 부서 사역에서 ${DEPT_KINDS[d.kind]}에 맞는 도구를 볼 수 있어요.`); render(); },
  deptAddCustom: () => form({ title: '부서 추가', submit: '추가', intro: '<p class="help mute small">종류에 따라 부서 사역 도구와 주간 체크 기본 항목, 연락 방식(보호자/본인)이 정해져요.</p>', fields: [{ k: 'name', label: '부서 이름 (12자까지)', req: true, ph: '예: 영아부' }, { k: 'kind', label: '부서 종류', type: 'select', options: Object.entries(DEPT_KINDS), def: 'toddler' }], values: { kind: 'toddler' }, onSubmit: o => { store.addDept(o.name, o.kind); } }),
  deptMerge: () => {
    const list = store.depts(); const opts = list.map(d => [String(d.id), d.name]);
    const cur = list.findIndex(d => String(d.id) === UI.dept); const a = list[cur >= 0 ? cur : 0], b = list.find(d => d.id !== a.id);
    form({ title: '두 부서 합치기', submit: '합치기', values: { a: String(a.id), b: String(b.id), name: '', kind: '' },
      intro: '<p class="help mute small">두 부서의 인원·출석·행사·예배·일정·회계·계획·문서를 새 이름의 한 부서로 옮겨요. 같은 해·항목의 예산은 더하고, 같은 주의 보고서와 연간 계획 글은 이어 붙여요. 같은 교인으로 묶인 사람은 한 명으로 합쳐요.</p><p class="small"><b>합친 뒤에는 다시 나눌 수 없어요.</b> 걱정되면 먼저 설정의 ‘내보내기’로 백업해 두세요. 교사 연결(Phone-Teacher)은 부서 이름으로 이어져서 새 이름으로 다시 초대해야 해요.</p>',
      fields: [
        { k: 'a', label: '첫 번째 부서', type: 'select', options: opts },
        { k: 'b', label: '두 번째 부서', type: 'select', options: opts },
        { k: 'name', label: '새 부서 이름 (12자까지)', req: true, ph: '예: 청소년청년부' },
        { k: 'kind', label: '새 부서의 종류', type: 'select', options: [['', '첫 번째 부서의 종류 그대로'], ...Object.entries(DEPT_KINDS)] },
        { k: 'ok', label: '합치면 되돌릴 수 없다는 것을 확인했어요', type: 'checkbox' },
      ],
      onSubmit: o => {
        if (!o.ok) throw new Error('아래 확인 칸에 표시해 주세요.');
        if (A.mode === 'account') A.snapNext = true; // 합치기 직전 상태를 서버 저장 이력에 남긴다
        const A1 = Number(o.a), B1 = Number(o.b); const r = store.mergeDepts(A1, B1, o.name, o.kind);
        if (UI.dept === String(B1)) { UI.dept = String(r.id); lsSet('ms:dept', UI.dept); }
        toast(`‘${store.dept(r.id).name}’(으)로 합쳤어요.${r.joined ? ` 두 부서에 있던 ${r.joined}명은 한 명으로 합쳤어요.` : ''}`); render();
      } });
  },
  deptRename: d => { const x = store.dept(Number(d.id)); form({ title: '부서 이름 고치기', values: { name: x.name }, fields: [{ k: 'name', label: '부서 이름 (12자까지)', req: true }], onSubmit: o => { store.renameDept(x.id, o.name); } }); },
  deptDel: async d => { const x = store.dept(Number(d.id)); if (!x || !(await ask(`‘${x.name}’ 부서를 지울까요? 기록이 없는 부서만 지워져요.`, '지우기'))) return; store.deleteDept(x.id); if (UI.dept === String(x.id)) UI.dept = 'all'; toast('부서를 지웠어요.'); render(); },
  wfilter: d => { UI.wtype = d.t || ''; render(); },
  orderOpen: d => { location.hash = '#worship/' + Number(d.id); },
  orderNew: () => {
    const starters = Object.entries(WS.STARTERS); const first = starterKeyOf(dk(workDept()));
    form({ title: '새 순서지', submit: '만들고 열기', fields: [
      { k: 'starter', label: '시작 틀', type: 'select', options: starters.map(([k, v]) => [k, v.name]), def: first, hint: '틀을 고르면 파트와 순서가 미리 채워져요. 만든 뒤 마음대로 고칠 수 있어요.' },
      { k: 'title', label: '제목', req: true }, { k: 'type', label: '구분', type: 'select', options: Object.entries(WS.SHEET_TYPES) },
      { k: 'season', label: '절기(절기 예배일 때)', type: 'select', options: [['', '해당 없음'], ...WS.SEASONS.map(x => [x, x])] },
      { k: 'dept_id', label: '부서', type: 'select', options: deptOpts(), def: workDept() }],
      values: { dept_id: workDept(), starter: first, title: WS.STARTERS[first].name, type: WS.STARTERS[first].type, season: WS.STARTERS[first].season },
      onOpen: d => { const sel = d.querySelector('[name=starter]'); let auto = true; d.querySelector('[name=title]').addEventListener('input', () => { auto = false; }); sel.onchange = () => { const t = WS.STARTERS[sel.value]; d.querySelector('[name=type]').value = t.type; d.querySelector('[name=season]').value = t.season; if (auto) d.querySelector('[name=title]').value = t.name; }; },
      onSubmit: o => { const id = store.saveOrder({ title: o.title, type: o.type, season: o.type === 'season' ? o.season : '', dept_id: Number(o.dept_id), blocks: WS.starterBlocks(o.starter) }); location.hash = '#worship/' + id; } });
  },
  orderDupList: d => { const id = store.duplicateOrder(Number(d.id)); toast('복제했어요.'); location.hash = '#worship/' + id; },
  orderDelList: async d => { const o = store.order(Number(d.id)); if (o && await ask(`‘${o.title}’ 순서지를 지울까요? 되돌릴 수 없어요.${o.service_id ? '\n연결된 예배의 순서는 그대로 남아요.' : ''}`, '삭제')) { store.deleteOrder(o.id); toast('삭제했어요.'); render(); } },
  orderDup: () => { flushWorship(); const id = store.duplicateOrder(W.sheet.id); toast('복제했어요. 복제본을 열었어요.'); location.hash = '#worship/' + id; },
  orderDel: async () => { const o = W.sheet; if (o && await ask(`‘${o.title}’ 순서지를 지울까요? 되돌릴 수 없어요.${o.service_id ? '\n연결된 예배의 순서는 그대로 남아요.' : ''}`, '삭제')) { clearTimeout(W.timer); W.timer = null; store.deleteOrder(o.id); W.sheet = null; toast('삭제했어요.'); location.hash = '#worship'; } },
  orderUnlink: () => { flushWorship(); W.sheet.service_id = null; store.saveOrder(W.sheet); drawWorship(); toast('연결을 풀었어요. 예배의 순서는 그대로 남아요.'); },
  orderCopy: async () => { const t = WS.sheetText(W.sheet); try { await navigator.clipboard.writeText(t); toast('순서를 글로 복사했어요.'); } catch { const d = modal('<div class="dlg"><h3>글로 복사</h3><textarea readonly rows="14" style="width:100%"></textarea><div class="dlg-foot"><button class="pri" data-x>닫기</button></div></div>'); $('textarea', d).value = t; $('[data-x]', d).onclick = () => d.close(); } },
  orderApply: () => {
    flushWorship(); const sh = W.sheet; if (!String(sh.title).trim()) { toast('제목을 먼저 적어 주세요.', true); return; }
    const svs = store.services(sh.dept_id).slice().sort((a, b) => a.date.localeCompare(b.date)); const t = today(); const from = svs.findIndex(x => x.date >= t); const ordered = from < 0 ? svs.reverse() : [...svs.slice(from), ...svs.slice(0, from).reverse()];
    if (!ordered.length) { toast('이 부서에 등록된 예배가 없어요. 예배 화면에서 먼저 예배를 추가하세요.', true); return; }
    const d = modal(`<div class="dlg"><h3>예배에 적용</h3><p class="help mute small">고른 예배의 순서가 이 순서지로 바뀌고, 이후 순서지를 고치면 그 예배에도 반영돼요(연결). 시작 시각은 ${esc(sh.time || '미정')}부터 계산해요.</p><label class="f">예배<select id="ap-sv">${ordered.map(x => `<option value="${x.id}"${x.id === sh.service_id ? ' selected' : ''}>${md(x.date)} ${esc(x.title)}${x.order_items && x.order_items.length ? ' (순서 있음)' : ''}</option>`).join('')}</select></label><div class="err"></div><div class="dlg-foot"><button data-x>취소</button><button class="pri" data-ok>적용</button></div></div>`);
    $('[data-x]', d).onclick = () => d.close();
    $('[data-ok]', d).onclick = async () => { const sid = Number($('#ap-sv', d).value); const sv = store.service(sid); const taken = store.orderOfService(sid);
      if (taken && taken.id !== sh.id && !(await ask(`이 예배에는 이미 ‘${taken.title}’ 순서지가 연결돼 있어요. 이 순서지로 바꿀까요?`, '바꾸기'))) return;
      if (!taken && sv.order_items && sv.order_items.length && !(await ask('이 예배에 이미 적어 둔 순서가 있어요. 이 순서지로 덮어쓸까요?', '덮어쓰기'))) return;
      try { sh.service_id = sid; store.saveOrder(sh); d.close(); toast('예배에 적용했어요.'); drawWorship(); } catch (err) { sh.service_id = null; $('.err', d).textContent = err.message; } };
  },
  newDoc: d => newDocFlow(d.key, d.ctx ? JSON.parse(d.ctx) : null),
  blankHwpx: async d => { await downloadHwpx(formByKey(d.key).name, blankBlocksOf(d.key)); },
  blankPrint: d => printBlank(d.key),
  delDoc: async d => { if (await ask('이 문서를 지울까요? 되돌릴 수 없어요.', '지우기')) { store.deleteDoc(Number(d.id)); location.hash = '#admin'; toast('지웠어요.'); } },
  saveDocAct: async d => { if (await saveDocChecked(Number(d.id), '저장했어요.')) render(); },
  refillDoc: async d => { const doc = store.doc(Number(d.id)); const cur = collectDoc(doc.id); const draft = store.formDraft(doc.form, doc.dept_id, doc.ctx || {}); let n = 0; const f = formByKey(doc.form);
    for (const x of f.fields) { const a = cur.values[x.k], b = draft[x.k]; if (x.type === 'table') { const emp = !a.some(r => r.some(c => String(c).trim())); if (emp && b.some(r => r.some(c => c))) { cur.values[x.k] = b; n++; } } else if ((x.type === 'text' || x.type === 'date' || x.type === 'area') && !String(a || '').trim() && b) { cur.values[x.k] = b; n++; } }
    guard(() => store.saveDoc(cur)); render(); toast(n ? `빈 칸 ${n}개를 기록으로 채웠어요.` : '채울 빈 칸이 없어요.'); },
  docHwpx: async d => { const cur = await saveDocChecked(Number(d.id)); if (cur) await downloadHwpx(cur.title, docBlocksOf(cur)); },
  docPrint: async d => { const cur = await saveDocChecked(Number(d.id)); if (!cur) return; render(); setTimeout(() => printNamed(cur.title), 50); },
  docRow: d => { const cur = collectDoc(Number(d.id)); const f = formByKey(cur.form); const x = f.fields.find(y => y.k === d.k); cur.values[d.k].push(x.cols.map(() => '')); guard(() => store.saveDoc(cur)); render(); },
  familyMsg: d => familyForm(Number(d.id)),
  familyNext: () => { const sv = store.upcomingService(workDept()); if (!sv) { toast('다가오는 주일예배가 없어요. 예배를 먼저 만들어 주세요.', true); return; } familyForm(sv.id); },
  briefNext: () => { const sv = store.upcomingService(workDept()); if (!sv) { toast('다가오는 주일예배가 없어요. 예배를 먼저 만들어 주세요.', true); return; } location.hash = `#brief/${sv.id}`; },
  briefCopy: async d => copyText(briefingText(store.weeklyData(Number(d.id)), churchLabel(store.service(Number(d.id)).date))),
  personInfo: d => personInfoForm(Number(d.id)),
  hoSave: () => { guard(() => store.saveHandover(workDept(), hoCollect()), '인수인계서를 저장했어요.'); render(); },
  hoFacts: () => { const d = workDept(); const out = store.handoverDraft(d); UI.hoFacts = { dept: d, out }; let n = 0; const cur = hoCollect();
    for (const f of HANDOVER_FIELDS) if (!String(cur.fields[f.k] || '').trim() && out[f.k] && out[f.k].length) { cur.fields[f.k] = out[f.k].map(x => '- ' + x).join('\n'); n++; }
    guard(() => store.saveHandover(d, cur)); render(); toast(n ? `빈 칸 ${n}개를 기록으로 채웠어요. 맞는지 확인하고 고쳐 쓰세요.` : '채울 빈 칸이 없거나 기록이 없어요. 기록에서 찾은 내용은 각 칸 위에 보여요.'); },
  hoExample: async () => { if (!(await ask('비어 있는 칸을 가상의 예시 문장으로 채울까요? 예시는 모양을 보여 주려는 것이니 우리 부서 내용으로 꼭 바꿔 쓰세요.', '예시로 채우기'))) return; const d = workDept(); const cur = hoCollect(); let n = 0;
    for (const f of HANDOVER_FIELDS) if (!String(cur.fields[f.k] || '').trim()) { cur.fields[f.k] = '(예시) ' + f.ex; n++; } guard(() => store.saveHandover(d, cur)); render(); toast(n ? `빈 칸 ${n}개를 예시로 채웠어요.` : '빈 칸이 없어요.'); },
  hoPrint: () => { guard(() => store.saveHandover(workDept(), hoCollect())); window.print(); },
  hoTxt: () => { const d = workDept(); guard(() => store.saveHandover(d, hoCollect())); download(`${store.dept(d).name} 인수인계서.txt`, '\ufeff' + hoText(), 'text/plain'); toast('글 파일을 내려받았어요. 개인정보가 들어 있으니 인수자에게만 직접 건네세요.'); },
  totpOn: () => form({ title: '2단계 인증 켜기', submit: '다음', intro: '<p class="mute small">비밀번호를 다시 확인한 뒤, 인증 앱에 등록할 키를 보여 드려요.</p>', fields: [{ k: 'pw', label: '현재 비밀번호', type: 'password', req: true }],
    onSubmit: async o => { const s = await accountApi.totpSetup(o.pw); const d = modal(`<form method="dialog" class="dlg"><h3>인증 앱에 등록하기</h3><ol class="small"><li>휴대폰에서 인증 앱을 열고 ‘키 직접 입력’(또는 ‘설정 키 입력’)을 고르세요.</li><li>계정 이름은 아무거나, 키에는 아래 글자를 넣고 ‘시간 기준’을 고르세요.</li></ol><p><code style="font-size:1.1em;letter-spacing:.08em;user-select:all">${esc(s.secret.replace(/(.{4})/g, '$1 ').trim())}</code></p><p class="small mute">이 기기에 인증 앱이 있다면 <a href="${esc(s.uri)}">앱으로 바로 등록</a>도 돼요. 이 키는 남에게 보여 주지 마세요.</p><label class="f">앱에 나온 6자리 코드<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label><div class="err"></div><div class="dlg-foot"><button type="button" data-x>취소</button><button class="pri">켜기</button></div></form>`);
      $('[data-x]', d).onclick = () => d.close(); $('form', d).onsubmit = async e => { e.preventDefault(); try { const r = await accountApi.totpEnable(e.target.elements.code.value); d.close();
        const m = modal(`<div class="dlg"><h3>복구 코드를 적어 두세요</h3><p class="small">휴대폰을 잃어버렸을 때 인증 코드 대신 쓸 수 있어요. <b>지금만 보여 드리고, 코드마다 한 번만</b> 쓸 수 있어요. 안전한 곳에 적어 두세요.</p><pre style="font-size:1.1em;user-select:all">${r.recovery.map(esc).join('\n')}</pre><div class="dlg-foot"><button class="pri" data-x>적어 두었어요</button></div></div>`); $('[data-x]', m).onclick = () => m.close(); toast('2단계 인증을 켰어요.'); render(); }
        catch (er) { $('.err', d).textContent = er.message; } }; } }),
  totpOff: () => form({ title: '2단계 인증 끄기', submit: '끄기', intro: '<p class="mute small">끄려면 비밀번호와 인증 코드(또는 복구 코드)가 모두 필요해요.</p>', fields: [{ k: 'pw', label: '현재 비밀번호', type: 'password', req: true }, { k: 'code', label: '인증 앱 6자리 코드 또는 복구 코드', req: true }],
    onSubmit: async o => { await accountApi.totpDisable(o.pw, o.code); toast('2단계 인증을 껐어요.'); render(); } }),
  pinSetup: () => form({ title: '간편 로그인 번호 만들기', submit: '만들기', intro: '<p class="mute small">이 기기에서만 쓰는 숫자 6자리를 정해요. 같은 숫자 반복(111111)이나 연속 숫자(123456)는 쓸 수 없어요. 생일·전화번호 끝자리처럼 남이 알기 쉬운 번호도 피하세요. 확인을 위해 계정 비밀번호를 한 번 더 입력해요.</p>',
    fields: [{ k: 'pw', label: '계정 비밀번호', type: 'password', req: true }, { k: 'pin', label: '새 번호 (숫자 6자리)', type: 'password', req: true }, { k: 'pin2', label: '번호 다시 입력', type: 'password', req: true }],
    onOpen: d => d.querySelectorAll('[name=pin],[name=pin2]').forEach(i => { i.inputMode = 'numeric'; i.maxLength = 6; i.autocomplete = 'off'; }),
    onSubmit: async o => { if (!/^\d{6}$/.test(o.pin)) throw new Error('번호는 숫자 6자리로 적어 주세요.'); if (o.pin !== o.pin2) throw new Error('두 번 입력한 번호가 달라요.'); await accountApi.pinSetup(o.pw, o.pin, deviceLabel()); toast('이 기기에 간편 로그인을 만들었어요. 다음 로그인부터 번호 6자리로 들어올 수 있어요.'); } }),
  pinRemove: async () => { if (!(await ask('이 기기의 간편 로그인을 해제할까요? 다음에는 비밀번호로 로그인해요.', '해제'))) return; await accountApi.pinRemove(false); toast('이 기기의 간편 로그인을 해제했어요.'); render(); },
  pinRemoveAll: async () => { if (!(await ask('모든 기기의 간편 로그인을 해제할까요? 기기를 잃어버렸을 때 쓰세요. 지금 로그인은 유지돼요.', '모두 해제'))) return; await accountApi.pinRemove(true); toast('모든 기기의 간편 로그인을 해제했어요.'); render(); },
  credClear: async () => { const c = desktopCred(); if (c) await c.clear(); else { try { localStorage.removeItem('ministry-secretary:email'); } catch { /* 무시 */ } } toast(c ? '이 컴퓨터에 저장한 로그인 정보를 지웠어요.' : '기억한 이메일을 지웠어요.'); },
  togglePlanAll: () => { UI.planAll = !UI.planAll; render(); },
  lessonShift: d => lessonPostponeOpen(Number(d.id)),
  lessonSkip: d => lessonSkipAsk(Number(d.id)),
  bulkLesson: () => bulkOpen(),
  lessonPull: d => { const n = guard(() => store.pullLesson(Number(d.id))); if (n !== undefined) toast(n ? `뒤의 공과 ${n}개를 한 주씩 당겼어요.` : '공과 쉼을 풀었어요.'); render(); },
  planSelClear: () => { UI.plansel = new Set(); render(); },
  planDelSel: async () => { const ids = [...(UI.plansel || [])]; if (ids.length && await ask(`선택한 ${ids.length}주의 공과(공과 쉼 표시 포함)를 뺄까요?\n\n예배는 지우지 않고, 뒤의 공과도 움직이지 않아요. 교재의 과는 그대로라서 ‘연간 배치’로 다시 넣을 수 있어요.`, '공과 빼기')) { const n = guard(() => store.clearServiceLessons(ids)); UI.plansel = new Set(); render(); if (n !== undefined) toast(`${n}주의 공과를 뺐어요.`); } },
  lessonClear: async d => { if (await ask('이 예배에서 공과를 뺄까요? 뒤의 공과는 움직이지 않아요.', '빼기')) { store.clearServiceLesson(Number(d.id)); render(); } },
  pdfImport: () => pdfWizard({ title: '일정·행사·예배', noun: '일정', year: true,
    columns: [{ k: 'date', label: '날짜', type: 'date' }, { k: 'title', label: '이름', type: 'text' }, { k: 'kind', label: '구분', type: 'select', options: [['event', '행사'], ['schedule', '일정(모임)'], ['service', '예배']] }],
    parse: (lines, o) => parsePlanLines(lines, o.year),
    commit: (rows, o) => { const r = store.importPlanItems(rows.map(x => ({ ...x, dept_id: o.dept, end: x.date === x.date0 ? x.end : x.date, type: guessScheduleType(x.title) }))); return `${[r.made.event && `행사 ${r.made.event}`, r.made.schedule && `일정 ${r.made.schedule}`, r.made.service && `예배 ${r.made.service}`].filter(Boolean).join(' · ') || '0'}개를 등록했어요.${r.skipped ? ` (이미 있는 ${r.skipped}개는 건너뜀)` : ''}`; } }),
  pdfEvents: () => pdfWizard({ title: '행사', noun: '행사', year: true,
    columns: [{ k: 'date', label: '시작일', type: 'date' }, { k: 'end', label: '끝나는 날', type: 'date' }, { k: 'title', label: '행사 이름', type: 'text' }],
    parse: (lines, o) => parsePlanLines(lines, o.year),
    commit: (rows, o) => { const r = store.importPlanItems(rows.map(x => ({ kind: 'event', dept_id: o.dept, title: x.title, date: x.date, end: x.end || x.date }))); return `행사 ${r.made.event}개를 등록했어요.${r.skipped ? ` (이미 있는 ${r.skipped}개는 건너뜀)` : ''}`; } }),
  pdfServices: () => pdfWizard({ title: '예배', noun: '예배', year: true,
    columns: [{ k: 'date', label: '날짜', type: 'date' }, { k: 'title', label: '예배 이름', type: 'text' }, { k: 'scripture', label: '성경 본문', type: 'text' }, { k: 'time', label: '시간', type: 'time' }],
    parse: (lines, o) => parseServiceLines(lines, o.year), tip: '성경 본문은 PDF에 적힌 장·절 표기만 옮긴 것이에요. 개역개정 본문은 직접 확인하세요.',
    commit: (rows, o) => { const r = store.importPlanItems(rows.map(x => ({ kind: 'service', dept_id: o.dept, title: x.title, date: x.date, time: x.time, scripture: x.scripture }))); return `예배 ${r.made.service}개를 등록했어요.${r.skipped ? ` (이미 있는 ${r.skipped}개는 건너뜀)` : ''}`; } }),
  pdfPeople: () => pdfWizard({ title: '명단', noun: '인원', year: false, tip: '이름·반·출생년도만 읽어요. 연락처·주소가 든 문서는 올리지 마세요. 같은 이름·부서·반·출생년도가 이미 있으면 건너뛰어요.',
    columns: [{ k: 'name', label: '이름', type: 'text' }, { k: 'kind', label: '구분', type: 'select', options: [['', '(기본)'], ['아동', '아동'], ['청소년', '청소년'], ['청년', '청년'], ['교사', '교사'], ['봉사자', '봉사자']] }, { k: 'class_name', label: '반·조', type: 'text' }, { k: 'birth_year', label: '나이·출생년도', type: 'text' }],
    parse: lines => parsePeopleLines(lines).map(r => ({ ...r, kind: r.kind === 'teacher' ? '교사' : '' })),
    commit: (rows, o) => { const plan = store.planPeopleImport(rows.map(x => ({ line: x.line, name: x.name, kind: x.kind, dept: '', class_name: x.class_name, birth_year: x.birth_year })), o.dept); if (plan.errors.length) throw new Error(`확인이 필요한 줄이 있어요: ${plan.errors.slice(0, 3).map(e => `${e.line}번째 줄 ${e.msg}`).join(' / ')}`); if (!plan.ok.length) throw new Error('모두 이미 등록된 사람이에요.'); store.addPeopleBulk(plan.ok); return `${plan.ok.length}명을 등록했어요.${plan.dup.length ? ` (이미 있는 ${plan.dup.length}명은 건너뜀)` : ''}`; } }),
  pdfBudget: () => pdfWizard({ title: '예산', noun: '예산 항목', year: true, tip: '같은 항목 이름이 이미 있으면 금액이 수정돼요. 합계 줄은 자동으로 빼요.',
    columns: [{ k: 'category', label: '항목', type: 'text' }, { k: 'amount', label: '예산액(원)', type: 'number' }],
    parse: lines => parseBudgetLines(lines).map(r => ({ ...r, warn: [...r.warn] })),
    commit: (rows, o) => { const r = store.importBudgets(o.dept, o.year, rows); return `예산 항목 ${r.added}개를 추가하고 ${r.updated}개를 수정했어요.`; } }),
  pdfTx: () => pdfWizard({ title: '거래 내역', noun: '거래', year: true, tip: '영수증 사진은 PDF에서 가져오지 않아요. 수입·지출 구분은 글자로 짐작한 것이니 꼭 확인하세요. 같은 날짜·금액·적요가 이미 있으면 건너뛰어요.',
    columns: [{ k: 'date', label: '날짜', type: 'date' }, { k: 'kind', label: '구분', type: 'select', options: [['expense', '지출'], ['income', '수입']] }, { k: 'memo', label: '적요', type: 'text' }, { k: 'amount', label: '금액(원)', type: 'number' }, { k: 'category', label: '항목', type: 'text' }],
    parse: (lines, o) => parseTxLines(lines, o.year),
    commit: (rows, o) => { const r = store.importTransactions(o.dept, rows); return `거래 ${r.made}개를 등록했어요.${r.skipped ? ` (이미 있는 ${r.skipped}개는 건너뜀)` : ''}`; } }),
  pdfAssets: () => pdfWizard({ title: '비품', noun: '비품', year: false, tip: '같은 부서·이름·장소가 이미 있으면 건너뛰어요.',
    columns: [{ k: 'name', label: '품목', type: 'text' }, { k: 'qty', label: '수량', type: 'number' }, { k: 'place', label: '장소', type: 'text' }, { k: 'category', label: '구분', type: 'select', options: ASSET_CATEGORIES.map(x => [x, x]) }],
    parse: lines => parseAssetLines(lines),
    commit: (rows, o) => { const r = store.importAssets(o.dept, rows); return `비품 ${r.made}개를 등록했어요.${r.skipped ? ` (이미 있는 ${r.skipped}개는 건너뜀)` : ''}`; } }),
  pdfThemes: () => pdfWizard({ title: '월별 교육 주제', noun: '월별 주제', year: true, tip: '체크한 달의 주제를 덮어써요. 이미 적은 주제와 다르면 ⚠️로 알려 드려요.',
    columns: [{ k: 'month', label: '달', type: 'select', options: Array.from({ length: 12 }, (_, i) => [String(i + 1), `${i + 1}월`]) }, { k: 'theme', label: '교육 주제', type: 'text' }],
    parse: (lines, o) => { const cur = store.plan(o.dept, o.year).themes || {}; return parseThemeLines(lines).map(r => ({ ...r, month: String(r.month), warn: [...r.warn, ...(cur[r.month] && cur[r.month] !== r.theme ? [`지금 적힌 주제 ‘${cur[r.month]}’을(를) 바꿔요.`] : [])] })); },
    commit: (rows, o) => { const th = {}; for (const r of rows) th[r.month] = r.theme; const n = store.importMonthThemes(o.dept, o.year, th); return `${n}개 달의 주제를 저장했어요.`; } }),  notice: d => noticeModal(d.kind, Number(d.id)),
  newVisit: () => visitForm(), editVisit: d => { closeDialogs(); visitForm(store.visit(Number(d.id))); },
  delVisit: async d => { if (await ask('이 기록을 삭제할까요? 되돌릴 수 없어요.', '삭제')) { closeDialogs(); store.deleteVisit(Number(d.id)); render(); toast('삭제했어요.'); } },
  personVisits: d => {
    const p = store.person(Number(d.id)); const list = store.visits({ personId: p.id });
    const m = modal(`<div class="dlg"><div class="row"><h3 style="margin:0">${esc(p.name)} · 심방·돌봄 기록</h3><span class="sp"></span><button class="sm" data-c>닫기</button></div>${VISIT_HINT}${list.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>날짜</th><th>방법</th><th>내용</th><th></th></tr></thead><tbody>${visitRows(list, false)}</tbody></table></div>` : '<p class="mute">아직 기록이 없어요.</p>'}<div class="dlg-foot"><button class="pri" data-add>+ 기록 추가</button></div></div>`);
    $('[data-c]', m).onclick = () => m.close(); $('[data-add]', m).onclick = () => { m.close(); visitForm({ person_id: p.id }); };
  },
  csvVisits: () => { const rows = [['날짜', '이름', '반·조', '방법', '내용', '다음 연락일'], ...store.visits({ deptId: did() }).map(v => [v.date, v.person ? v.person.name : '', v.person ? v.person.class_name : '', v.type, v.note, v.follow_up || ''])]; download(`심방기록_${today()}.csv`, toCsv(rows)); },
  bulkClear: () => { UI.psel = new Set(); render(); },
  bulkMove: () => { const ids = [...UI.psel]; if (!ids.length) return; form({ title: `${ids.length}명 이동`, intro: '<p class="help mute small">이동 후에도 과거 출석 기록은 남아요. 반·조를 비우면 지금 반·조를 그대로 둬요.</p>', values: { dept_id: workDept() }, fields: [{ k: 'dept_id', label: '새 부서', type: 'select', options: deptOpts() }, { k: 'cls', label: '새 반·조 (선택)' }], submit: '이동', onSubmit: o => { const n = store.movePeople(ids, Number(o.dept_id), o.cls); UI.psel = new Set(); toast(`${n}명을 이동했어요.`); } }); },
  bulkRetire: async () => { const ids = [...UI.psel]; if (ids.length && await ask(`선택한 ${ids.length}명을 현재 명단에서 제외합니다. 과거 출석·참가 기록은 그대로 남아요.`, '명단 제외')) { store.setPeopleStatus(ids, 'graduated'); UI.psel = new Set(); render(); toast('명단에서 제외했어요.'); } },
  newAsset: () => assetForm(), editAsset: d => assetForm(store.asset(Number(d.id))),
  delAsset: async d => { if (await ask('이 비품과 수리 내역을 삭제할까요? 되돌릴 수 없어요.', '삭제')) { store.deleteAsset(Number(d.id)); location.hash = '#assets'; toast('삭제했어요.'); } },
  newRepair: d => form({ title: '수리 내역 추가', values: { date: today() }, fields: [{ k: 'date', label: '날짜', type: 'date', req: true }, { k: 'note', label: '수리 내용', req: true, ph: '예: 케이블 교체' }, { k: 'cost', label: '수리비 (원, 선택)', type: 'number' }], onSubmit: o => store.addRepair(Number(d.id), o) }),
  delRepair: async d => { const [a, r] = d.id.split('/').map(Number); if (await ask('이 수리 기록을 삭제할까요?', '삭제')) { store.deleteRepair(a, r); render(); } },
  csvAssets: () => { const rows = [['품목', '구분', '보관 장소', '수량', '상태', '부서', '수리 횟수', '수리비 합계', '메모'], ...store.assets(did()).map(a => [a.name, a.category, a.place, a.qty, a.status, (store.dept(a.dept_id) || {}).name || '', (a.repairs || []).length, (a.repairs || []).reduce((s, r) => s + (r.cost || 0), 0), a.note])]; download(`비품목록_${today()}.csv`, toCsv(rows)); },
  newSchedule: () => scheduleForm(), editSchedule: d => scheduleForm(store.schedule(Number(d.id))),
  delSchedule: async d => { if (await ask('이 일정을 삭제할까요?', '삭제')) { store.deleteSchedule(Number(d.id)); location.hash = '#plan'; toast('삭제했어요.'); } },
  delSeries: async d => { const id = Number(d.id); const n = store.seriesCount(d.kind, id); if (await ask(`이 날짜부터 같은 반복으로 만든 ${n}개를 모두 삭제할까요?${d.kind === 'service' ? '\n해당 예배의 출석 기록도 함께 지워져요.' : ''}\n되돌릴 수 없어요.`, '삭제')) { store.deleteSeries(d.kind, id); location.hash = d.kind === 'service' ? '#services' : '#plan'; toast('삭제했어요.'); } },
  printPage: () => window.print(),
  editTodo: d => { const x = (store.get().todos || []).find(v => v.id === Number(d.id)); if (!x) return; form({ title: '할 일 수정', values: x, fields: [{ k: 'title', label: '할 일', req: true }, { k: 'date', label: '날짜', type: 'date', req: true }, { k: 'time', label: '알림 시간(선택)', type: 'time', hint: '비우면 알림 없이 목록에만 보여요.' }], onSubmit: o => { store.saveTodo({ id: x.id, ...o }); } }); },
  delTodo: d => { guard(() => store.deleteTodo(Number(d.id))); render(); },
  moveTodo: d => { guard(() => store.moveTodoToToday(Number(d.id)), '오늘로 옮겼어요.'); render(); },
  enableNotif: async () => { const r = await askNotifyPermission(); toast(r === 'granted' ? '바탕화면 알림을 켰어요.' : '알림을 켜지 않았어요. 화면 팝업으로는 계속 알려요.'); render(); },
  installGuide: data => { const d = modal(installGuideHtml(data.os)); d.querySelector('[data-close]').onclick = () => d.close(); },
  noticeHide: () => { lsSet('ms:notice', String(A.notice?.at || '')); $('#notice')?.remove(); },
  installApp: async () => { const r = await promptInstall(); if (r === 'accepted') toast('설치했어요. 바탕화면·시작 메뉴에서 ‘포네’를 열어 보세요.'); else if (r === 'unavailable') toast('이 브라우저에서는 설치 버튼을 쓸 수 없어요. 아래 설치 방법을 보세요.', true); render(); },
  reloadApp: () => location.reload(),
  checkUpdate: async () => { const v = await fetchLatestVersion(); if (!v) { toast('새 버전을 확인하지 못했어요. 인터넷 연결을 확인하세요.', true); return; } if (v !== VERSION) showUpdateBar(v); else toast(`최신 버전이에요 (${VERSION}).`); },
  settle: d => { guard(() => store.setSettled(Number(d.id), d.on === '1')); render(); },
  finishEvent: d => { const e = store.ev(Number(d.id)); if (e) guard(() => store.saveEvent({ ...e, status: 'done' }), '행사를 완료로 표시했어요.'); render(); },
  retro: d => { const e = store.ev(Number(d.id)); if (e) retroForm('행사 평가·회고', e.retro, o => store.saveRetro(e.id, o)); },
  svRetro: d => { const s = store.service(Number(d.id)); if (s) retroForm('예배 평가·회고', s.retro, o => store.saveServiceRetro(s.id, o)); },
  gotoTask: d => { const el = document.getElementById('task-' + Number(d.id)); if (!el) return; el.scrollIntoView({ block: 'center' }); const c = el.querySelector('input'); if (c) c.focus(); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1500); },
  guideFlow: d => { const e = store.ev(Number(d.id)); const g = GUIDES[d.key]; if (!e || !g) return; const mark = `[진행 순서 예시 · ${g.name}]`; if ((e.note || '').includes(mark)) { toast('이미 메모에 들어 있어요.'); return; }
    const text = `${mark}\n${g.flow.map(([t, w]) => `${t} ${w}`).join('\n')}`; guard(() => store.saveEvent({ ...e, note: e.note ? `${e.note}\n\n${text}` : text }), '행사 메모에 넣었어요. ‘수정’에서 고칠 수 있어요.'); render(); },
  guidePrep: d => { const key = GUIDES[d.key] ? d.key : 'general'; guard(() => { const n = store.applyGuidePrep(Number(d.id), guideTasks(key)); toast(n ? `준비 업무 ${n}개를 추가했어요. 아래 ‘준비할 일’에서 확인하세요.` : '이미 모두 추가되어 있어요.'); }); render(); },
  newEvent: () => eventForm(), editEvent: d => eventForm(store.ev(Number(d.id))), newService: () => serviceForm(), editService: d => serviceForm(store.service(Number(d.id))), newTx: d => txForm(d.ev ? { event_id: d.ev, dept_id: store.ev(Number(d.ev)).dept_id } : {}),
  voidTx: async d => { if (await ask('이 거래를 취소할까요? 집계에서 제외됩니다.', '거래 취소')) { store.voidTransaction(Number(d.id)); render(); toast('취소했습니다.'); } },
  newTask: d => form({ title: '준비 업무', fields: [{ k: 'title', label: '업무', req: true }, { k: 'due', label: '마감일', type: 'date' }, { k: 'assignee', label: '담당자' }], onSubmit: o => store.addTask(Number(d.id), o.title, o.due || null, o.assignee) }),
  delTask: d => { store.deleteTask(Number(d.id)); render(); },
  addPart: d => { const have = new Set(store.participants(Number(d.id)).map(p => p.person_id)); const ppl = store.people({}).filter(p => !have.has(p.id)); form({ title: '부서원 등록', fields: [{ k: 'pid', label: '사람', type: 'select', options: ppl.map(p => [p.id, `${p.display} (${store.dept(p.dept_id)?.name || '-'} ${p.class_name})`]) }, { k: 'st', label: '상태', type: 'select', options: Object.entries(PST) }], onSubmit: o => store.setParticipant(Number(d.id), Number(o.pid), o.st) }); },
  addNew: d => form({ title: '처음 온 사람 등록', intro: '<p class="mute small">인원 명단에도 함께 등록됩니다.</p>', fields: [{ k: 'name', label: '이름', req: true }, { k: 'kind', label: '구분', type: 'select', options: Object.entries(KIND) }, { k: 'cls', label: '반' }], onSubmit: o => store.addNewcomer(Number(d.id), o.name, o.kind, o.cls) }),
  delPart: async d => { const [e, p] = d.id.split('/').map(Number); if (await ask('참가 명단에서 제외할까요? (인원 명단은 그대로입니다)')) { store.removeParticipant(e, p); render(); } },
  cancelService: async d => { const id = Number(d.id); const s = store.service(id); if (!s.cancelled && !(await ask(`${md(s.date)} ${s.title}을(를) 취소할까요?\n출석 기록은 지우지 않고, 출석 통계와 할 일에서만 빠져요.`, '예배 취소'))) return; guard(() => store.setServiceCancelled(id, !s.cancelled)); render(); },
  cloneService: d => form({ title: '예배 복제', intro: '<p class="help mute small">순서·담당 정보만 복제합니다. 출석은 새 회차에서 따로 기록합니다.</p>', fields: [{ k: 'date', label: '새 날짜', type: 'date', req: true }], onSubmit: o => { const id = store.cloneService(Number(d.id), o.date); location.hash = `#service/${id}`; } }),
  toAtt: () => { const h = $('#att-sec'); if (h) { h.scrollIntoView({ block: 'start' }); } },
  attMode: d => { ONE.on = d.v === 'one'; render(); },
  attOne: d => { const id = Number(d.id), pid = Number(d.p); guard(() => store.setAttendance(id, pid, d.v === '1')); ONE.sid = id; ONE.pid = pid; ONE.advance = true; render(); },
  attNav: d => { ONE.step = Number(d.d); render(); },
  allPresent: d => { const id = Number(d.id); const s = store.service(id); store.setAttendanceBulk(id, visiblePeople(store.people({ deptId: s.dept_id }), AT).map(p => p.id), true); render(); },
  attFinish: d => attFinish(Number(d.id)),
  retrySave: () => { if (A.retryNow) A.retryNow(); },
  homeMore: d => { if (UI.more.has(d.k)) UI.more.delete(d.k); else UI.more.add(d.k); const y = window.scrollY; render(); window.scrollTo(0, y); const b = $(`[data-act=homeMore][data-k="${d.k}"]`); if (b) b.focus({ preventScroll: true }); },
  // 돌봄 목록: 그 사람의 연락 기록을 바로 연다(새가족은 그 부서의 정착 표로 간다)
  careOpen: d => { if (d.goKind === 'newcomer') { UI.dept = String(d.deptId); lsSet('ms:dept', UI.dept); location.hash = '#ministry'; return; } ACT.personVisits({ id: d.id }); },
  checkToday: () => { UI.checkDate = ''; render(); },
  checkNew: d => { UI.checkStay = true; serviceForm({ date: d.d }); },
  newPersonHere: d => { const s = store.service(Number(d.id)); form({ title: '새 사람 추가', fields: [{ k: 'name', row: 'a', label: '이름', req: true }, { k: 'kind', row: 'a', label: '구분', type: 'select', options: Object.entries(KIND) }, { k: 'cls', label: '반' }, { k: 'by', row: 'b', label: '나이(동명이인 구분)', type: 'number' }, ...personExtra()], onSubmit: o => { const pid = store.addPerson({ name: o.name, kind: o.kind, dept_id: s.dept_id, class_name: o.cls, birth_year: ageToYear(o.by), info: newPersonInfo(o) }); store.setAttendance(s.id, pid, true); } }); },
  newPerson: () => form({ title: '인원 등록', fields: [{ k: 'name', row: 'a', label: '이름', req: true }, { k: 'kind', row: 'a', label: '구분', type: 'select', options: Object.entries(KIND) }, { k: 'dept_id', row: 'a', label: '부서', type: 'select', options: deptSelect(), def: newDept() }, { k: 'cls', row: 'a', label: '반·조' }, { k: 'by', row: 'b', label: '나이', type: 'number' }, ...personExtra()], values: { dept_id: workDept() }, onSubmit: o => { store.addPerson({ name: o.name, kind: o.kind, dept_id: Number(o.dept_id), class_name: o.cls, birth_year: ageToYear(o.by), info: newPersonInfo(o) }); } }),
  movePerson: d => { const p = store.person(Number(d.id)); form({ title: `${p.name} 이동`, intro: '<p class="mute small">이동 후에도 과거 출석 기록은 남습니다.</p>', values: { dept_id: p.dept_id, cls: p.class_name }, fields: [{ k: 'dept_id', label: '새 부서', type: 'select', options: deptOpts() }, { k: 'cls', label: '새 반·조' }], onSubmit: o => store.movePerson(p.id, Number(o.dept_id), o.cls) }); },
  retire: async d => { if (await ask('현재 명단에서 제외합니다. 과거 출석·참가 기록은 그대로 남습니다.', '명단 제외')) { store.setPersonStatus(Number(d.id), 'graduated'); render(); } },
  reactivate: d => { store.setPersonStatus(Number(d.id), 'active'); render(); },
  saveReview: () => { guard(() => store.saveReview(workDept(), UI.year, $('#review').value), '총평을 저장했어요.'); render(); },
  saveNextGoal: () => { const d = workDept(); const y = UI.year + 1; guard(() => store.savePlan(d, y, $('#nextgoal').value, store.plan(d, y).themes), `${y}년 사역 목표를 저장했어요.`); render(); },
  savePlan: () => { const d = workDept(); const th = {}; $$('[data-theme]').forEach(i => { if (i.value.trim()) th[i.dataset.theme] = i.value.trim(); }); store.savePlan(d, UI.year, $('#goal').value, th); toast('저장했습니다.'); },
  editSeason: d => { const s = d.id ? store.get().seasons.find(x => x.id === Number(d.id)) : { dept_id: workDept(), year: UI.year }; form({ title: '절기 계획', values: s, fields: [{ k: 'name', label: '절기명', req: true }, { k: 'start', label: '시작일', type: 'date' }, { k: 'end', label: '종료일', type: 'date' }, { k: 'theme', label: '주제' }, { k: 'scripture', label: '성경 본문 (개역개정 · 인용 전 확인)' }, { k: 'plan', label: '예배·교육·행사 계획', type: 'textarea' }], onSubmit: o => store.saveSeason({ ...s, ...o, start: o.start || null, end: o.end || null }) }); },
  delSeason: async d => { if (await ask('이 절기 계획을 삭제할까요?', '삭제')) { store.deleteSeason(Number(d.id)); render(); } },
  editBudget: () => form({ title: '예산 항목', intro: `<p class="mute small">${UI.year}년 · ${esc(store.dept(workDept()).name)} · 같은 항목명이면 금액이 수정됩니다.</p>`, fields: [{ k: 'category', label: '항목', req: true }, { k: 'amount', label: '예산액 (원)', type: 'number', req: true }], onSubmit: o => store.saveBudget(workDept(), UI.year, o.category.trim(), Number(o.amount)) }),
  resetDemo: async () => { if (await ask('가상 데이터로 되돌립니다. 지금 입력한 내용은 사라집니다.', '초기화')) { A.snapNext = true; store.resetDemo(); render(); toast('가상 데이터로 초기화했습니다.'); } },
  guestLogin: () => location.reload(),
  startEmpty: async () => { if (await ask('비어 있는 실제 데이터로 시작합니다. 현재(가상) 데이터는 사라집니다. 먼저 ‘내보내기’로 백업할 수 있습니다.', '비우고 시작')) { A.snapNext = true; store.startEmpty(); location.hash = '#home'; render(); toast('실제 데이터로 시작합니다.'); } },
  export: () => { download(`목회비서_백업_${today()}.json`, store.exportJson(), 'application/json'); guard(() => store.markExported(), '백업 파일을 내려받았어요. 안전한 곳에 보관하세요.'); render(); },
  import: () => $('#file').click(),
  print: () => window.print(),

  // --- 도움 장치 ---
  loginPreview: () => { location.hash = '#login-preview'; },
  help: () => openHelp(), tipHide: d => { lsSet('ms:tip:' + d.k, '1'); render(); }, tipShow: d => { lsSet('ms:tip:' + d.k, '0'); render(); },
  themeTpl: () => { const n = guard(() => store.loadMonthThemes(workDept(), UI.year)); toast(n ? `비어 있던 ${n}개 달에 예시를 넣었어요. 우리 교회에 맞게 고쳐 쓰세요.` : '비어 있는 달이 없어요.'); render(); },
  seasonTpl: () => { const n = guard(() => store.loadSeasonTemplate(workDept(), UI.year)); toast(n ? `${UI.year}년 절기 ${n}개를 넣었어요. 날짜를 꼭 확인하세요.` : '이미 모두 들어 있어요.'); render(); },
  applyTpl: d => form({ title: '예시 준비 업무 추가', intro: '<p class="help mute small">이 행사의 시작일을 기준으로 마감일을 계산해 준비 업무와 준비물을 추가해요. 이미 같은 이름이 있으면 건너뛰어요.</p>', fields: [{ k: 'tpl', label: '예시 선택', type: 'select', options: Object.entries(EVENT_TEMPLATES).map(([k, t]) => [k, t.name]) }], submit: '추가',
    onSubmit: o => { const r = store.applyEventTemplate(Number(d.id), o.tpl); toast(`준비 업무 ${r.tasks}개, 준비물 ${r.supplies}개를 추가했어요.`); } }),
  // --- 삭제·수정 보강 ---
  delEvent: async d => { if (await ask('이 행사를 삭제할까요? 준비 업무와 준비물도 함께 지워져요. (참가자나 거래가 연결된 행사는 삭제되지 않아요. 그땐 상태를 ‘취소’로 바꾸세요.)', '삭제')) { if (guard(() => { store.deleteEvent(Number(d.id)); return true; }, '삭제했어요.')) location.hash = '#events'; } },
  delService: async d => { if (await ask('이 예배와 출석 기록을 삭제할까요? 되돌릴 수 없어요.', '삭제')) { store.deleteService(Number(d.id)); location.hash = '#services'; toast('삭제했어요.'); } },
  editPerson: d => { const p = store.person(Number(d.id)); form({ title: '인원 수정', values: { name: p.name, kind: p.kind, dept_id: p.dept_id, class_name: p.class_name, age: ageFromYear(p.birth_year, today()), ...(p.info || {}) }, fields: [{ k: 'name', row: 'a', label: '이름', req: true }, { k: 'kind', row: 'a', label: '구분', type: 'select', options: Object.entries(KIND) }, { k: 'dept_id', row: 'a', label: '부서', type: 'select', options: deptOpts(), hint: '부서를 바꿔도 과거 출석 기록은 남아요.' }, { k: 'class_name', row: 'a', label: '반·조' }, { k: 'age', row: 'b', label: '나이', type: 'number' }, ...personExtra(p.info)], onSubmit: o => { const info = { ...(p.info || {}), ...newPersonInfo(o) }; cleanInfo(info); store.updatePerson(p.id, { ...o, birth_year: ageToYear(o.age), dept_id: Number(o.dept_id) }); store.setPersonInfo(p.id, info); } }); },
  birthEdit: d => { const p = store.person(Number(d.id)); form({ title: `${p.name} 생일`, values: { birth: (p.info || {}).birth || '' }, fields: [BIRTH_FIELD], onSubmit: o => store.setPersonInfo(p.id, { ...(p.info || {}), birth: o.birth }) }); },
  editTx: d => { const t = store.get().transactions.find(x => x.id === Number(d.id)); if (t) txForm(t); },
  newSupply: d => form({ title: '준비물 추가', fields: [{ k: 'name', label: '준비물', req: true, ph: '예: 이름표' }], onSubmit: o => store.addSupply(Number(d.id), o.name) }),
  delSupply: d => { store.deleteSupply(Number(d.id)); render(); },
  peopleTemplate: () => { const dn = (store.dept(workDept()) || {}).name || '아동부'; download('명단_등록양식.csv', toCsv([['이름', '구분(아동/청년/교사/봉사자)', '부서(비우면 현재 선택한 부서)', '반·조', '나이', '생일(예: 2018-03-05)'], ['(예시)가온', '아동', dn, '해님반', '8', '2018-03-05'], ['(예시)나래', '아동', dn, '달님반', '10', ''], ['(예시)김교사', '교사', dn, '해님반', '', '']])); toast('양식을 내려받았어요. ‘(예시)’ 줄은 지우고 입력한 뒤 CSV로 저장하세요.'); },
  peopleImport: () => {
    let plan = null;
    const d = modal(`<div class="dlg"><h3>명단 한꺼번에 등록</h3><ol class="small"><li>‘등록 양식 내려받기’로 파일을 받아 엑셀에서 열어요.</li><li>이름·구분·반·나이·생일을 줄마다 입력하고(‘(예시)’ 줄은 지우세요) <b>CSV로 저장</b>해요.</li><li>아래에서 그 파일을 고르거나, 엑셀 표를 복사해 붙여넣으세요.</li></ol><div class="row" style="margin-bottom:8px"><button data-tpl>양식 내려받기</button></div><label class="f">파일 선택(.csv)<input type="file" accept=".csv,.txt,text/csv"></label><label class="f">또는 엑셀에서 복사해 붙여넣기<textarea data-paste rows="4" placeholder="김민준&#9;아동&#9;아동부&#9;1반&#9;9&#9;2017-03-05&#10;남궁하늘&#9;교사&#9;아동부&#9;1반"></textarea><span class="mute small">열 순서: 이름 · 구분 · 부서 · 반·조 · 나이 · 생일. 나이와 생일은 비워도 돼요.</span></label><div data-prev></div><p class="mute small">연락처·주소 같은 민감한 정보는 넣지 마세요. 같은 이름·부서·반·나이가 이미 있으면 건너뜁니다.</p><div class="dlg-foot"><button data-x>닫기</button><button data-check>내용 확인</button><button class="pri" data-run disabled>등록하기</button></div></div>`);
    $('[data-x]', d).onclick = () => d.close(); $('[data-tpl]', d).onclick = () => ACT.peopleTemplate();
    $('[data-check]', d).onclick = async () => {
      const prev = $('[data-prev]', d); const run = $('[data-run]', d); run.disabled = true; plan = null;
      try {
        const f = $('input[type=file]', d).files[0]; const text = f ? decodeText(await f.arrayBuffer()) : $('[data-paste]', d).value;
        if (!text.trim()) throw new Error('파일을 고르거나 표를 붙여넣어 주세요.');
        let rows = parseTable(text).map((r, i) => ({ r, line: i + 1 })); if (rows.length && /이름/.test(rows[0].r[0] || '')) rows = rows.slice(1);
        rows = rows.filter(x => !/^\(예시\)/.test((x.r[0] || '').trim())).map(({ r, line }) => ({ line, name: r[0], kind: r[1], dept: r[2], class_name: r[3], birth_year: r[4], birth: r[5] }));
        if (!rows.length) throw new Error('등록할 줄이 없어요. 양식의 ‘(예시)’ 줄만 있는지 확인하세요.');
        plan = store.planPeopleImport(rows, workDept());
        prev.innerHTML = `<div class="callout ${plan.errors.length ? 'warn' : ''}" style="margin:8px 0"><div class="sp"><b>등록 ${plan.ok.length}명</b> · 중복 건너뜀 ${plan.dup.length}명 · 확인 필요 ${plan.errors.length}줄</div></div>${plan.errors.length ? `<ul class="small">${plan.errors.slice(0, 8).map(e => `<li>${e.line}번째 줄: ${esc(e.msg)}</li>`).join('')}${plan.errors.length > 8 ? `<li>…외 ${plan.errors.length - 8}줄</li>` : ''}</ul><p class="help mute small">확인이 필요한 줄은 등록되지 않아요. 파일을 고쳐서 다시 올리거나, 등록 가능한 사람만 먼저 등록하세요.</p>` : ''}${plan.ok.length ? `<div class="tablewrap"><table class="t"><thead><tr><th>이름</th><th>구분</th><th>부서</th><th>반·조</th><th>나이</th></tr></thead><tbody>${plan.ok.slice(0, 8).map(p => `<tr><td>${esc(p.name)}</td><td>${KIND[p.kind]}</td><td>${esc((store.dept(p.dept_id) || {}).name || '')}</td><td>${esc(p.class_name)}</td><td>${ageFromYear(p.birth_year, today())}</td></tr>`).join('')}</tbody></table></div>${plan.ok.length > 8 ? `<p class="mute small">…외 ${plan.ok.length - 8}명</p>` : ''}` : ''}`;
        run.disabled = !plan.ok.length;
      } catch (e) { prev.innerHTML = `<div class="callout warn" style="margin:8px 0">${esc(e.message)}</div>`; }
    };
    $('[data-run]', d).onclick = () => { if (!plan || !plan.ok.length) return; const n = guard(() => store.addPeopleBulk(plan.ok), `${plan.ok.length}명을 등록했어요.`); if (n) { d.close(); render(); } };
  },
  viewReceipt: d => { const t = store.get().transactions.find(x => x.id === Number(d.id)); if (!t || !t.receipt) return; const src = RCP.src(t.receipt); const dl = modal(`<div class="dlg"><div class="row"><h3 style="margin:0">영수증 · ${esc(t.date)} ${esc(t.memo || t.category)}</h3><span class="sp"></span><button class="sm" data-c>닫기</button></div>${src ? `<img class="rc-img" src="${esc(src)}" alt="영수증 사진">` : '<p class="mute">사진을 찾을 수 없어요. 다른 브라우저에서 올린 사진이거나 삭제된 사진일 수 있어요.</p>'}<p class="mute small">${won(t.amount)}</p></div>`); $('[data-c]', dl).onclick = () => dl.close(); },
  csvAtt: () => { const M = store.attendanceMatrix(workDept(), { last: 8 }); const rows = [['이름', '반', ...M.services.map(s => s.date), '출석', '출석률'], ...M.rows.map(r => [r.person.name, r.person.class_name, ...r.cells.map(c => (c === 1 ? '○' : c === 0 ? '×' : '')), r.present, r.rate === null ? '' : r.rate + '%'])]; download(`출석부_${store.dept(workDept()).name}_${today()}.csv`, toCsv(rows)); },
  csvRoster: async () => { const full = await ask('연락처·주소·보호자 같은 상세 정보도 넣을까요?\n\n넣으면 파일에 개인정보가 들어가요. 필요한 사람에게만 주고, 다 쓴 파일은 지우세요.', '상세 정보 포함'); const F = INFO_FIELDS.filter(f => !f.sensitive);
    const rows = [['이름', '구분', '부서', '반·조', '나이', '상태', ...(full ? F.map(f => f.label) : [])], ...store.people({ deptId: did(), status: UI.pstatus || 'active' }).map(p => [p.name, KIND[p.kind], (store.dept(p.dept_id) || {}).name || '', p.class_name, ageFromYear(p.birth_year, today()), p.status, ...(full ? F.map(f => (p.info || {})[f.k] || '') : [])])]; download(`명단_${today()}.csv`, toCsv(rows)); },
  csvTx: () => { const rows = [['날짜', '부서', '구분', '항목', '적요', '행사', '금액', '영수증'],...store.transactions({ deptId: did(), year: UI.year, month: UI.mmonth || undefined }).filter(t => !UI.txkind || t.kind === UI.txkind).map(t => [t.date, (store.dept(t.dept_id) || {}).name, t.kind === 'income' ? '수입' : '지출', t.category, t.memo, (store.ev(t.event_id) || {}).title || '', t.amount, t.receipt ? '있음' : ''])]; download(`거래내역_${UI.year}_${today()}.csv`, toCsv(rows)); },
  // --- 계정 ---
  logout: async () => { if (AUTH_BUSY() && A.settle && !(await A.settle())) return toast('아직 서버에 저장하지 못했어요. 연결을 확인한 뒤 다시 눌러 주세요.', true);
    if (A.status === 'failed' && !(await ask('아직 서버에 저장하지 못한 변경이 있어요. 이 기기에 임시로 남겨 두고 로그아웃할까요? 다음에 같은 계정으로 로그인하면 되살려요.', '로그아웃'))) return;
    A.clearOffline(); await accountApi.logout().catch(() => {}); location.reload(); },
  logoutAll: async () => { if (AUTH_BUSY() && A.settle && !(await A.settle())) return toast('아직 서버에 저장하지 못했어요. 연결을 확인한 뒤 다시 눌러 주세요.', true); if (!(await ask('이 기기를 포함해 모든 기기에서 로그아웃합니다. 기기를 잃어버렸거나 남이 내 계정을 썼을 수 있을 때 사용하세요. 저장된 데이터는 지워지지 않아요.', '모두 로그아웃'))) return; A.clearOffline(); await accountApi.logoutAll().catch(e => { throw e; }); location.reload(); },
  changePw: () => form({ title: '비밀번호 변경', intro: '<p class="mute small">변경하면 다른 기기는 모두 로그아웃돼요.</p>', fields: [{ k: 'cur', label: '현재 비밀번호', type: 'password', req: true }, { k: 'nxt', label: '새 비밀번호 (10자 이상)', type: 'password', req: true }], onSubmit: async o => { try { await accountApi.changePassword(o.cur, o.nxt); toast('비밀번호를 바꿨어요.'); } catch (e) { throw e; } } }),
  deleteAcct: async () => { if (!(await ask('계정과 서버에 저장된 내 데이터가 모두 삭제돼요. 되돌릴 수 없어요. 먼저 ‘내보내기’로 백업하셨나요?', '계속'))) return; form({ title: '계정 삭제 확인', intro: '<p class="mute small">비밀번호를 입력하면 계정이 삭제돼요.</p>', fields: [{ k: 'pw', label: '비밀번호', type: 'password', req: true }], submit: '계정 삭제', onSubmit: async o => { await (A.clearOffline(), accountApi.deleteAccount(o.pw)); location.reload(); } }); },
};
Object.assign(ACT, sermonUI().actions, portal().actions, {
  themeUse: d => { setTheme(d.id); render(); },
  svPick: () => { UI.svPick = !UI.svPick; UI.svSel = new Set(); render(); },
  svDelSel: () => delServices([...UI.svSel]),
  svDelAll: () => delServices(UI.svList || []),
});
document.addEventListener('click', e => {
  const t = e.target; let el;
  if ((el = t.closest('[data-act]')) && ACT[el.dataset.act]) { e.preventDefault(); Promise.resolve(ACT[el.dataset.act](el.dataset)).catch(err => toast(err.message, true)); return; }
  if ((el = t.closest('[data-open]'))) { const [ty, id] = el.dataset.open.split('/'); location.hash = `#${ty}/${id}`; return; }
  if ((el = t.closest('[data-day]'))) { openDay(el.dataset.day); return; }
  if ((el = t.closest('[data-go]'))) { location.hash = el.dataset.go; render(); return; }
  if ((el = t.closest('[data-dept]'))) { UI.dept = el.dataset.dept; try { localStorage.setItem('ms:dept', UI.dept); } catch { /* 무시 */ } render(); return; }
  if ((el = t.closest('[data-ptab]'))) { UI.planTab = el.dataset.ptab; render(); return; }
  if ((el = t.closest('[data-pptab]'))) { UI.peopleTab = el.dataset.pptab; UI.ppTouched = true; render(); return; }
  if ((el = t.closest('[data-month]'))) { UI.month = el.dataset.month; render(); return; }
  if ((el = t.closest('[data-evview]'))) { UI.evView = el.dataset.evview === 'tl' ? 'tl' : 'list'; render(); return; }
  if ((el = t.closest('[data-evtl]'))) { UI.evTl = UI.evTl === Number(el.dataset.evtl) ? 0 : Number(el.dataset.evtl); render(); return; }
  if ((el = t.closest('[data-evflt]'))) { UI.evFilter = el.dataset.evflt; render(); return; }
  if ((el = t.closest('[data-guidepick]'))) { if (GUIDES[el.dataset.guidepick]) { UI.guide = el.dataset.guidepick; if (location.hash !== '#guides') location.hash = '#guides'; else render(); } return; }
  if ((el = t.closest('[data-cyear]'))) { UI.cYear = Number(el.dataset.cyear); render(); return; }
  if ((el = t.closest('[data-cls]'))) { AT.cls = el.dataset.cls; render(); return; }
  if ((el = t.closest('[data-txkind]'))) { UI.txkind = el.dataset.txkind; render(); return; }
  if (t.closest('#menu-btn') || t.closest('#more-btn') || t.closest('#scrim')) document.body.classList.toggle('nav-open');
});
document.addEventListener('click', e => { document.querySelectorAll('details.addmenu[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.menu button')) d.open = false; }); });
document.addEventListener('input', e => { const t = e.target; if (t.matches && t.matches('[data-attq]')) { AT.q = t.value; paintAttSearch(); } if (t.matches && t.matches('[data-pq]')) { UI.pq = t.value; filterRoster(); } });
// 명단 이름 찾기: 다시 그리지 않고 줄만 거른다(입력 위치 유지)
function filterRoster() { const q = String(UI.pq || '').trim().toLowerCase(); let n = 0; $$('#main tbody tr[data-name]').forEach(r => { r.hidden = !!q && !r.dataset.name.toLowerCase().includes(q); if (!r.hidden) n++; }); const el = $('#pq-count'); if (el) el.textContent = q ? `${n}명 찾음` : ''; }
document.addEventListener('change', e => { const t = e.target; if (t.matches && t.matches('[data-checkdate]') && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) { UI.checkDate = t.value === today() ? '' : t.value; UI.checkStay = true; render(); } });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-offline]')) {
    const ls = window.localStorage; if (t.checked) { setOfflineEnabled(ls, true); A.mirrorNow && A.mirrorNow(); toast('이 기기에서 오프라인 사용을 켰어요. 복사본을 만들었어요.'); } else { setOfflineEnabled(ls, false); toast('오프라인 사용을 껐어요. 이 기기의 복사본을 지웠어요.'); } render();
  }
  else if (t.matches('[data-year]')) { UI.year = Number(t.value); render(); }
  else if (t.matches('[data-task]')) { guard(() => store.setTaskStatus(Number(t.dataset.task), t.checked ? 'done' : 'todo')); render(); }
  else if (t.matches('[data-guidesel]')) { if (GUIDES[t.value]) { UI.evGuide = { id: Number(t.dataset.guidesel), key: t.value }; render(); } }
  else if (t.matches('[data-svsel], [data-svall]')) { if (t.matches('[data-svall]')) { UI.svSel = new Set(t.checked ? UI.svList : []); $$('[data-svsel]').forEach(c => { c.checked = t.checked; }); } else { if (t.checked) UI.svSel.add(Number(t.dataset.svsel)); else UI.svSel.delete(Number(t.dataset.svsel)); $('[data-svall]').checked = UI.svSel.size === UI.svList.length; } $('#svcount').textContent = `${UI.svSel.size}개 선택`; }
  else if (t.matches('[data-evstatus]')) { const ev = store.ev(Number(t.dataset.evstatus)); guard(() => store.saveEvent({ ...ev, status: t.value }), '저장했습니다.'); render(); }
  else if (t.matches('[data-pstat]')) { const [a, b] = t.dataset.pstat.split('/').map(Number); guard(() => store.setParticipant(a, b, t.value)); render(); }
  else if (t.matches('[data-att]')) { const [a, b] = t.dataset.att.split('/').map(Number); guard(() => store.setAttendance(a, b, t.checked)); t.closest('label').classList.toggle('on', t.checked); paintGroupCounts(); const c = store.attendanceCount(a); const h = $('#main h2 .tag.ok'); if (h) { h.textContent = `출석 ${c.present}명`; h.nextElementSibling.textContent = `기록 ${c.recorded}명`; } const f = $('#attfoot'); if (f) f.innerHTML = attFootHtml(store.service(a)); }
  else if (t.matches('[data-supply]')) { guard(() => store.toggleSupply(Number(t.dataset.supply), t.checked)); render(); }
  else if (t.matches('[data-calsvc]')) { UI.calSvc = t.checked; render(); }
  else if (t.matches('[data-calles]')) { UI.calLes = t.checked; render(); }
  else if (t.matches('[data-pmask]')) { UI.pmask = t.checked; render(); }
  else if (t.matches('[data-plansel]')) { const id = Number(t.dataset.plansel); UI.plansel = new Set(UI.plansel || []); if (t.checked) UI.plansel.add(id); else UI.plansel.delete(id); render(); }
  else if (t.matches('[data-plansall]')) { UI.plansel = t.checked ? new Set(store.lessonPlan(workDept(), today(), `${Number(today().slice(0, 4)) + 1}-12-31`).map(x => x.id)) : new Set(); render(); }
  else if (t.matches('[data-psel]')) { const id = Number(t.dataset.psel); if (t.checked) UI.psel.add(id); else UI.psel.delete(id); render(); }
  else if (t.matches('[data-pselall]')) { UI.psel = t.checked ? new Set(store.people({ deptId: did(), status: UI.pstatus || 'active' }).map(p => p.id)) : new Set(); render(); }
  else if (t.matches('[data-afilter]')) { UI.asset[t.dataset.afilter] = t.value; render(); }
  else if (t.matches('[data-repmonth]')) { if (/^\d{4}-\d{2}$/.test(t.value)) { UI.rep.month = t.value; render(); } }
  else if (t.matches('[data-repimg]')) { UI.rep.rc = t.checked; render(); }
  else if (t.matches('[data-pstatus]')) { UI.pstatus = t.value; render(); }
  else if (t.matches('[data-mmonth]')) { UI.mmonth = t.value; render(); }
  else if (t.id === 'file') { const f = t.files[0]; if (!f) return; f.text().then(async txt => { if (await ask('현재 데이터를 이 파일의 내용으로 바꿉니다. 계속할까요?', '가져오기')) { guard(() => { A.snapNext = true; store.importJson(txt); render(); }, '가져왔습니다.'); } t.value = ''; }); }
});
if (store.loadFailure()) showRecovery(); else render(); // 저장된 데이터를 읽지 못했으면 덮어쓰지 않고 복구 화면부터
try { localStorage.setItem('ms:splash', '1'); } catch { /* */ } // 앱에 들어왔으니 다음에 열 때는 로딩 화면을 보여 준다
// 시작(로딩) 화면: 로고 등장(약 1.2초)이 보이면 바로 걷는다. 전체가 약 2초 안에 끝나게(데이터가 늦으면 그때 걷는다).
{ const sp = document.getElementById('splash'); if (sp) { const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; setTimeout(() => { sp.classList.add('done'); setTimeout(() => sp.remove(), 350); }, Math.max(0, (still ? 300 : 1300) - performance.now())); } }
if (A.pendingNote) toast(A.pendingNote);
if (A.pendingConflict) pendingConflictDialog();
TEACH.start(); // 교사가 보낸 기록을 받아 반영하고 반 자료를 올린다
COMM.startBadge(); // 로그인 모드에서 새 글·댓글 수를 메뉴에 표시(3분마다·창으로 돌아올 때 확인)
