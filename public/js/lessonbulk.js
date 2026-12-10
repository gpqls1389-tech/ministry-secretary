// 공과 일괄 배치·건너뛰기·미루기의 계산만 맡는다(저장하지 않음). 입력은 모두 평범한 값이라 그대로 시험할 수 있다.
// ctx = { today, services: [{ id, date, kind, title, lesson, hold }](한 부서), events: [{ title, start, end }] }

export const STATUS = {
  new: '새로 배치', replace: '기존 공과 교체', keep: '기존 공과 유지', done: '진행한 공과 유지', pin: '공과 고정', special: '특별 공과 고정',
  event: '행사로 제외', hold: '공과 쉼으로 제외', off: '직접 제외', none: '공과 없음',
};
const KOR_DAY = ['일', '월', '화', '수', '목', '금', '토'];
export const dayName = d => KOR_DAY[new Date(d + 'T00:00:00Z').getUTCDay()];
export const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const label = l => (l ? `${l.year > 1 || l.years > 1 ? `${l.year}년차 ` : ''}${l.no ? l.no + '과' : ''}${l.no && l.title ? ' · ' : ''}${l.title || ''}` : '');

// 그날의 예배·행사 요약
export function dayInfo(ctx, date) {
  const here = ctx.services.filter(s => s.date === date);
  const regular = here.find(s => s.kind === 'regular') || null;
  const specials = here.filter(s => s.kind !== 'regular').map(s => s.title);
  const events = (ctx.events || []).filter(e => e.start <= date && e.end >= date).map(e => e.title);
  const hold = !!(regular && regular.hold && !regular.lesson);
  return { regular, specials, events, names: [...specials, ...events], hold, anyService: here.length > 0 };
}

// 후보 날짜에 후보 공과를 한 과씩 놓아 본다.
// o = { dates, excluded:[], included:[], replace:[], pins:{ 'YYYY-MM-DD': { no } | { custom } }, lessons:[선택한 공과 순서대로] }
export function planBulk(ctx, o) {
  const excluded = new Set(o.excluded || []), included = new Set(o.included || []), replace = new Set(o.replace || []);
  const pins = o.pins || {}; const lessons = o.lessons || [];
  const pinnedNo = new Set(Object.values(pins).filter(p => p && p.no != null).map(p => p.no));
  const auto = lessons.filter(l => !pinnedNo.has(l.no)); let i = 0;
  const dates = [...new Set(o.dates || [])].sort(); const rows = [];
  for (const date of dates) {
    const info = dayInfo(ctx, date); const ex = info.regular && info.regular.lesson ? info.regular.lesson : null;
    const row = { date, names: info.names, existing: label(ex), status: '', text: '', lesson: null, write: false, hasExisting: !!ex };
    const pin = pins[date];
    if (ex && date < ctx.today) { row.status = 'done'; row.text = label(ex); }                     // 이미 진행한 공과는 건드리지 않는다
    else if (excluded.has(date)) row.status = 'off';
    else if (!pin && !included.has(date) && info.hold) row.status = 'hold';
    else if (!pin && !included.has(date) && info.names.length) row.status = 'event';
    else if (pin) {
      if (pin.custom != null) { row.status = 'special'; row.lesson = { custom: String(pin.custom) }; row.text = String(pin.custom); }
      else { const l = lessons.find(x => x.no === pin.no); row.status = 'pin'; row.lesson = l ? { ref: l } : null; row.text = label(l); }
      row.write = !!row.lesson;
    } else if (ex && !replace.has(date)) { row.status = 'keep'; row.text = label(ex); }
    else if (i < auto.length) { const l = auto[i++]; row.status = ex ? 'replace' : 'new'; row.lesson = { ref: l }; row.text = label(l); row.write = true; }
    else row.status = 'none';
    rows.push(row);
  }
  return {
    rows, assigned: rows.filter(r => r.write).length,
    noLessonDates: rows.filter(r => r.status === 'none').map(r => r.date), unusedLessons: auto.slice(i),
    changed: rows.filter(r => r.write && r.hasExisting).length,
  };
}

// 이번 회차부터 뒤의 일반 공과를 다음 예배로 한 칸씩 미룬다. 쉬는 날·행사일·특별 공과 날은 건너뛴다.
export function planPostpone(ctx, serviceId) {
  const s = ctx.services.find(x => x.id === serviceId);
  if (!s || !s.lesson) return { error: '이 예배에 배치된 공과가 없어요.' };
  if (s.date < ctx.today) return { error: '이미 진행한 공과는 미룰 수 없어요.' };
  const general = x => x.kind === 'regular' && x.lesson && x.lesson.cid !== 0 && x.date >= s.date;
  const L = ctx.services.filter(general).sort((a, b) => a.date.localeCompare(b.date));
  const open = (x) => x.kind === 'regular' && x.date > s.date && !x.hold && !(x.lesson && x.lesson.cid === 0) && !dayInfo(ctx, x.date).names.length;
  const slots = ctx.services.filter(open).sort((a, b) => a.date.localeCompare(b.date)).map(x => ({ id: x.id, date: x.date }));
  let last = [s.date, ...L.map(x => x.date), ...slots.map(x => x.date)].sort().pop();
  while (slots.length < L.length) {
    let d = addDays(last, 7); while (dayInfo(ctx, d).anyService || dayInfo(ctx, d).names.length) d = addDays(d, 7);
    slots.push({ id: null, date: d, created: true }); last = d;
  }
  const changes = L.map((x, k) => ({ serviceId: x.id, from: x.date, to: slots[k].date, toId: slots[k].id, created: !!slots[k].created, lesson: x.lesson, text: label(x.lesson) }));
  const targets = new Set(changes.map(c => c.to));
  const cleared = L.filter(x => !targets.has(x.date) && x.id !== s.id).map(x => x.date);
  return { source: s, changes, cleared, created: changes.filter(c => c.created).map(c => c.to), lastChange: changes[changes.length - 1] };
}
