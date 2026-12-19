// ‘전체’ 모드의 화면(MB12.38): 전체 사역 현황, 통합 업무·일정·출석 통계·회계·사역 관리·주간 보고, 부서 필터.
// 계산은 js/overview.js, 여기서는 그리기와 이 화면들의 동작만 맡는다.
import { evCls } from './theme.js';
import * as OV from './overview.js';
import { addDays } from './dashboard.js';
import { churchLabel, churchInfo, GUIDE_STEPS } from './templates.js';
import { toCsv } from './csv.js';
import { searchAll, SEARCH_MAX } from './search.js';

export function makeOverview(ctx) {
  const { store, UI, esc, md, dow, pad, won, today, did, dk, page, deptTag, yearSel, render, copyText, download, lineChart, txTable, parts, ACT, toast, ask } = ctx;
  UI.dweek = UI.dweek || 'auto'; UI.open = UI.open || new Set(); UI.gq = UI.gq || '';
  const scope = () => (did() ? new Set([did()]) : UI.flt);
  UI.flt = UI.flt || new Set(); UI.calTypes = UI.calTypes || new Set(); UI.calMode = UI.calMode || 'month';
  UI.work = UI.work || { cat: '', sort: 'level' }; UI.att = UI.att || { kind: 'year', from: '', to: '' }; UI.mper = UI.mper || 'all';

  const isAll = () => !did();
  const inScope = id => !isAll() || !UI.flt.size || UI.flt.has(id);
  const nameOf = id => (id === 0 ? '교회 공통' : (store.dept(id) || {}).name || '');
  const num = v => (v === null || v === undefined ? '<span class="nodata">기록 없음</span>' : v);
  const rateText = r => (r === null ? '<span class="nodata">기록 없음</span>' : `${r}%`);
  const meter = (r, over) => (r === null ? '' : `<span class="meter ${over ? 'over' : ''}" aria-hidden="true"><i style="width:${Math.min(100, r)}%"></i></span>`);
  const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

  // 부서 필터(전체 모드의 모든 목록이 같이 쓴다). 아무것도 고르지 않으면 모든 부서
  function filterBar({ common = false } = {}) {
    if (!isAll()) return '';
    const chip = (v, label, on) => `<button type="button" class="chip dk-${v === '' ? 'all' : dk(v)} ${on ? 'on' : ''}" data-act="flt" data-id="${v}" aria-pressed="${on}">${esc(label)}</button>`;
    return `<div class="deptflt noprint" role="group" aria-label="부서 필터(여러 개 선택)">${chip('', '모든 부서', !UI.flt.size)}${store.depts().map(d => chip(d.id, d.name, UI.flt.has(d.id))).join('')}${common ? chip(0, '교회 공통', UI.flt.has(0)) : ''}</div>`;
  }

  // 일정·출석·회계는 왼쪽 메뉴에 있으므로, 여기에는 ‘전체’에만 있는 화면만 둔다
  const TABS = [['home', '현황'], ['allwork', '통합 업무'], ['weekrep', '주간 보고'], ['dups', '중복 확인']];
  const tabs = on => (isAll() ? `<nav class="tabs ovtabs noprint" aria-label="전체 사역">${TABS.map(([v, l]) => `<a data-act="ovGo" data-to="${v}" class="${v === on ? 'on' : ''}">${l}</a>`).join('')}</nav>` : '');

  const workRow = w => {
    const lv = [, ['bad', '지남'], ['bad', '오늘'], ['warn', '곧'], ['', '확인']][w.level];
    const inner = `<span class="tag ${lv[0]}">${lv[1]}</span><span class="sp"><b>${esc(w.title)}</b><small>${esc(OV.WORK_CATS.find(c => c[0] === w.cat)[1])}${w.detail ? ' · ' + esc(w.detail) : ''}</small></span>${w.date ? `<span class="wd">${esc(md(w.date))}</span>` : ''}${deptTag(w.deptId)}`;
    return w.href ? `<a class="workrow" href="${w.href}">${inner}</a>` : `<button type="button" class="workrow" data-act="careOpen" data-id="${w.person}" data-go-kind="${w.go}" data-dept-id="${w.deptId}">${inner}</button>`;
  };

  // ① 전체 사역 현황
  const STATE = { none: ['', '예배 없음'], upcoming: ['', '예배 전'], unrecorded: ['bad', '기록 없음'], partial: ['warn', '일부 미기록'], done: ['ok', '기록 완료'] };
  function dashboard() {
    const t = today(); const W = OV.dashWeek(store, UI.dweek, t); const rows = OV.deptRows(store, t, W.from); const s = OV.summary(store, t, rows); const work = OV.workItems(store, t).filter(w => w.level <= 3);
    const range = `${md(W.from)} ~ ${md(W.to)}`;
    const stat = (to, k, v, sub) => `<button type="button" data-act="ovGo" data-to="${to}"><span class="k">${k}</span><span class="v">${v}</span><span class="s">${sub}</span></button>`;
    const strip = `<div class="ovsum"><div class="ovstrip" role="group" aria-label="전체 요약">
      ${stat('people', `${W.label} 출석`, s.attendance ? `${s.attendance.present}명` : '<span class="nodata">기록 없음</span>', s.attendance ? `${s.attendance.unrecorded ? `<b class="warnt">미기록 ${s.attendance.unrecorded}명</b> · ` : ''}출석률 ${s.attendance.rate}%(기록자 기준)${s.pending ? ' · <b class="warnt">잠정 집계</b>' : ''} · 기록 완료 ${s.completion}%` : esc(range))}
      ${stat('allwork', '확인이 필요한 사역', `${s.check}건`, '지남·오늘·곧')}
      ${stat('tasks', '미완료 업무', `${s.tasks}건`, '행사 준비 업무')}
      ${stat('events', '진행 중·예정 행사', `${s.events}건`, '끝나지 않은 행사')}
      ${stat('roster', '전체 실인원', `${s.unique}명`, `부서 소속 ${s.registered}건${s.away ? ` · 장기 부재 ${s.away}` : ''}`)}
      ${stat('depts', '운영 중인 부서', `${s.depts}개`, '부서 관리')}</div>
      ${s.suspects ? `<p class="basis noprint">같은 사람일 수 있는 기록 ${s.suspects}건이 있어요. <button type="button" class="sm" data-act="ovGo" data-to="dups">확인하기</button></p>` : ''}</div>`;
    const cell = (label, html, cls = '') => `<td data-l="${label}" class="${cls}">${html}</td>`;
    const body = rows.map(r => { const a = r.att; const st = STATE[a.state]; const open = UI.open.has(r.dept.id); return `<tr class="dk-${dk(r.dept.id)} ${open ? 'open' : ''}">
      <th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.dept.id}">${esc(r.dept.name)}</button><span class="msum">${a.recorded ? `출석 ${a.present}/${a.enrolled}${a.unrecorded ? ` · 미기록 ${a.unrecorded}` : ''} ` : ''}<span class="tag ${st[0]}">${a.state === 'partial' ? '기록 중' : st[1]}</span></span><button type="button" class="sm fold" data-act="ovFold" data-id="${r.dept.id}" aria-expanded="${open}" aria-label="${esc(r.dept.name)} 자세히 보기">${open ? '접기' : '펼치기'}</button></th>
      ${cell('재적', a.state === 'none' ? `${r.people}명` : `${a.enrolled}명${a.estimated ? '<small>추정</small>' : ''}`, 'num')}
      ${cell('출석', a.recorded ? `${a.present}/${a.enrolled}명<small>결석 ${a.absent}${a.unrecorded ? ` · <b class="warnt">${a.per.length > 1 ? '빠진 예배 있는 ' + a.unrecorded + '명' : '미기록 ' + a.unrecorded}</b>` : ' · 미기록 0'}</small>` : '<span class="nodata">–</span>', 'num')}
      ${cell('출석률', `${rateText(a.rate)}${meter(a.rate)}${a.rate !== null ? `<small>${a.unrecorded ? '기록한 ' + a.recorded + '명 기준' : '기록자 기준'}<br>재적 대비 ${a.ofEnrolled}%${a.state === 'partial' ? ' <span class="tag warn">잠정</span>' : ''}</small>` : ''}`, 'num')}
      ${cell('기록 완료', `<span class="tag ${st[0]}">${a.state === 'partial' ? '기록 중' : st[1]}</span>${a.completion === null ? '' : `<small>${a.completion}%</small>`}${a.per.length > 1 ? `<ul class="svst">${a.per.map(p => `<li><a href="#att/${p.id}">${esc(md(p.date))} ${esc(p.title)}</a> ${p.recorded >= p.enrolled ? '<b class="ok">완료</b>' : `<b class="warnt">${p.enrolled - p.recorded}명 남음</b>`}</li>`).join('')}</ul>` : ''}${a.openSvc ? (p => `<a class="sm recgo noprint" href="#att/${p.id}">${esc(md(p.date))} ${esc(p.title)} 출석 이어서 기록</a>`)(a.per.find(x => x.id === a.openSvc)) : ''}`)}
      ${cell('전주 대비', r.delta === null ? '<span class="nodata">비교 없음</span>' : `<span class="${r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : ''}">${r.delta > 0 ? '▲ ' + r.delta : r.delta < 0 ? '▼ ' + -r.delta : '변화 없음'}</span>`, 'num')}
      ${cell('다음 예배', r.next ? `${esc(md(r.next.date))}<small>${esc(r.next.title)}</small>` : '<span class="nodata">미등록</span>')}
      ${cell('행사·업무', `${r.events} · ${r.tasks}`, 'num')}
      ${cell('확인할 사항', r.check ? `<span class="tag warn">${r.check}건</span><small>${esc(r.checkNote)}</small>` : '<span class="mute">없음</span>')}
      <td class="mgo"><button type="button" class="sm" data-act="ovDept" data-id="${r.dept.id}">${esc(r.dept.name)} 홈 열기</button></td></tr>`; }).join('');
    const todays = store.services().filter(x => x.date === t).sort((a, b) => String(a.time).localeCompare(String(b.time)));
    const S0 = store.get(); const prog = store.guideProgress(); const nextStep = GUIDE_STEPS.find(s => !prog[s.key]);
    const fresh = nextStep && !S0.demo && !S0.people.length && !GUIDE_STEPS.some(s => prog[s.key]) ? `<details class="guide fresh noprint" open><summary>처음 시작하기 0/${GUIDE_STEPS.length}</summary><div class="gstep"><div class="sp"><b>${esc(nextStep.title)}</b><br><span class="mute small">${esc(nextStep.hint)}</span></div><button class="pri" data-go="${nextStep.go}">${esc(nextStep.btn)}</button></div></details>` : ''; // 새 사용자에게 0으로 가득한 표 대신 다음 행동을 먼저 보여 준다
    page('', '전체 사역 현황', `${md(t)} · ${churchLabel(t)}`, `${tabs('home')}${fresh}<div class="ovhome">${strip}
      <section class="lst ovdepts"><header class="lh"><h2>부서별 현황</h2><span class="seg noprint" role="group" aria-label="집계 주">${[['this', '이번 주'], ['last', '지난주']].map(([k, l]) => `<button type="button" class="sm ${W.kind === k ? 'on' : ''}" data-act="dashWeek" data-k="${k}" aria-pressed="${W.kind === k}">${l}</button>`).join('')}</span><a data-act="ovGo" data-to="people">출석 통계</a></header>
        <p class="basis">집계: <b>${W.label}</b> ${esc(range)} 정기예배${W.auto && W.kind === 'last' ? ' (이번 주 기록이 아직 없어 지난주를 보여요)' : ''}${s.pending ? ` · 기록이 덜 된 부서 ${s.pending}곳` : ''}</p>
        <div class="tablewrap"><table class="t depttable"><thead><tr><th>부서</th><th class="num">재적</th><th class="num">출석</th><th class="num">출석률</th><th>기록 완료</th><th class="num">전주 대비</th><th>다음 예배</th><th class="num">행사·업무</th><th>확인할 사항</th><th class="mgo"></th></tr></thead><tbody>${body}</tbody></table></div>
        <p class="fine">출석률 = 출석 ÷ 기록한 인원(미기록은 빼고 계산해요). 기록 완료율 = 예배마다 기록한 인원을 더한 값 ÷ 예배마다의 재적. 재적 대비 = 출석 ÷ 재적. 미기록이 남아 있으면 ‘잠정’이에요. ‘추정’은 예배 당시 명단이 남아 있지 않아 지금 명단으로 센 값이에요.</p></section>
      <div class="dash ovnow"><div class="dcol">
        <section class="lst"><header class="lh"><h2>오늘의 예배와 출석</h2>${todays.length ? `<span class="n">${todays.length}</span>` : ''}<a data-go="#services">예배 보기</a></header>${parts().serviceRows(todays, store.services())}</section>
        ${parts().todoSection()}
      </div><div class="dcol">
        ${searchBox()}
        <section class="lst"><header class="lh"><h2>확인이 필요한 사역</h2>${work.length ? `<span class="n">${work.length}</span>` : ''}<a data-act="ovGo" data-to="allwork">모두 보기</a></header>${work.slice(0, 6).map(workRow).join('') || '<p class="blank">지금 확인할 사역이 없어요.</p>'}${work.length > 6 ? `<button type="button" class="morebtn noprint" data-act="ovGo" data-to="allwork">나머지 ${work.length - 6}건 보기</button>` : ''}</section>
      </div></div></div>`,
      '<button class="pri" data-go="#checkin">출석 체크</button><button data-go="#search">검색</button><details class="more addmenu"><summary>새로 만들기</summary><div class="menu"><button data-act="newEvent">행사</button><button data-act="newService">예배</button><button data-act="newSchedule">일정</button><button data-act="newTx">지출 등록</button></div></details>');
  }

  // ② 통합 업무
  function allwork() {
    const order = store.depts().map(d => d.id);
    const base = OV.workItems(store, today()).filter(w => (did() ? w.deptId === did() : inScope(w.deptId)));
    const list = OV.sortWork(base.filter(w => !UI.work.cat || w.cat === UI.work.cat), UI.work.sort, order);
    page('', isAll() ? '통합 업무' : '확인이 필요한 업무', `${list.length}건`, `${tabs('allwork')}${filterBar()}
      <div class="row noprint ovbar"><label>종류<select data-ov="workcat"><option value="">모든 종류 (${base.length})</option>${OV.WORK_CATS.map(([k, l]) => `<option value="${k}"${UI.work.cat === k ? ' selected' : ''}>${l} (${base.filter(w => w.cat === k).length})</option>`).join('')}</select></label>
      <label>정렬<select data-ov="worksort">${[['level', '긴급도'], ['date', '날짜'], ['dept', '부서']].map(([k, l]) => `<option value="${k}"${UI.work.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <section class="lst">${list.map(workRow).join('') || '<p class="blank">이 조건에 맞는 업무가 없어요.</p>'}</section>
      <p class="fine">기한 지난·오늘 마감 업무, 7일 안의 준비 덜 된 예배, 30일 안의 행사, 장기 부재, 다음 단계가 남은 새가족, 7일 안의 돌봄 연락을 모아요.</p>`);
  }

  const pairRow = (x, bad) => `<button type="button" class="workrow" data-act="calDay" data-d="${x.d}"><span class="tag ${bad ? 'warn' : ''}">${bad ? '조정' : '동시'}</span><span class="sp"><b>${esc(md(x.d))} ${esc(x.why.join(' · '))}</b><small>${[x.a, x.b].map(i => esc(`${i.time ? i.time + ' ' : ''}${i.title}(${nameOf(i.dept_id)})`)).join(' ↔ ')}</small></span></button>`;
  // ③ 통합 일정
  function calendar() {
    const t = today(); const week = UI.calMode === 'week'; const [y, m] = UI.month.split('-').map(Number); const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    UI.calDay = UI.calDay || t;
    const from = week ? OV.weekStart(UI.calDay) : `${UI.month}-01`; const to = week ? addDays(from, 6) : `${UI.month}-${pad(dim)}`;
    const items = OV.calendarItems(store, from, to, { depts: UI.flt, types: UI.calTypes });
    const on = ds => items.filter(i => i.date <= ds && i.end >= ds);
    const supplies = store.get().supplies || []; const clash = [], same = []; const days = []; for (let d = from; d <= to; d = addDays(d, 1)) { const l = on(d); const r = OV.conflicts(l, supplies); days.push({ d, l, c: r.conflict }); for (const x of r.pairs) (x.why.length ? clash : same).push({ d, ...x }); }
    const href = i => (i.type === 'task' ? `#event/${i.eventId}` : `#${i.type}/${i.id}`);
    const to_ = i => (i.type === 'birthday' ? `data-act="personCard" data-id="${i.id}"` : `href="${href(i)}"`); // 생일은 사람 카드를 연다
    const typeName = i => (i.type === 'task' ? '마감' : i.type === 'event' ? '행사' : i.type === 'service' ? '예배' : i.kind || '일정');
    const chip = (i, c) => `<a class="chipev dk-${dk(i.dept_id)} t-${i.type}${evCls(i.color)} ${c.has(OV.itemKey(i)) ? 'clash' : ''}" ${to_(i)} title="${esc(`${nameOf(i.dept_id)} · ${typeName(i)} · ${i.time ? i.time + ' ' : ''}${i.title}`)}">${i.type === 'task' ? '마감 ' : ''}${esc(i.title)}</a>`;
    const churchTag = d => { const ci = churchInfo(d); return dow(d) === '일' || ci.official ? `<small class="cs" title="교회력"><i style="background:${ci.colorHex}"></i>${esc(ci.special || ci.label)}</small>` : ''; };
    const lead = week ? 0 : (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const grid = week
      ? `<div class="ovweek">${days.map(({ d, l, c }) => `<section class="${d === t ? 'today' : ''}"><header data-day="${d}" tabindex="0" role="button" aria-label="${md(d)} 일정 ${l.length}건 보기"><b>${esc(md(d))}</b>${c.size ? '<em class="tag warn">조정</em>' : ''}</header>${l.map(i => `<a class="wkit dk-${dk(i.dept_id)}${evCls(i.color)} ${c.has(OV.itemKey(i)) ? 'clash' : ''}" ${to_(i)}><b>${esc(i.title)}</b><small>${[i.time, typeName(i), nameOf(i.dept_id)].filter(Boolean).map(esc).join(' · ')}</small></a>`).join('') || '<p class="nodata">일정 없음</p>'}</section>`).join('')}</div>`
      : `<div class="mgrid ovcal">${['월', '화', '수', '목', '금', '토', '일'].map(w => `<div class="mh">${w}</div>`).join('')}${'<div class="mc out"></div>'.repeat(lead)}${days.map(({ d, l, c }) => `<div class="mc ${d === t ? 'today' : ''} ${dow(d) === '일' ? 'sun' : ''}"><button type="button" class="dnum" data-day="${d}" aria-label="${md(d)} 일정 ${l.length}건 보기">${Number(d.slice(8))}${c.size ? '<em>조정</em>' : ''}</button>${churchTag(d)}${l.slice(0, 3).map(i => chip(i, c)).join('')}${l.length > 3 ? `<button type="button" class="mcmore" data-act="calDay" data-d="${d}">${l.length - 3}건 더</button>` : ''}</div>`).join('')}</div>`;
    const nav = week
      ? `<div class="mnav"><button data-act="calShift" data-n="-7" aria-label="이전 주">‹</button><b>${esc(md(from))} ~ ${esc(md(to))}</b><button data-act="calShift" data-n="7" aria-label="다음 주">›</button></div>`
      : `<div class="mnav"><button data-month="${shift(UI.month, -1)}" aria-label="이전 달">‹</button><b>${y}년 ${m}월</b><button data-month="${shift(UI.month, 1)}" aria-label="다음 달">›</button></div>`;
    page('', '통합 일정', '모든 부서의 예배·행사·회의·업무 마감일', `${parts().planTabs()}${filterBar({ common: true })}
      <div class="row noprint ovbar">${nav}<span class="seg" role="group" aria-label="보기">${[['month', '월간'], ['week', '주간']].map(([k, l]) => `<button type="button" class="${UI.calMode === k ? 'on' : ''}" data-act="calMode" data-k="${k}" aria-pressed="${UI.calMode === k}">${l}</button>`).join('')}</span><span class="sp"></span><button class="pri" data-act="newSchedule">+ 일정</button></div>
      <div class="deptflt noprint" role="group" aria-label="일정 종류 필터">${OV.CAL_TYPES.map(([k, l]) => `<button type="button" class="chip ${!UI.calTypes.size || UI.calTypes.has(k) ? 'on' : ''}" data-act="calType" data-k="${k}" aria-pressed="${UI.calTypes.has(k)}">${l}</button>`).join('')}</div>
      ${grid}<p class="mlegend">${store.depts().map(d => `<span class="lg dk-${dk(d.id)}"></span>${esc(d.name)}`).join('')}<span class="lg dk-all"></span>교회 공통</p>
      <section class="lst"><header class="lh"><h2>조정이 필요한 겹침</h2>${clash.length ? `<span class="n">${clash.length}</span>` : ''}</header>${clash.map(x => pairRow(x, true)).join('') || '<p class="blank">장소·담당자·물품이 겹치는 일정이 없어요.</p>'}<p class="fine">같은 때(시작 시각 차이 60분 미만, 행사는 종일)에 장소·담당자·준비 물품이 같은 경우예요.</p></section>
      ${same.length ? `<details class="small"><summary>동시에 진행하는 일정 ${same.length}건 (겹치는 자원 없음)</summary>${same.map(x => pairRow(x, false)).join('')}</details>` : ''}`);
  }

  // ④ 출석 통계
  function attendance() {
    const A = UI.att; const [from, to] = OV.periodRange(A.kind, today(), A.from, A.to); const R = OV.attendanceStats(store, from, to, { depts: UI.flt }); const head = R.head; const T = R.total;
    const trend = R.trend; const label = k => (R.unit === 'month' ? `${Number(k.slice(5, 7))}월` : `${md(k)} 주`); const sumName = UI.flt.size ? '선택 합계' : '전체';
    const cells = r => `<td class="num">${r.count}${r.held > r.count ? `<span class="nodata"> / ${r.held}</span>` : ''}</td><td class="num">${num(r.avg === null ? null : r.avg + '명')}</td><td class="num">${rateText(r.rate)}${meter(r.rate)}</td><td class="num">${r.completion === null ? '<span class="nodata">–</span>' : r.completion + '%'}</td><td class="num">${r.present} · ${r.absent} · ${r.unrecorded}</td><td class="num">${r.newRegistered}</td><td class="num">${r.newOpen}</td>`;
    page('', '출석 통계', `${from} ~ ${to}`, `${parts().peopleTabs()}${filterBar()}
      <div class="row noprint ovbar"><span class="seg" role="group" aria-label="조회 기간">${[['week', '주간'], ['month', '월간'], ['year', '연간'], ['custom', '직접 지정']].map(([k, l]) => `<button type="button" class="${A.kind === k ? 'on' : ''}" data-act="attKind" data-k="${k}" aria-pressed="${A.kind === k}">${l}</button>`).join('')}</span>
      ${A.kind === 'custom' ? `<label>시작<input type="date" data-ov="attfrom" value="${from}"></label><label>끝<input type="date" data-ov="attto" value="${to}"></label>` : ''}<span class="sp"></span><button class="pri" data-go="#checkin">출석 체크</button></div>
      <p class="basis">기준일 ${esc(md(R.end))}까지의 정기예배 · 출석률 = 출석 ÷ 기록한 인원 · 기록 완료율 = 기록 ÷ 재적(예배마다의 합) · 실인원 ${head.unique}명 / 부서 소속 ${head.registered}건${T.estimated ? ' · 예배 당시 명단이 없는 예전 기록은 지금 명단으로 추정' : ''}</p>
      <div class="tablewrap"><table class="t statt"><thead><tr><th>부서</th><th class="num">지금 재적</th><th class="num">기록한 예배</th><th class="num">평균 출석</th><th class="num">출석률</th><th class="num">기록 완료율</th><th class="num">출석·결석·미기록</th><th class="num">새가족 등록</th><th class="num">정착 중</th></tr></thead><tbody>${R.rows.map(r => `<tr><th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.dept.id}" data-to="people">${esc(r.dept.name)}</button></th><td class="num">${r.people}</td>${cells(r)}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">${sumName}</th><td class="num">${head.unique}</td>${cells(T)}</tr></tfoot></table></div>
      <h2>${sumName} 출석 추이 <span class="mute small">${R.unit === 'month' ? '달마다 주 평균' : '주마다 출석한 사람'}</span></h2><div id="ovchart"></div>
      <h2>부서별 출석 추이</h2>${trend.length ? `<div class="tablewrap"><table class="t statt"><thead><tr><th>${R.unit === 'month' ? '달' : '주'}</th>${R.rows.map(r => `<th class="num">${esc(r.dept.name)}</th>`).join('')}<th class="num">${sumName}</th></tr></thead><tbody>${trend.map(x => `<tr><th scope="row">${esc(label(x.key))}</th>${R.rows.map(r => { const v = x.by.get(r.dept.id); return `<td class="num">${v === null ? '<span class="nodata">–</span>' : v}</td>`; }).join('')}<td class="num"><b>${x.total}</b></td></tr>`).join('')}</tbody></table></div><p class="fine">– 는 그 기간에 출석 기록이 없다는 뜻이에요.</p>` : '<p class="blank">이 기간에는 출석 기록이 없어요.</p>'}`);
    const el = document.getElementById('ovchart');
    if (el) lineChart(el, trend.map(x => ({ date: x.date, value: x.total })), { label: `${sumName} 출석`, color: getComputedStyle(document.body).getPropertyValue('--primary').trim() || '#43512e', height: 200 });
  }

  // ⑤ 통합 회계
  const PERIODS = [['all', '연간 전체', 1, 12], ['q1', '1분기', 1, 3], ['q2', '2분기', 4, 6], ['q3', '3분기', 7, 9], ['q4', '4분기', 10, 12], ...Array.from({ length: 12 }, (_, i) => [`m${i + 1}`, `${i + 1}월`, i + 1, i + 1])];
  function money() {
    const [key, label, m1, m2] = PERIODS.find(p => p[0] === UI.mper) || PERIODS[0]; const R = OV.moneyStats(store, UI.year, m1, m2, { depts: UI.flt });
    const v = n => (n === null ? '<span class="nodata">미설정</span>' : won(n));
    const tx = store.transactions({ year: UI.year }).filter(x => inScope(x.dept_id) && Number(x.date.slice(5, 7)) >= m1 && Number(x.date.slice(5, 7)) <= m2);
    const T = R.total; const set = R.rows.filter(r => r.budget !== null), unset = R.rows.filter(r => r.budget === null);
    const dname = r => `<th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.dept.id}" data-to="money">${esc(r.dept.name)}</button></th>`;
    page('', '통합 회계', `${UI.year}년 · ${label}${UI.flt.size ? ' · 선택한 부서' : ''}`, `${filterBar()}
      <div class="row noprint ovbar"><label>회계 연도${yearSel()}</label><label>조회 기간<select data-ov="mper">${PERIODS.map(p => `<option value="${p[0]}"${p[0] === key ? ' selected' : ''}>${p[1]}</option>`).join('')}</select></label><span class="sp"></span><button class="pri" data-act="newTx">+ 지출·수입 등록</button></div>
      <div class="strip five" role="group" aria-label="전체 회계 요약"><div><div class="k">전체 지출(${label})</div><div class="v amt-out">${won(T.spent)}</div><div class="s">1~${m2}월 누적 ${won(T.used)} · 수입 ${won(T.income)}</div></div><div><div class="k">배정 예산</div><div class="v">${v(T.budget)}</div><div class="s">${set.length}개 부서</div></div><div><div class="k">예산 부서 지출</div><div class="v">${won(T.usedSet)}</div><div class="s">1~${m2}월 누적</div></div><div><div class="k">잔액 · 집행률</div><div class="v ${T.remain < 0 ? 'over' : ''}">${v(T.remain)}</div><div class="s">${T.rate === null ? '예산 미설정' : `집행률 ${T.rate}%`}</div></div><div><div class="k">예산 미배정 지출</div><div class="v">${won(T.usedUnset)}</div><div class="s">${unset.length}개 부서 · 잔액에 넣지 않음</div></div></div>
      <h2>부서별 예산 집행</h2>${set.length ? `<div class="tablewrap"><table class="t statt"><thead><tr><th>부서</th><th class="num">배정 예산</th><th class="num">지출(${label})</th><th class="num">누적 지출</th><th class="num">잔액</th><th class="num">집행률</th></tr></thead><tbody>${set.map(r => `<tr>${dname(r)}<td class="num">${won(r.budget)}</td><td class="num">${won(r.spent)}</td><td class="num">${won(r.used)}</td><td class="num ${r.remain < 0 ? 'over' : ''}">${won(r.remain)}</td><td class="num">${r.rate === null ? '<span class="nodata">–</span>' : r.rate + '%'}${meter(r.rate, r.rate > 100)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="blank">예산을 배정한 부서가 없어요.</p>'}
      ${unset.length ? `<h2>예산 미배정 부서의 지출</h2><div class="tablewrap"><table class="t statt"><thead><tr><th>부서</th><th class="num">지출(${label})</th><th class="num">누적 지출</th></tr></thead><tbody>${unset.map(r => `<tr>${dname(r)}<td class="num">${won(r.spent)}</td><td class="num">${won(r.used)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="fine">잔액 = 배정 예산 − 예산 부서의 누적 지출. 예산 항목은 부서를 눌러 들어가 고쳐요. 취소한 거래는 빼고, 행사 지출은 한 번만 셉니다.</p>
      <h2>거래 내역 <span class="mute small">${tx.length}건</span></h2><div class="row noprint ovbar"><button data-go="#report">월 결산 보고서</button><button data-act="ovTxCsv">CSV 내보내기</button></div>${tx.length ? txTable(tx.slice().reverse()) : '<p class="blank">이 기간의 거래가 없어요.</p>'}`);
    ACT.ovTxCsv = () => download(`포네_전체회계_${UI.year}_${label}.csv`, toCsv([['날짜', '부서', '구분', '항목', '적요', '금액'], ...tx.map(x => [x.date, nameOf(x.dept_id), x.kind === 'income' ? '수입' : '지출', x.category, x.memo, x.amount])]));
  }

  // ⑥ 부서 사역 현황
  function ministry() {
    const t = today(); const since = addDays(t, -30); const S = store.get(); const people = new Map(S.people.map(p => [p.id, p.dept_id]));
    const care = OV.workItems(store, t).filter(w => w.cat === 'care');
    const rows = store.depts().filter(d => inScope(d.id)).map(d => ({ d, nc: store.newcomers(d.id, t).length, away: store.awayList(d.id, t), vis: (S.visits || []).filter(v => v.date >= since && people.get(v.person_id) === d.id).length, care: care.filter(c => c.deptId === d.id).length, checks: store.checks(d.id).length }));
    page('', '전체 사역 관리 현황', '부서를 누르면 그 부서의 사역 화면으로 가요', `${filterBar()}<div class="tablewrap"><table class="t statt"><thead><tr><th>부서</th><th class="num">새가족 정착 중</th><th class="num">장기 부재</th><th class="num">연락할 때</th><th class="num">돌봄 연락 예정</th><th class="num">심방·돌봄(30일)</th><th class="num">주간 체크 항목</th></tr></thead><tbody>${rows.map(r => `<tr class="link" data-act="ovDept" data-id="${r.d.id}" data-to="ministry"><th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.d.id}" data-to="ministry">${esc(r.d.name)}</button></th><td class="num">${r.nc}</td><td class="num">${r.away.length}</td><td class="num">${r.away.filter(a => a.due).length}</td><td class="num">${r.care}</td><td class="num">${r.vis}</td><td class="num">${r.checks || '<span class="nodata">미설정</span>'}</td></tr>`).join('')}</tbody></table></div>`);
  }

  // ⑦ 주간 사역 보고: 그 주의 자동 내용 + 직접 고친 본문·평가·특이사항·다음 주 계획. 임시 저장 → 확정
  const docHtml = text => text.split('\n').map((l, i) => { if (!l.trim()) return ''; if (i === 0) return `<h1>${esc(l)}</h1>`; if (l.startsWith('■ ')) return `<h2>${esc(l.slice(2))}</h2>`; const m = /^- ([^:]{1,12}): (.*)$/.exec(l); return m ? `<p><b>${esc(m[1])}</b><span>${esc(m[2])}</span></p>` : `<p class="plain">${esc(l)}</p>`; }).join('');
  let cur = null; // 지금 화면의 보고서
  const repFields = () => { const q = k => document.querySelector(`#main [data-rep="${k}"]`); const s = cur.saved || {};
    return Object.fromEntries(['body', ...OV.REPORT_NOTES.map(n => n[0])].map(k => [k, q(k) ? q(k).value : k === 'body' ? s.body || cur.auto : s[k] || ''])); };
  const repText = () => { const f = repFields(); return OV.fullReportText(f.body, f); };
  const repSave = status => {
    if (!cur || !cur.canSave) return false; const f = repFields();
    try { store.saveReport({ week: cur.R.from, dept_id: cur.dept, ...f, body: status !== 'final' && f.body === cur.auto ? '' : f.body, status }); cur.saved = store.report(cur.R.from, cur.dept); return true; } catch (e) { toast(e.message, true); return false; }
  };
  function weekrep() {
    UI.weekDay = UI.weekDay || (UI.dweek ? OV.dashWeek(store, UI.dweek, today()).from : today()); const dept = did() || 0; const filtered = !did() && UI.flt.size > 0;
    const R = OV.weekReport(store, UI.weekDay, today(), { depts: scope() }); const saved = filtered ? null : store.report(R.from, dept); const final = !!saved && saved.status === 'final';
    cur = { R, dept, saved, auto: OV.reportText(R), canSave: !filtered && !final };
    const val = k => (saved ? saved[k] : ''); const text = OV.fullReportText(val('body') || cur.auto, saved || {}); const list = store.reports().filter(r => !did() || r.dept_id === did());
    const edited = !!(saved && saved.body && saved.body !== cur.auto);
    const noAtt = R.blocks.some(b => b.check.some(x => x.includes('출석')));
    const thisMon = OV.weekStart(today()); const weekSeg = `<span class="seg" role="group" aria-label="보고 주">${[['이번 주', thisMon], ['지난주', new Date(Date.parse(thisMon + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10)]].map(([l, d]) => `<button type="button" class="sm ${R.from === d ? 'on' : ''}" data-act="repWeek" data-d="${d}" aria-pressed="${R.from === d}">${l}</button>`).join('')}</span>`;
    const status = filtered ? '<span class="tag">필터 보기</span>' : final ? `<span class="tag ok">확정 ${esc(saved.updated)}</span>` : saved ? `<span class="tag warn">작성 중 · 임시 저장 ${esc(saved.updated)}</span>` : '<span class="tag">작성 전</span>';
    page('', '주간 사역 보고', `${md(R.from)} ~ ${md(R.to)}`, `${tabs('weekrep')}${filterBar()}
      <div class="row noprint ovbar"><div class="mnav"><button data-act="repShift" data-n="-7" aria-label="이전 주">‹</button><b>${esc(md(R.from))} 주</b><button data-act="repShift" data-n="7" aria-label="다음 주">›</button></div>${weekSeg}${status}<span class="tag">${dept ? esc(nameOf(dept)) + ' 보고서' : '전체 교회 보고서'}</span><span class="sp"></span><button data-act="repCopy">복사</button><button data-act="repPrint">인쇄·PDF</button><button data-act="repCsv">CSV 내보내기</button></div>
      ${noAtt ? '<div class="callout warn noprint small"><span></span><div>출석 기록이 덜 끝난 예배가 있어요. 보고서의 출석 숫자는 잠정이에요. <a href="#checkin">출석 기록하기</a></div></div>' : ''}
      ${filtered ? '<p class="basis noprint">부서 필터를 켠 상태에서는 보기만 해요. 저장·확정은 ‘모든 부서’이거나 부서 하나를 고른 화면에서 해요.</p>' : final ? '<div class="row noprint ovbar"><button data-act="repReopen">확정 풀고 고치기</button><button class="dng" data-act="repDel">삭제</button></div>' : `<section class="repedit noprint">
        ${edited ? `<div class="callout warn small"><span></span><div>본문을 직접 고쳤어요. 고친 글은 그대로 두고, 이후 새로 입력한 기록은 본문에 저절로 들어가지 않아요.<details><summary>지금의 자동 내용 보기</summary><pre class="repauto">${esc(cur.auto)}</pre></details></div></div>` : ''}
        <label class="f">보고서 본문 <span class="tag">${edited ? '직접 고친 글' : '자동 작성'}</span> <span class="mute small">${edited ? '아래 ‘본문을 자동 내용으로’를 누르면 되돌려요.' : '자동으로 채워져요. 고치면 고친 글을 저장해요.'}</span><textarea data-rep="body" rows="14" maxlength="20000">${esc(val('body') || cur.auto)}</textarea></label>
        ${OV.REPORT_NOTES.map(([k, l]) => `<label class="f">${l}<textarea data-rep="${k}" rows="3" maxlength="3000">${esc(val(k) || '')}</textarea></label>`).join('')}
        <div class="row ovbar"><button class="pri" data-act="repDraft">임시 저장</button><button data-act="repFinal">확정</button><button class="ghost" data-act="repReset">본문을 자동 내용으로</button>${saved ? '<span class="sp"></span><button class="dng" data-act="repDel">삭제</button>' : ''}</div></section>`}
      <article class="a4doc" id="a4doc">${docHtml(text)}</article>
      <p class="fine noprint">‘확인할 일’은 ${esc(md(R.asOf))} 기준이에요. 입력을 마치고 다른 칸으로 가면 임시 저장돼요.</p>
      <section class="lst noprint"><header class="lh"><h2>저장한 보고서</h2>${list.length ? `<span class="n">${list.length}</span>` : ''}</header>${list.map(r => `<button type="button" class="workrow" data-act="repOpen" data-week="${r.week}" data-dept="${r.dept_id}"><span class="tag ${r.status === 'final' ? 'ok' : 'warn'}">${r.status === 'final' ? '확정' : '임시'}</span><span class="sp"><b>${esc(md(r.week))} 주</b><small>${esc(r.dept_id ? nameOf(r.dept_id) : '모든 부서')} · ${esc(r.updated)}</small></span></button>`).join('') || '<p class="blank">저장한 보고서가 아직 없어요.</p>'}</section>`);
  }
  Object.assign(ACT, {
    repWeek: d => { UI.weekDay = d.d; render(); },
    repCopy: () => copyText(repText()),
    repPrint: () => { document.getElementById('a4doc').innerHTML = docHtml(repText()); window.print(); },
    repCsv: () => { const f = repFields(); download(`포네_주간보고_${cur.R.from}.csv`, toCsv([...OV.reportRows(cur.R), ...OV.REPORT_NOTES.filter(([k]) => f[k]).map(([k, l]) => ['', l, f[k]])])); },
    repDraft: () => { if (repSave('draft')) { toast('임시 저장했어요.'); render(); } },
    repFinal: async () => { if (!(await ask('이 보고서를 확정할까요? 확정한 글은 그대로 남고, 풀기 전에는 고칠 수 없어요.', '확정'))) return; if (repSave('final')) { toast('확정했어요.'); render(); } },
    repReopen: () => run(() => store.saveReport({ ...cur.saved, status: 'draft' }), '확정을 풀었어요.'),
    repReset: async () => { if (!(await ask('고친 본문을 지우고 자동 내용으로 되돌릴까요?', '되돌리기'))) return; const el = document.querySelector('#main [data-rep="body"]'); el.value = cur.auto; repSave('draft'); render(); },
    repDel: async () => { if (!cur.saved || !(await ask('저장한 보고서를 지울까요?', '지우기'))) return; run(() => store.deleteReport(cur.saved.id), '지웠어요.'); },
    repOpen: d => { UI.weekDay = d.week; const id = Number(d.dept); UI.dept = id ? String(id) : 'all'; UI.flt.clear(); render(); window.scrollTo(0, 0); },
  });
  const onRep = e => cur && e.target.matches && e.target.matches('[data-rep]');
  document.addEventListener('input', e => { if (onRep(e)) document.getElementById('a4doc').innerHTML = docHtml(repText()); });
  document.addEventListener('change', e => { if (onRep(e)) repSave('draft'); });

  // ⑧ 교인 식별: 자동으로 합치지 않고 사용자가 확인한다
  const run = (f, msg) => { try { f(); toast(msg); render(); } catch (e) { toast(e.message, true); } };
  function dups() {
    const S = store.get(); const sus = OV.suspects(store); const groups = OV.linkedGroups(S.people); const h = OV.headcount(S.people); const active = S.people.filter(p => p.status === 'active').sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    const who = p => `<span class="who"><b>${esc(p.name)}</b> ${deptTag(p.dept_id)} <small>번호 ${p.id}${p.birth_year ? ` · ${p.birth_year}년생` : ''}${p.class_name ? ' · ' + esc(p.class_name) : ''}</small></span>`;
    page('', '교인 중복 확인', `실인원 ${h.unique}명 · 부서 소속 ${h.registered}건`, `${tabs('dups')}
      <section class="lst"><header class="lh"><h2>같은 사람일 수 있는 기록</h2>${sus.length ? `<span class="n">${sus.length}</span>` : ''}</header>${sus.map(g => { const ids = g.people.map(p => p.id).join(','); return `<div class="duprow"><div class="sp">${g.people.map(who).join('')}<small class="mute">이름과 ${esc(g.why.join('·'))}이(가) 같아요</small></div><div class="row noprint"><button class="pri sm" data-act="dupLink" data-ids="${ids}">같은 사람</button><button class="sm" data-act="dupNo" data-ids="${ids}">다른 사람</button></div></div>`; }).join('') || '<p class="blank">확인할 기록이 없어요.</p>'}</section>
      <section class="lst"><header class="lh"><h2>연결한 교인</h2>${groups.length ? `<span class="n">${groups.length}</span>` : ''}</header>${groups.map(g => `<div class="duprow"><div class="sp"><small class="mute">교인 번호 ${g.no}</small>${g.list.map(p => `<span class="row">${who(p)}<button class="sm ghost noprint" data-act="dupUnlink" data-id="${p.id}">연결 풀기</button></span>`).join('')}</div></div>`).join('') || '<p class="blank">연결한 교인이 없어요.</p>'}</section>
      <section class="lst noprint"><header class="lh"><h2>다른 부서에도 소속시키기</h2></header><div class="row ovbar"><label>교인<select id="m-person">${active.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(nameOf(p.dept_id))})</option>`).join('')}</select></label><label>부서<select id="m-dept">${store.depts().map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label><button class="pri" data-act="dupAdd">소속 추가</button></div><p class="fine">그 부서의 명단에 같은 교인 번호로 등록해요. 출석은 부서마다 따로 남고, 전체 실인원은 한 번만 세요.</p></section>`);
  }
  Object.assign(ACT, {
    dupLink: d => run(() => store.linkPeople(d.ids.split(',').map(Number)), '같은 교인으로 연결했어요.'),
    dupNo: d => run(() => store.dismissDuplicate(d.ids.split(',').map(Number)), '다른 사람으로 표시했어요.'),
    dupUnlink: d => run(() => store.unlinkPerson(Number(d.id)), '연결을 풀었어요.'),
    dupAdd: () => run(() => store.addMembership(Number(document.getElementById('m-person').value), Number(document.getElementById('m-dept').value)), '소속을 추가했어요.'),
  });

  // ⑨ 통합 검색
  const results = () => {
    if (!UI.gq.trim()) return '<p class="blank">이름·제목·본문·장소를 넣어 보세요.</p>';
    return searchAll(store, UI.gq, { depts: scope() }).map(g => `<section class="lst"><header class="lh"><h2>${g.label}</h2><span class="n">${g.total}</span></header>${g.items.map(r => { const inner = `${deptTag(r.deptId)}<span class="sp"><b>${esc(r.title)}</b><small>${esc(r.sub)}</small></span>`; return r.href ? `<a class="workrow" href="${r.href}">${inner}</a>` : `<button type="button" class="workrow" data-act="searchPerson" data-id="${r.personId}">${inner}</button>`; }).join('')}${g.total > SEARCH_MAX ? `<p class="fine">처음 ${SEARCH_MAX}건만 보여요. 검색어를 더 넣어 주세요.</p>` : ''}</section>`).join('') || '<p class="blank">찾는 항목이 없어요.</p>';
  };
  function search() {
    page('', '통합 검색', '교인·예배·설교·행사·업무·일정·공과·문서', `${filterBar({ common: true })}<input type="search" class="gq noprint" data-gq value="${esc(UI.gq)}" placeholder="검색어" aria-label="통합 검색어" autocomplete="off"><div id="gres" aria-live="polite">${results()}</div>`);
    const q = document.querySelector('#main [data-gq]'); if (q && !UI.gq) q.focus();
  }
  // 홈의 검색 상자: 검색어를 넣기 전에는 결과 자리를 비워 둔다
  const searchBox = () => `<section class="lst homesearch noprint"><header class="lh"><h2>통합 검색</h2></header><input type="search" class="gq" data-gq="home" value="${esc(UI.gq || '')}" placeholder="교인·예배·설교·행사·일정·문서 검색" aria-label="통합 검색어" autocomplete="off"><div id="gres" aria-live="polite">${(UI.gq || '').trim() ? results() : ''}</div></section>`;
  document.addEventListener('input', e => { if (e.target.matches && e.target.matches('[data-gq]')) { UI.gq = e.target.value; document.getElementById('gres').innerHTML = e.target.dataset.gq === 'home' && !UI.gq.trim() ? '' : results(); } });

  // 행사·예배 목록 위의 부서별 진행 현황(전체 모드에서만)
  const mini = (head, rows) => (isAll() ? `<div class="tablewrap deptmini"><table class="t statt"><thead><tr>${head.map((h, i) => `<th${i ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '');
  function eventsByDept() {
    if (!isAll()) return ''; const t = today(); const ev = OV.ongoingEvents(store, t); const tk = OV.openTasks(store, t);
    return mini(['부서', '진행·예정 행사', '남은 업무', '기한 지남'], store.depts().filter(d => inScope(d.id)).map(d => { const k = tk.filter(x => x.dept_id === d.id); return `<tr><th scope="row">${deptTag(d.id)}</th><td class="num">${ev.filter(e => e.dept_id === d.id).length}</td><td class="num">${k.length}</td><td class="num">${k.filter(x => x.overdue).length}</td></tr>`; }));
  }
  function servicesByDept() {
    if (!isAll()) return ''; const t = today(); const all = store.get().services.filter(s => s.date >= t).sort((a, b) => a.date.localeCompare(b.date));
    return mini(['부서', '다음 예배', '준비에서 비어 있는 것'], store.depts().filter(d => inScope(d.id)).map(d => { const n = all.find(s => s.dept_id === d.id); const miss = n ? OV.missingPrep(n) : []; return `<tr${n ? ` class="link" data-open="service/${n.id}"` : ''}><th scope="row">${deptTag(d.id)}</th><td class="num">${n ? esc(`${md(n.date)} ${n.title}`) : '<span class="nodata">미등록</span>'}</td><td class="num">${!n ? '<span class="nodata">–</span>' : miss.length ? `<span class="tag warn">${miss.join('·')}</span>` : '<span class="tag ok">준비됨</span>'}</td></tr>`; }));
  }

  const GO = { home: () => 'home', allwork: () => { UI.work.cat = ''; return 'allwork'; }, tasks: () => { UI.work.cat = ''; return 'allwork'; }, plan: () => { UI.planTab = 'cal'; return 'plan'; }, people: () => { UI.peopleTab = 'att'; return 'people'; }, roster: () => { UI.peopleTab = 'roster'; return 'people'; }, events: () => { UI.evFilter = ''; return 'events'; }, money: () => 'money', weekrep: () => 'weekrep', dups: () => 'dups', depts: () => 'settings' };
  const goTo = hash => { if (location.hash === '#' + hash) render(); else location.hash = '#' + hash; };
  Object.assign(ACT, {
    ovGo: d => goTo((GO[d.to] || GO.home)()),
    ovDept: d => { UI.dept = String(d.id); try { localStorage.setItem('ms:dept', UI.dept); } catch { /* 저장소 사용 불가 */ } if (d.to === 'people') UI.peopleTab = 'att'; goTo(d.to || 'home'); },
    flt: d => { if (d.id === '') UI.flt.clear(); else { const id = Number(d.id); if (!UI.flt.delete(id)) UI.flt.add(id); } render(); },
    calMode: d => { UI.calMode = d.k; if (d.k === 'week') UI.calDay = today().startsWith(UI.month) ? today() : `${UI.month}-01`; else UI.month = (UI.calDay || today()).slice(0, 7); render(); },
    calShift: d => { UI.calDay = addDays(UI.calDay || today(), Number(d.n)); UI.month = UI.calDay.slice(0, 7); render(); },
    calType: d => { if (!UI.calTypes.delete(d.k)) UI.calTypes.add(d.k); if (UI.calTypes.size === OV.CAL_TYPES.length) UI.calTypes.clear(); render(); },
    dashWeek: d => { UI.dweek = d.k; UI.weekDay = null; render(); },
    ovFold: d => { const id = Number(d.id); if (!UI.open.delete(id)) UI.open.add(id); const on = UI.open.has(id); const b = document.querySelector(`.depttable .fold[data-id="${id}"]`); b.closest('tr').classList.toggle('open', on); b.setAttribute('aria-expanded', on); b.textContent = on ? '접기' : '펼치기'; },
    searchPerson: d => { const p = store.person(Number(d.id)); if (!p) return; if (!did()) UI.flt.clear(); UI.peopleTab = 'roster'; UI.pstatus = p.status; UI.pq = p.name; goTo('people'); },
    attKind: d => { if (d.k === 'custom' && !UI.att.from) [UI.att.from, UI.att.to] = OV.periodRange('month', today()); UI.att.kind = d.k; render(); },
    repShift: d => { UI.weekDay = addDays(UI.weekDay || today(), Number(d.n)); render(); },
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!el.matches || !el.matches('[data-ov]')) return; const v = el.value;
    ({ workcat: () => { UI.work.cat = v; }, worksort: () => { UI.work.sort = v; }, mper: () => { UI.mper = v; }, attfrom: () => { if (v) UI.att.from = v; }, attto: () => { if (v) UI.att.to = v; } })[el.dataset.ov]();
    render();
  });

  return { inScope, filterBar, dashboard, allwork, calendar, attendance, money, ministry, weekrep, dups, search, eventsByDept, servicesByDept, searchBox };
}
