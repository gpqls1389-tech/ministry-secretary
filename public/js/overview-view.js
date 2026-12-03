// ‘전체’ 모드의 화면(MB12.38): 전체 사역 현황, 통합 업무·일정·출석 통계·회계·사역 관리·주간 보고, 부서 필터.
// 계산은 js/overview.js, 여기서는 그리기와 이 화면들의 동작만 맡는다.
import * as OV from './overview.js';
import { addDays } from './dashboard.js';
import { churchLabel } from './templates.js';
import { toCsv } from './csv.js';

export function makeOverview(ctx) {
  const { store, UI, esc, md, dow, pad, won, today, did, dk, page, deptTag, yearSel, render, copyText, download, lineChart, txTable, parts, ACT } = ctx;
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

  const TABS = [['home', '현황'], ['allwork', '통합 업무'], ['plan', '통합 일정'], ['people', '출석 통계'], ['money', '통합 회계'], ['weekrep', '주간 보고']];
  const tabs = on => (isAll() ? `<nav class="tabs ovtabs noprint" aria-label="전체 사역">${TABS.map(([v, l]) => `<a data-act="ovGo" data-to="${v}" class="${v === on ? 'on' : ''}">${l}</a>`).join('')}</nav>` : '');

  const workRow = w => {
    const lv = [, ['bad', '지남'], ['bad', '오늘'], ['warn', '곧'], ['', '확인']][w.level];
    const inner = `<span class="tag ${lv[0]}">${lv[1]}</span><span class="sp"><b>${esc(w.title)}</b><small>${esc(OV.WORK_CATS.find(c => c[0] === w.cat)[1])}${w.detail ? ' · ' + esc(w.detail) : ''}</small></span>${w.date ? `<span class="wd">${esc(md(w.date))}</span>` : ''}${deptTag(w.deptId)}`;
    return w.href ? `<a class="workrow" href="${w.href}">${inner}</a>` : `<button type="button" class="workrow" data-act="careOpen" data-id="${w.person}" data-go-kind="${w.go}" data-dept-id="${w.deptId}">${inner}</button>`;
  };

  // ① 전체 사역 현황
  function dashboard() {
    const t = today(); const rows = OV.deptRows(store, t); const s = OV.summary(store, t, rows); const work = OV.workItems(store, t).filter(w => w.level <= 3);
    const stat = (to, k, v, sub) => `<button type="button" data-act="ovGo" data-to="${to}"><span class="k">${k}</span><span class="v">${v}</span><span class="s">${sub}</span></button>`;
    const strip = `<div class="ovstrip" role="group" aria-label="전체 요약">
      ${stat('depts', '운영 중인 부서', `${s.depts}개`, '부서 관리')}
      ${stat('roster', '전체 등록 인원', `${s.unique}명`, s.duplicates ? `등록 ${s.registered}건 · 중복 ${s.duplicates}건 제외` : s.away ? `장기 부재 ${s.away}명 별도` : '재적 인원')}
      ${stat('people', '최근 출석', s.attendance ? `${s.attendance.present}명` : '기록 없음', s.attendance ? `출석률 ${s.attendance.rate}% · ${s.attendance.depts}개 부서` : '출석을 기록하면 보여요')}
      ${stat('events', '진행 중·예정 행사', `${s.events}건`, '끝나지 않은 행사')}
      ${stat('tasks', '미완료 업무', `${s.tasks}건`, '행사 준비 업무')}
      ${stat('allwork', '확인이 필요한 사역', `${s.check}건`, '지남·오늘·곧')}</div>`;
    const cell = (label, html, cls = '') => `<td data-l="${label}" class="${cls}">${html}</td>`;
    const body = rows.map(r => `<tr class="link dk-${dk(r.dept.id)}" data-act="ovDept" data-id="${r.dept.id}">
      <th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.dept.id}">${esc(r.dept.name)}</button></th>
      ${cell('등록 인원', `${r.people}명`, 'num')}
      ${cell('최근 출석', r.last ? `${r.last.present}명<small>${esc(md(r.last.date))}</small>` : num(null), 'num key')}
      ${cell('출석률', `${rateText(r.last ? r.last.rate : null)}${meter(r.last ? r.last.rate : null)}`, 'num key')}
      ${cell('지난 대비', r.delta === null ? '<span class="nodata">비교 없음</span>' : `<span class="${r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : ''}">${r.delta > 0 ? '▲ ' + r.delta : r.delta < 0 ? '▼ ' + -r.delta : '변화 없음'}</span>`, 'num')}
      ${cell('다음 예배', r.next ? `${esc(md(r.next.date))}<small>${esc(r.next.title)}</small>` : '<span class="nodata">미등록</span>', 'key')}
      ${cell('행사', `${r.events}`, 'num')}${cell('미완료', `${r.tasks}`, 'num')}
      ${cell('확인할 사항', r.check ? `<span class="tag warn">${r.check}건</span><small>${esc(r.checkNote)}</small>` : '<span class="mute">없음</span>', 'key')}</tr>`).join('');
    const todays = store.services().filter(x => x.date === t).sort((a, b) => String(a.time).localeCompare(String(b.time)));
    page('', '전체 사역 현황', `${md(t)} · ${churchLabel(t)}`, `${tabs('home')}${strip}
      <section class="lst"><header class="lh"><h2>부서별 현황</h2><span class="n">${rows.length}</span><a data-act="ovGo" data-to="people">출석 통계</a></header>
        <div class="tablewrap"><table class="t depttable"><thead><tr><th>부서</th><th class="num">등록 인원</th><th class="num">최근 출석</th><th class="num">출석률</th><th class="num">지난 대비</th><th>다음 예배</th><th class="num">행사</th><th class="num">미완료</th><th>확인할 사항</th></tr></thead><tbody>${body}</tbody></table></div>
        <p class="fine">최근 출석: 기록이 있는 가장 최근 정기예배일. 출석률 = 출석 ÷ 기록한 인원(출석+결석). ‘기록 없음’은 0명과 달라요.</p></section>
      <div class="dash"><div class="dcol">
        <section class="lst"><header class="lh"><h2>오늘의 예배와 출석</h2>${todays.length ? `<span class="n">${todays.length}</span>` : ''}<a data-go="#services">예배 보기</a></header>${parts().serviceRows(todays, store.services())}</section>
        ${parts().todoSection()}
      </div><div class="dcol">
        <section class="lst"><header class="lh"><h2>확인이 필요한 사역</h2>${work.length ? `<span class="n">${work.length}</span>` : ''}<a data-act="ovGo" data-to="allwork">모두 보기</a></header>${work.slice(0, 6).map(workRow).join('') || '<p class="blank">지금 확인할 사역이 없어요.</p>'}${work.length > 6 ? `<button type="button" class="morebtn noprint" data-act="ovGo" data-to="allwork">나머지 ${work.length - 6}건 보기</button>` : ''}</section>
      </div></div>`,
      '<button class="pri" data-go="#checkin">출석 체크</button><details class="more addmenu"><summary>새로 만들기</summary><div class="menu"><button data-act="newEvent">행사</button><button data-act="newService">예배</button><button data-act="newSchedule">일정</button><button data-act="newTx">지출 등록</button></div></details>');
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

  // ③ 통합 일정
  function calendar() {
    const t = today(); const week = UI.calMode === 'week'; const [y, m] = UI.month.split('-').map(Number); const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    UI.calDay = UI.calDay || t;
    const from = week ? OV.weekStart(UI.calDay) : `${UI.month}-01`; const to = week ? addDays(from, 6) : `${UI.month}-${pad(dim)}`;
    const items = OV.calendarItems(store, from, to, { depts: UI.flt, types: UI.calTypes });
    const on = ds => items.filter(i => i.date <= ds && i.end >= ds);
    const clash = []; const days = []; for (let d = from; d <= to; d = addDays(d, 1)) { const l = on(d); const c = OV.conflicts(l); days.push({ d, l, c }); if (c.size) clash.push({ d, l: l.filter(i => c.has(OV.itemKey(i))) }); }
    const href = i => (i.type === 'task' ? `#event/${i.eventId}` : `#${i.type}/${i.id}`);
    const typeName = i => (i.type === 'task' ? '마감' : i.type === 'event' ? '행사' : i.type === 'service' ? '예배' : i.kind || '일정');
    const chip = (i, c) => `<a class="chipev dk-${dk(i.dept_id)} t-${i.type} ${c.has(OV.itemKey(i)) ? 'clash' : ''}" href="${href(i)}" title="${esc(`${nameOf(i.dept_id)} · ${typeName(i)} · ${i.time ? i.time + ' ' : ''}${i.title}`)}">${i.type === 'task' ? '마감 ' : ''}${esc(i.title)}</a>`;
    const lead = week ? 0 : (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const grid = week
      ? `<div class="ovweek">${days.map(({ d, l, c }) => `<section class="${d === t ? 'today' : ''}"><header data-day="${d}" tabindex="0" role="button" aria-label="${md(d)} 일정 ${l.length}건 보기"><b>${esc(md(d))}</b>${c.size ? '<em class="tag warn">겹침</em>' : ''}</header>${l.map(i => `<a class="wkit dk-${dk(i.dept_id)} ${c.has(OV.itemKey(i)) ? 'clash' : ''}" href="${href(i)}"><b>${esc(i.title)}</b><small>${[i.time, typeName(i), nameOf(i.dept_id)].filter(Boolean).map(esc).join(' · ')}</small></a>`).join('') || '<p class="nodata">일정 없음</p>'}</section>`).join('')}</div>`
      : `<div class="mgrid ovcal">${['월', '화', '수', '목', '금', '토', '일'].map(w => `<div class="mh">${w}</div>`).join('')}${'<div class="mc out"></div>'.repeat(lead)}${days.map(({ d, l, c }) => `<div class="mc ${d === t ? 'today' : ''} ${dow(d) === '일' ? 'sun' : ''}"><button type="button" class="dnum" data-day="${d}" aria-label="${md(d)} 일정 ${l.length}건 보기">${Number(d.slice(8))}${c.size ? '<em>겹침</em>' : ''}</button>${l.slice(0, 3).map(i => chip(i, c)).join('')}${l.length > 3 ? `<button type="button" class="mcmore" data-act="calDay" data-d="${d}">${l.length - 3}건 더</button>` : ''}</div>`).join('')}</div>`;
    const nav = week
      ? `<div class="mnav"><button data-act="calShift" data-n="-7" aria-label="이전 주">‹</button><b>${esc(md(from))} ~ ${esc(md(to))}</b><button data-act="calShift" data-n="7" aria-label="다음 주">›</button></div>`
      : `<div class="mnav"><button data-month="${shift(UI.month, -1)}" aria-label="이전 달">‹</button><b>${y}년 ${m}월</b><button data-month="${shift(UI.month, 1)}" aria-label="다음 달">›</button></div>`;
    page('', '통합 일정', '모든 부서의 예배·행사·회의·업무 마감일', `${tabs('plan')}${parts().planTabs()}${filterBar({ common: true })}
      <div class="row noprint ovbar">${nav}<span class="seg" role="group" aria-label="보기">${[['month', '월간'], ['week', '주간']].map(([k, l]) => `<button type="button" class="${UI.calMode === k ? 'on' : ''}" data-act="calMode" data-k="${k}" aria-pressed="${UI.calMode === k}">${l}</button>`).join('')}</span><span class="sp"></span><button class="pri" data-act="newSchedule">+ 일정</button></div>
      <div class="deptflt noprint" role="group" aria-label="일정 종류 필터">${OV.CAL_TYPES.map(([k, l]) => `<button type="button" class="chip ${!UI.calTypes.size || UI.calTypes.has(k) ? 'on' : ''}" data-act="calType" data-k="${k}" aria-pressed="${UI.calTypes.has(k)}">${l}</button>`).join('')}</div>
      ${grid}<p class="mlegend">${store.depts().map(d => `<span class="lg dk-${dk(d.id)}"></span>${esc(d.name)}`).join('')}<span class="lg dk-all"></span>교회 공통</p>
      <section class="lst"><header class="lh"><h2>겹치는 일정</h2>${clash.length ? `<span class="n">${clash.length}일</span>` : ''}</header>${clash.map(c => `<button type="button" class="workrow" data-act="calDay" data-d="${c.d}"><span class="tag warn">겹침</span><span class="sp"><b>${esc(md(c.d))}</b><small>${c.l.map(i => esc(`${i.time ? i.time + ' ' : ''}${i.title}(${nameOf(i.dept_id)})`)).join(' · ')}</small></span></button>`).join('') || '<p class="blank">겹치는 일정이 없어요.</p>'}<p class="fine">같은 날 시작 시각이 같거나, 행사가 둘 이상인 날을 표시해요.</p></section>`);
  }

  // ④ 출석 통계
  function attendance() {
    const A = UI.att; const [from, to] = OV.periodRange(A.kind, today(), A.from, A.to); const R = OV.attendanceStats(store, from, to); const head = OV.headcount(store.get().people);
    const rows = R.rows.filter(r => inScope(r.dept.id)); const trend = R.trend; const label = k => (R.unit === 'month' ? `${Number(k.slice(5, 7))}월` : `${md(k)} 주`);
    page('', '출석 통계', `${from} ~ ${to}`, `${tabs('people')}${parts().peopleTabs()}${filterBar()}
      <div class="row noprint ovbar"><span class="seg" role="group" aria-label="조회 기간">${[['week', '주간'], ['month', '월간'], ['year', '연간'], ['custom', '직접 지정']].map(([k, l]) => `<button type="button" class="${A.kind === k ? 'on' : ''}" data-act="attKind" data-k="${k}" aria-pressed="${A.kind === k}">${l}</button>`).join('')}</span>
      ${A.kind === 'custom' ? `<label>시작<input type="date" data-ov="attfrom" value="${from}"></label><label>끝<input type="date" data-ov="attto" value="${to}"></label>` : ''}<span class="sp"></span><button class="pri" data-go="#checkin">출석 체크</button></div>
      <p class="basis">기준일 ${esc(md(R.end))}까지의 정기예배 기록 · 출석률 = 출석 ÷ 기록한 인원 · 등록 인원 ${head.unique}명${head.duplicates ? `(여러 부서에 등록된 ${head.duplicates}건은 한 사람으로 셈: 이름과 생년·연락처가 같을 때)` : ''}</p>
      <div class="tablewrap"><table class="t statt"><thead><tr><th>부서</th><th class="num">재적</th><th class="num">예배일</th><th class="num">평균 출석</th><th class="num">출석률</th><th class="num">새가족 등록</th><th class="num">정착 중</th></tr></thead><tbody>${rows.map(r => `<tr class="link" data-act="ovDept" data-id="${r.dept.id}" data-to="people"><th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.dept.id}" data-to="people">${esc(r.dept.name)}</button></th><td class="num">${r.people}</td><td class="num">${r.count}</td><td class="num">${num(r.avg === null ? null : r.avg + '명')}</td><td class="num">${rateText(r.rate)}${meter(r.rate)}</td><td class="num">${r.newRegistered}</td><td class="num">${r.newOpen}</td></tr>`).join('')}</tbody>${UI.flt.size ? '' : `<tfoot><tr><th scope="row">전체</th><td class="num">${head.unique}</td><td></td><td class="num">${num(R.total.avg === null ? null : R.total.avg + '명')}</td><td class="num">${rateText(R.total.rate)}</td><td class="num">${R.total.newRegistered}</td><td class="num">${R.total.newOpen}</td></tr></tfoot>`}</table></div>
      <h2>전체 출석 추이 <span class="mute small">${R.unit === 'month' ? '달마다 주 평균' : '주마다 출석한 사람'}</span></h2><div id="ovchart"></div>
      <h2>부서별 출석 추이</h2>${trend.length ? `<div class="tablewrap"><table class="t statt"><thead><tr><th>${R.unit === 'month' ? '달' : '주'}</th>${rows.map(r => `<th class="num">${esc(r.dept.name)}</th>`).join('')}<th class="num">전체</th></tr></thead><tbody>${trend.map(x => `<tr><th scope="row">${esc(label(x.key))}</th>${rows.map(r => { const v = x.by.get(r.dept.id); return `<td class="num">${v === null ? '<span class="nodata">–</span>' : v}</td>`; }).join('')}<td class="num"><b>${x.total}</b></td></tr>`).join('')}</tbody></table></div><p class="fine">– 는 그 기간에 출석 기록이 없다는 뜻이에요.</p>` : '<p class="blank">이 기간에는 출석 기록이 없어요.</p>'}`);
    const el = document.getElementById('ovchart');
    if (el) lineChart(el, trend.map(x => ({ date: x.date, value: x.total })), { label: '전체 출석', color: getComputedStyle(document.body).getPropertyValue('--primary').trim() || '#43512e', height: 200 });
  }

  // ⑤ 통합 회계
  const PERIODS = [['all', '연간 전체', 1, 12], ['q1', '1분기', 1, 3], ['q2', '2분기', 4, 6], ['q3', '3분기', 7, 9], ['q4', '4분기', 10, 12], ...Array.from({ length: 12 }, (_, i) => [`m${i + 1}`, `${i + 1}월`, i + 1, i + 1])];
  function money() {
    const [key, label, m1, m2] = PERIODS.find(p => p[0] === UI.mper) || PERIODS[0]; const R = OV.moneyStats(store, UI.year, m1, m2); const rows = R.rows.filter(r => inScope(r.dept.id));
    const v = n => (n === null ? '<span class="nodata">미설정</span>' : won(n));
    const tx = store.transactions({ year: UI.year }).filter(x => inScope(x.dept_id) && Number(x.date.slice(5, 7)) >= m1 && Number(x.date.slice(5, 7)) <= m2);
    const T = R.total;
    page('', '통합 회계', `${UI.year}년 · ${label}`, `${tabs('money')}${filterBar()}
      <div class="row noprint ovbar"><label>회계 연도${yearSel()}</label><label>조회 기간<select data-ov="mper">${PERIODS.map(p => `<option value="${p[0]}"${p[0] === key ? ' selected' : ''}>${p[1]}</option>`).join('')}</select></label><span class="sp"></span><button class="pri" data-act="newTx">+ 지출·수입 등록</button></div>
      <div class="strip five" role="group" aria-label="전체 회계 요약"><div><div class="k">전체 예산</div><div class="v">${v(T.budget)}</div><div class="s">${R.noBudget ? `예산 미설정 ${R.noBudget}개 부서` : '모든 부서'}</div></div><div><div class="k">지출(${label})</div><div class="v amt-out">${won(T.spent)}</div><div class="s">수입 ${won(T.income)}</div></div><div><div class="k">누적 지출</div><div class="v">${won(T.used)}</div><div class="s">1월~${m2}월</div></div><div><div class="k">잔여 예산</div><div class="v ${T.remain < 0 ? 'over' : ''}">${v(T.remain)}</div><div class="s">${R.noBudget ? "예산을 세운 부서의 예산 − 지출" : "예산 − 누적 지출"}</div></div><div><div class="k">집행률</div><div class="v">${T.rate === null ? '<span class="nodata">미설정</span>' : T.rate + '%'}</div><div class="s">예산을 세운 부서 기준</div></div></div>
      <h2>부서별 예산 집행</h2><div class="tablewrap"><table class="t statt"><thead><tr><th>부서</th><th class="num">배정 예산</th><th class="num">지출(${label})</th><th class="num">누적 지출</th><th class="num">잔여</th><th class="num">집행률</th></tr></thead><tbody>${rows.map(r => `<tr class="link" data-act="ovDept" data-id="${r.dept.id}" data-to="money"><th scope="row"><button type="button" class="deptlink" data-act="ovDept" data-id="${r.dept.id}" data-to="money">${esc(r.dept.name)}</button></th><td class="num">${v(r.budget)}</td><td class="num">${won(r.spent)}</td><td class="num">${won(r.used)}</td><td class="num ${r.remain < 0 ? 'over' : ''}">${v(r.remain)}</td><td class="num">${r.rate === null ? '<span class="nodata">–</span>' : r.rate + '%'}${meter(r.rate, r.rate > 100)}</td></tr>`).join('')}</tbody></table></div>
      <p class="fine">예산 항목은 부서를 눌러 들어가 고쳐요. 취소한 거래는 빼고, 행사 지출은 한 번만 셉니다.</p>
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

  // ⑦ 주간 사역 보고
  function weekrep() {
    UI.weekDay = UI.weekDay || today(); const R = OV.weekReport(store, UI.weekDay); const blocks = R.blocks.filter(b => (did() ? b.id === did() : inScope(b.id)));
    const shown = { ...R, blocks, spent: blocks.reduce((a, b) => a + b.spent, 0) };
    page('', '주간 사역 보고', `${md(R.from)} ~ ${md(R.to)}`, `${tabs('weekrep')}${filterBar()}
      <div class="row noprint ovbar"><div class="mnav"><button data-act="repShift" data-n="-7" aria-label="이전 주">‹</button><b>${esc(md(R.from))} 주</b><button data-act="repShift" data-n="7" aria-label="다음 주">›</button></div><span class="sp"></span><button class="pri" data-act="repCopy">복사</button><button data-act="print">인쇄·PDF</button><button data-act="repCsv">CSV 내보내기</button></div>
      ${blocks.map(b => `<section class="rep dk-${dk(b.id)}"><h2>${esc(b.name)}</h2><dl>${OV.reportLines(b).map(([k, v]) => `<dt>${k}</dt><dd>${v.length ? v.map(x => `<span>${esc(x)}</span>`).join('') : '<span class="nodata">없음</span>'}</dd>`).join('')}</dl></section>`).join('')}
      <p class="fine">전체 지출 ${won(shown.spent)} · ‘완료한 업무’는 MB12.38부터 완료 표시한 날짜로 모아요. ‘확인할 일’은 오늘 기준이에요.</p>`);
    ACT.repCopy = () => copyText(OV.reportText(shown));
    ACT.repCsv = () => download(`포네_주간보고_${R.from}.csv`, toCsv(OV.reportRows(shown)));
  }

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

  const GO = { home: () => 'home', allwork: () => { UI.work.cat = ''; return 'allwork'; }, tasks: () => { UI.work.cat = ''; return 'allwork'; }, plan: () => { UI.planTab = 'cal'; return 'plan'; }, people: () => { UI.peopleTab = 'att'; return 'people'; }, roster: () => { UI.peopleTab = 'roster'; return 'people'; }, events: () => { UI.evFilter = ''; return 'events'; }, money: () => 'money', weekrep: () => 'weekrep', depts: () => 'settings' };
  const goTo = hash => { if (location.hash === '#' + hash) render(); else location.hash = '#' + hash; };
  Object.assign(ACT, {
    ovGo: d => goTo((GO[d.to] || GO.home)()),
    ovDept: d => { UI.dept = String(d.id); try { localStorage.setItem('ms:dept', UI.dept); } catch { /* 저장소 사용 불가 */ } if (d.to === 'people') UI.peopleTab = 'att'; goTo(d.to || 'home'); },
    flt: d => { if (d.id === '') UI.flt.clear(); else { const id = Number(d.id); if (!UI.flt.delete(id)) UI.flt.add(id); } render(); },
    calMode: d => { UI.calMode = d.k; if (d.k === 'week') UI.calDay = today().startsWith(UI.month) ? today() : `${UI.month}-01`; else UI.month = (UI.calDay || today()).slice(0, 7); render(); },
    calShift: d => { UI.calDay = addDays(UI.calDay || today(), Number(d.n)); UI.month = UI.calDay.slice(0, 7); render(); },
    calType: d => { if (!UI.calTypes.delete(d.k)) UI.calTypes.add(d.k); if (UI.calTypes.size === OV.CAL_TYPES.length) UI.calTypes.clear(); render(); },
    attKind: d => { if (d.k === 'custom' && !UI.att.from) [UI.att.from, UI.att.to] = OV.periodRange('month', today()); UI.att.kind = d.k; render(); },
    repShift: d => { UI.weekDay = addDays(UI.weekDay || today(), Number(d.n)); render(); },
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!el.matches || !el.matches('[data-ov]')) return; const v = el.value;
    ({ workcat: () => { UI.work.cat = v; }, worksort: () => { UI.work.sort = v; }, mper: () => { UI.mper = v; }, attfrom: () => { if (v) UI.att.from = v; }, attto: () => { if (v) UI.att.to = v; } })[el.dataset.ov]();
    render();
  });

  return { inScope, filterBar, dashboard, allwork, calendar, attendance, money, ministry, weekrep, eventsByDept, servicesByDept };
}
