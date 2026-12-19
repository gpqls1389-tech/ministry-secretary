// 홈(업무 대시보드)과 출석 시작 화면(MB12.37). app.js에서 필요한 도우미를 ctx로 받아 그린다.
// 홈의 순서: ① 날짜·교회력·부서 ② 오늘의 예배와 출석 ③ 지금 처리할 일(급한 일·할 일) ④ 빠른 실행 ⑤ 이번 주 일정 ⑥ 돌봄·연락 ⑦ 확인·행사 준비, 달력·예산
import { evCls } from './theme.js';
import { churchInfo, churchLabel, GUIDE_STEPS } from './templates.js';
import { addDays, servicesOn, attendanceTarget, attendanceSummary, splitBriefing, careContacts, dueLabel, serviceStatus, hasStarted, missingPrep } from './dashboard.js';
import { workItems } from './overview.js';

const SHOW = 5; // 목록마다 처음 보여 주는 개수. 나머지는 ‘나머지 N건 보기’로 그 자리에서 모두 연다

export function makeHome(ctx) {
  const { store, UI, A, esc, md, dow, pad, won, today, did, dk, allScope, page, barHtml, kstNow, notifyPermission, deptTag, IC, $ } = ctx;
  UI.more = UI.more || new Set();

  const head = (title, n, link = '') => `<header class="lh"><h2>${title}</h2>${n ? `<span class="n">${n}</span>` : ''}${link}</header>`;
  // 긴 목록: 처음 SHOW개 + ‘나머지 N건 보기’ (펼친 상태는 화면을 다시 그려도 유지)
  const list = (key, rows, empty) => {
    if (!rows.length) return `<p class="blank">${empty}</p>`;
    const open = UI.more.has(key); const rest = rows.length - SHOW;
    return rows.slice(0, open ? rows.length : SHOW).join('') + (rest > 0 ? `<button type="button" class="morebtn noprint" data-act="homeMore" data-k="${key}" aria-expanded="${open}">${open ? '접기' : `나머지 ${rest}건 보기`}</button>` : '');
  };

  function serviceRows(todays, services) {
    const S = store.get(); const people = S.people;
    if (!todays.length) {
      const next = services.filter(s => s.date > today() && !s.cancelled).sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)))[0];
      return `<div class="svnone"><p class="blank">오늘은 등록된 예배가 없어요.${next ? ` 다음 예배: <a href="#service/${next.id}">${esc(md(next.date))} ${esc(next.title)}</a>` : ''}</p><div class="row noprint"><button class="pri" data-go="#checkin">다른 날짜 출석</button><button data-act="newService">예배 등록</button></div></div>`;
    }
    return todays.map(s => { const a = attendanceSummary(s, people, S.attendance, today()); const done = a.total > 0 && !a.unrecorded.length; const st = serviceStatus(s, a, today());
      return `<div class="svrow"><span class="tag ${st[0]}">${st[1]}</span><a class="svinfo" href="#service/${s.id}"><b>${esc(s.title)}</b><small>${[s.time, s.place, s.sermon_title].filter(Boolean).map(esc).join(' · ') || '시간 미정'}</small></a>${deptTag(s.dept_id)}<span class="svcount ${done ? 'done' : ''}">${a.recorded ? `출석 ${a.present}/${Math.max(a.total, a.recorded)}${a.unrecorded.length ? ` · 미기록 ${a.unrecorded.length}` : ''}` : `명단 ${a.total}명`}</span><button class="${done ? '' : 'pri'} noprint" data-go="#att/${s.id}">${done ? '출석 현황' : a.recorded ? '출석 이어서' : '출석 체크'}</button></div>`; }).join('');
  }

  // 내가 적은 할 일(부서 홈과 전체 현황이 함께 쓴다)
  function todoSection() {
    const t = today();
    const nowK = kstNow(); const all = store.todos(); const mine = all.filter(x => x.date === t); const past = all.filter(x => x.date < t && !x.done); const openN = mine.filter(x => !x.done).length;
    const todoRow = (x, old) => `<div class="todo ${x.done ? 'done' : ''}"><label class="tchk"><input type="checkbox" data-todo="${x.id}" ${x.done ? 'checked' : ''} aria-label="${esc(x.title)} 완료"></label><span class="tt sp">${esc(x.title)}</span>${x.time ? `<span class="tag ${!x.done && !old && x.time <= nowK.time ? 'warn' : ''}">${esc(x.time)}</span>` : ''}${old ? `<span class="tag">${md(x.date)}</span><button class="sm" data-act="moveTodo" data-id="${x.id}">오늘로</button>` : ''}<button class="sm ghost noprint" data-act="editTodo" data-id="${x.id}">수정</button><button class="sm ghost noprint iconbtn" data-act="delTodo" data-id="${x.id}" aria-label="${esc(x.title)} 삭제">${IC.close}</button></div>`;
    const np = notifyPermission();
    const notif = np === 'granted' ? '바탕화면 알림이 켜져 있어요.' : np === 'denied' ? '바탕화면 알림은 꺼져 있어요(브라우저·앱 설정에서 허용).' : np === 'unsupported' ? '이 환경에서는 화면 팝업으로만 알려요.' : '<button class="sm ghost" data-act="enableNotif">바탕화면 알림 켜기</button>';
    return `<section class="lst" id="todo-box">${head('내가 적은 할 일', openN)}
      <form data-todoform class="todoadd noprint"><input name="title" placeholder="할 일을 적고 Enter" maxlength="120" required aria-label="할 일"><input type="time" name="time" aria-label="알림 시간(선택)" title="시간을 정하면 그 시간에 알려 줘요"><button>추가</button></form>
      ${mine.map(x => todoRow(x, false)).join('') || '<p class="blank">오늘 할 일이 없어요. 위에 적으면 여기에 쌓여요.</p>'}
      ${past.length ? `<details class="small"><summary>지난 할 일 ${past.length}건 (아직 안 끝남)</summary>${past.map(x => todoRow(x, true)).join('')}</details>` : ''}
      <p class="help fine noprint">시간을 정한 할 일은 앱이나 사이트를 열어 둔 동안 알려 드려요. ${notif}</p></section>`;
  }

  function home() {
    const H = store.home(did()); const t = today(); const S0 = store.get(); const year = Number(t.slice(0, 4)); const month = Number(t.slice(5, 7)); const ym = t.slice(0, 7);
    const services = store.services(did()); const todays = servicesOn(services, t);
    // 달력 계산은 한 번만: 이번 달 + 앞으로 7일을 함께 가져와 나눠 쓴다
    const dim = new Date(Date.UTC(year, month, 0)).getUTCDate(); const monthEnd = `${ym}-${pad(dim)}`; const weekEnd = addDays(t, 6);
    const items = store.calendar(did(), `${ym}-01`, weekEnd > monthEnd ? weekEnd : monthEnd, { services: true, lessons: false, birthdays: true });
    const onDay = ds => items.filter(i => i.date <= ds && i.end >= ds);
    const { urgent, check } = splitBriefing(store.briefing(did(), t));
    for (const w of workItems(store, t)) if (['attend', 'consent', 'schedule', 'report'].includes(w.cat) && (!did() || w.deptId === did())) (w.level <= 2 ? urgent : check).push({ pri: w.level, title: w.title, reason: w.detail, detail: '', go: w.href.slice(1) });
    const care = careContacts(store, did(), t);

    // ③ 오늘 일정 + 급한 일
    const sched = onDay(t).filter(i => i.type !== 'service').map(i => `<a class="care" ${i.type === 'birthday' ? `data-act="personCard" data-id="${i.id}"` : `href="#${i.type}/${i.id}"`}><i aria-hidden="true"></i><span><b>${esc(i.title)}</b><small>${[i.time, i.type === 'event' ? '행사' : i.kind || '일정'].filter(Boolean).map(esc).join(' · ')}</small></span></a>`);
    const urgAll = urgent.map(c => `<a class="care p${c.pri}" href="#${c.go}"><i aria-hidden="true"></i><span><b>${esc(c.title)}</b><small>${esc(c.reason)}${c.detail ? ' · ' + esc(c.detail) : ''}</small></span><em class="tag bad">급함</em></a>`);

    const todoHtml = todoSection();

    // B안(MB12.92): 지금 할 일 한 가지를 크게. 오늘 예배의 출석이 남았으면 그것, 없으면 가장 급한 일
    const sums = todays.filter(x => hasStarted(x, t) || store.attendanceOf(x.id).size).map(x => ({ s: x, a: attendanceSummary(x, S0.people, S0.attendance, t) })); // 시작 전 예배는 출석 누락으로 보지 않는다
    const heroOpen = sums.find(x => x.a.total > 0 && x.a.unrecorded.length);
    const heroCovers = sums.length > 0 && sums.every(x => x.a.total > 0);
    let heroHtml = ''; let urgRest = urgent;
    const heroCard = (title, sub, pct, go, btnTxt, pri = true, more = '') => `<section class="lst d-worship d-hero" aria-labelledby="hero-t"><p class="hk">지금 할 일</p><h2 class="ht" id="hero-t">${title}</h2><p class="hs">${sub}</p>${pct === null ? '' : `<div class="hbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="출석 기록 진행"><i style="width:${pct}%"></i></div>`}<div class="row noprint"><button class="${pri ? 'pri ' : ''}hbtn" data-go="${go}">${btnTxt}</button></div>${more}</section>`;
    const otherSv = (cur) => { const o = todays.filter(x => x.id !== cur); return o.length ? `<p class="fine noprint hmore">오늘 예배 ${o.length}개 더: ${o.map(x => `<a href="#service/${x.id}">${esc(x.title)}</a>`).join(' · ')}</p>` : ''; };
    const early = todays.length > 0 && !sums.length;
    if (early) { const s = todays[0]; const miss = missingPrep(s); heroHtml = heroCard(`${esc(s.time)} ${esc(s.title)} ${miss.length ? '준비' : '준비 완료'}`, miss.length ? `비어 있음: ${miss.join(' · ')}` : '본문·설교 제목·순서가 채워졌어요.', null, `#service/${s.id}`, miss.length ? '예배 준비 이어서' : '예배 열기', miss.length > 0, otherSv(s.id)); }
    else if (heroCovers && heroOpen) { const { s, a } = heroOpen; heroHtml = heroCard(`${esc(s.title)} ${a.recorded ? '출석 이어서 기록' : '출석 기록'}`, `명단 ${a.total}명 중 ${a.recorded}명 기록 · 미기록 ${a.unrecorded.length}명`, Math.min(100, Math.round(a.recorded / a.total * 100)), `#att/${s.id}`, `${esc(md(s.date))} ${esc(s.title)} ${a.recorded ? '이어서 기록' : '출석 기록'}`, true, otherSv(s.id)); }
    else if (heroCovers) { const { s, a } = sums[0]; heroHtml = heroCard(`${esc(s.title)} 출석 기록 완료`, `출석 ${a.present}명 · 결석 ${a.absent}명`, 100, `#att/${s.id}`, '출석 현황', false, otherSv(s.id)); }
    else if (!todays.length && urgent.length) { const c = urgent[0]; urgRest = urgent.slice(1); heroHtml = heroCard(esc(c.title), `${esc(c.reason)}${c.detail ? ' · ' + esc(c.detail) : ''}`, null, `#${c.go}`, '열어서 처리'); }

    const heroGo = heroOpen && !early ? `#att/${heroOpen.s.id}` : ''; // 큰 카드에 이미 있는 일은 목록에서 뺀다
    const urg = urgAll.slice(urgent.length - urgRest.length).filter(h => !heroGo || !h.includes(`href="${heroGo}"`));

    // ④ 돌봄·연락
    const careRows = care.map(c => `<button type="button" class="care ${c.over ? 'p1' : ''}" data-act="careOpen" data-id="${c.personId}" data-go-kind="${c.go}" data-dept-id="${c.deptId}"><i aria-hidden="true"></i><span><b>${esc(c.name)}</b><small>${esc(c.reason)}</small></span>${deptTag(c.deptId)}</button>`);
    // ⑤ 확인이 필요한 사역 / 행사 준비 업무
    const checkRows = check.map(c => `<a class="care p${c.pri}" href="#${c.go}"><i aria-hidden="true"></i><span><b>${esc(c.title)}</b><small>${esc(c.reason)}${c.detail ? ' · ' + esc(c.detail) : ''}</small></span></a>`);
    const prepRows = H.tasks.map(k => { const [cls, l] = dueLabel(k.due, t); return `<div class="todo"><label class="tchk"><input type="checkbox" data-task="${k.id}" aria-label="${esc(k.title)} 완료"></label><a class="sp plain" href="#event/${k.event.id}"><div class="tt">${esc(k.title)}</div><div class="mute small">${esc(k.event.title)}${k.assignee ? ' · ' + esc(k.assignee) : ''}</div></a><span class="tag ${cls}">${l}</span></div>`; });

    // ⑥ 달력: PC·태블릿은 이번 달, 휴대폰은 오늘부터 7일
    const week = Array.from({ length: 7 }, (_, n) => { const ds = addDays(t, n); const l = onDay(ds);
      return `<div class="${['wday', n === 0 ? 'today' : '', dow(ds) === '일' ? 'sun' : '', l.length ? '' : 'none'].filter(Boolean).join(' ')}" data-day="${ds}" tabindex="0" role="button" aria-label="${md(ds)} 일정 ${l.length}건 보기"><div class="wh"><b>${Number(ds.slice(8))}</b><span>${n === 0 ? '오늘' : dow(ds)}</span></div><div class="wl">${l.slice(0, 3).map(i => `<span class="wev dk-${dk(i.dept_id)}${evCls(i.color)}">${esc(i.title)}</span>`).join('')}${l.length > 3 ? `<span class="wmore">${l.length - 3}건 더</span>` : ''}${l.length ? '' : '<span class="wmore">일정 없음</span>'}</div></div>`; }).join('');
    const lead = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
    const cells = Array.from({ length: Math.ceil((lead + dim) / 7) * 7 }, (_, n) => { const d = n - lead + 1; if (d < 1 || d > dim) return '<div class="mc out"></div>';
      const ds = `${ym}-${pad(d)}`; const l = onDay(ds);
      return `<div class="${['mc', ds === t ? 'today' : '', dow(ds) === '일' ? 'sun' : ''].filter(Boolean).join(' ')}" data-day="${ds}" tabindex="0" role="button" aria-label="${month}월 ${d}일 일정 ${l.length}건 보기"><b>${d}</b>${l.slice(0, 3).map(i => `<span class="chipev dk-${dk(i.dept_id)}${evCls(i.color)}" title="${esc((i.time ? i.time + ' ' : '') + i.title)}">${esc(i.title)}</span>`).join('')}${l.length > 3 ? `<span class="mcmore">${l.length - 3}건 더</span>` : ''}</div>`; }).join('');
    // 이번 주(오늘부터 7일)는 휴대폰에서 돌봄보다 위에, PC에서는 아래의 달력으로 본다
    const weekHtml = `<section class="homecal d-week">${head('이번 주 일정', '', '<a data-go="#plan">일정·계획 열기</a>')}<div class="week" aria-label="오늘부터 7일">${week}</div></section>`;
    const calHtml = `<section class="homecal homemonth"><div class="lh"><h2>${year}년 ${month}월</h2><a data-go="#plan">일정·계획 열기</a></div><div class="monthp"><div class="mgrid">${['월', '화', '수', '목', '금', '토', '일'].map(w => `<div class="mh">${w}</div>`).join('')}${cells}</div><p class="mlegend">${store.depts().map(x => `<span class="lg dk-${dk(x.id)}"></span>${esc(x.name)}`).join('')}</p></div></section>`;

    // ⑦ 예산·회계
    const totE = H.budget.reduce((a, b) => a + b.expense, 0);
    const monthExp = store.transactions({ deptId: did(), year: UI.year, month }).filter(x => x.kind === 'expense').reduce((a, x) => a + x.amount, 0);
    const budget = H.budget.map(b => `<div class="bud"><div class="row"><b>${esc(b.dept.name)}</b><span class="${b.budget_remaining < 0 ? 'over' : ''}">${b.budget ? `잔액 ${won(b.budget_remaining)}` : '예산 없음'}</span></div>${barHtml(b.expense, b.budget)}</div>`).join('');
    const budgetHtml = `<section class="lst homebud">${head(`${UI.year}년 예산·회계`, '', '<a data-go="#money">회계 보기</a>')}<div class="budgrid">${budget}</div><p class="fine">${month}월 지출 ${won(monthExp)} · 올해 ${won(totE)}</p></section>`;

    // 처음 설정·백업 안내
    const prog = store.guideProgress(); const pending = GUIDE_STEPS.filter(s => !prog[s.key]);
    const fresh = pending.length === GUIDE_STEPS.length && !S0.demo && !S0.people.length; // 아직 아무것도 하지 않은 새 사용자: 맨 위에 펼쳐 다음 행동을 바로 보여 준다
    const guide = pending.length ? `<details class="guide noprint${fresh ? ' fresh' : ''}"${fresh ? ' open' : ''}><summary>처음 시작하기 ${GUIDE_STEPS.length - pending.length}/${GUIDE_STEPS.length}</summary>${pending.slice(0, 3).map(s => `<div class="gstep"><div class="sp"><b>${esc(s.title)}</b><br><span class="mute small">${esc(s.hint)}</span></div><button class="sm" data-go="${s.go}">${esc(s.btn)}</button></div>`).join('')}<button class="sm ghost" data-act="help">도움말 열기</button></details>` : '';
    const sinceExport = store.daysSinceExport();
    const backupNote = !S0.demo && (S0.people.length + S0.events.length + S0.transactions.length > 0) && (sinceExport === null || sinceExport >= 30) ? `<div class="callout warn noprint homenote"><span class="ci">${IC.alert}</span><div class="sp">${sinceExport === null ? '아직 백업 파일을 받은 적이 없어요.' : `마지막 백업 파일이 ${sinceExport}일 전이에요.`} 설정의 ‘내보내기’로 파일을 받아 두세요.</div><button class="sm" data-go="#settings">설정 열기</button></div>` : '';

    // ① 머리글
    const now = churchInfo(t); let adv = null; for (let i = 0; i <= 40; i++) { if (churchInfo(addDays(t, i)).season === '대림절') { adv = i; break; } }
    const seasonOn = now.season === '대림절' || (now.season === '성탄절' && t <= `${t.slice(0, 4)}-12-25`);
    const seasonLink = seasonOn || adv !== null ? `<a class="noprint" href="#season">${seasonOn ? '대림절·성탄절 준비' : adv === 0 ? '오늘부터 대림절' : `대림절까지 ${adv}일`}</a>` : '';
    const scope = UI.dept === 'all' ? allScope() : (store.dept(did()) || {}).name; const overN = H.tasks.filter(k => k.overdue).length;
    const mast = `<h1 class="title"><span class="vh">홈 · </span>${month}월 ${Number(t.slice(8))}일 ${dow(t)}요일</h1><p class="sub"><span class="season"><i class="sdot" aria-hidden="true"></i>${esc(churchLabel(t))}</span><span>${esc(scope)}</span>${overN ? `<b class="late">기한 지난 업무 ${overN}건</b>` : ''}${seasonLink}</p>`;
    // 오늘 예배가 있으면 그 줄의 ‘출석 체크’가 첫 행동이므로 머리글 버튼은 약하게 둔다
    const actions = `<button class="${todays.length ? '' : 'pri'}" data-go="#checkin">출석 체크</button>`;
    const quick = `<section class="lst d-quick noprint">${head('빠른 실행', '')}<div class="quick"><button data-act="newService">예배 등록</button><button data-act="newSchedule">일정 추가</button><button data-act="newEvent">행사 만들기</button><button data-act="newPerson">인원 등록</button><button data-act="newTx">지출 등록</button><button data-act="notice" data-kind="week">안내 문구</button></div></section>`;

    page('', '홈', '', `${backupNote}${fresh ? guide : ''}
    <div class="dash"><div class="dcol">
      ${heroHtml || `<section class="lst d-worship">${head('오늘의 예배와 출석', todays.length || '', '<a data-go="#services">예배 보기</a>')}${serviceRows(todays, services)}</section>`}
      <section class="lst d-today">${head('오늘 일정과 급한 일', sched.length + urg.length || '', '<a data-go="#plan">일정 보기</a>')}${list('today', [...urg, ...sched], '오늘 잡힌 일정이나 급한 업무가 없어요.')}</section>
      <div class="d-todo">${todoHtml}</div>
      </div><div class="dcol">
      ${quick}${weekHtml}
      <section class="lst d-care">${head('돌봄·연락이 필요한 사람', care.length || '')}${list('care', careRows, '지금 연락이 필요한 사람이 없어요.')}</section>
      <section class="lst d-check">${head('확인이 필요한 사역', check.length || '')}${list('check', checkRows, '확인할 사역이 없어요.')}</section>
      <section class="lst d-prep">${head('행사 준비 업무', H.tasks.length || '', '<a data-go="#events">행사 보기</a>')}${list('prep', prepRows, S0.events.length ? '남은 준비 업무가 없어요.' : '행사를 만들 때 ‘예시로 시작’을 고르면 준비 업무와 마감일이 생겨요.')}</section>
      <div class="d-search">${ctx.searchBox()}</div>
    </div></div>
    ${calHtml}${budgetHtml}${fresh ? '' : guide}`, actions);
    $('#main .pagehead').classList.add('home-head'); $('#main .pagehead > div:first-child').innerHTML = mast;
  }

  // 출석 시작(#checkin): 모든 ‘출석 체크’ 버튼과 휴대폰 아래 ‘출석’이 여기로 온다
  function checkin() {
    const services = store.services(did()); const t = today(); const date = UI.checkDate || t; const target = attendanceTarget(services, date); const S = store.get();
    if (date === t && target.type === 'one' && !UI.checkStay) { location.replace(`#att/${target.service.id}`); return; }
    const row = s => { const a = attendanceSummary(s, S.people, S.attendance, today()); return `<a class="pickrow" href="#att/${s.id}"><span class="sp"><b>${esc(s.title)}</b><small>${esc(md(s.date))} ${esc(s.time || '')}</small></span>${deptTag(s.dept_id)}<span class="svcount ${a.total && !a.unrecorded.length ? 'done' : ''}">${a.recorded ? `출석 ${a.present}/${Math.max(a.total, a.recorded)}` : '기록 전'}</span></a>`; };
    const recent = services.filter(s => s.date < t && !s.cancelled).slice(0, 5);
    page('', '출석 체크', date === t ? (target.type === 'many' ? '오늘 예배를 골라 주세요.' : '오늘은 등록된 예배가 없어요.') : `${md(date)} 예배`, `
      <div class="row noprint checkbar"><label class="checkdate">날짜<input type="date" data-checkdate value="${esc(date)}"></label>${date !== t ? '<button data-act="checkToday">오늘</button>' : ''}<span class="sp"></span><button class="${target.list.length ? '' : 'pri'}" data-act="checkNew" data-d="${esc(date)}">이 날짜에 예배 등록</button></div>
      <section class="lst">${target.list.length ? target.list.map(row).join('') : '<p class="blank">이 날짜에는 예배가 없어요. 날짜를 바꾸거나 예배를 등록하세요.</p>'}</section>
      ${recent.length && date === t ? `<section class="lst">${head('지난 예배 출석', '')}${recent.map(row).join('')}</section>` : ''}
      <p class="fine noprint">명단 추가·반 이동·심방 기록은 <a href="#people">인원·출석</a>에서 해요.</p>`);
  }

  return { home, checkin, serviceRows, todoSection };
}
