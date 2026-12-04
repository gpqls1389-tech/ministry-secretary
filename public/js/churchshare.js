// 우리 교회 나눔(Phone-Business 1단계): 내 포네의 자료에서 ‘나눠도 되는 칸’만 골라내고, 받은 자료를 내 포네에 복사본으로 넣는다.
// 화면과 서버가 같은 허용 목록을 쓴다. 여기에 없는 칸(명단·심방·출석·회계·서가·연구 메모·담당자)은 저장되지 않는다.
import { cleanSermon, SERMON_MAX } from './sermon.js';
import { cleanSheet } from './worship.js';
import { cleanLesson, MAX_LESSONS } from './curriculum.js';
import { ADMIN_FORMS, formByKey } from './admin.js';

export const SHARE_KINDS = { sermon: '설교 노트', order: '예배 순서지', curriculum: '교재·교육 계획', event: '행사 준비안', doc: '행정 문서' };
export const SHARE_ICON = { sermon: '✍️', order: '📋', curriculum: '📚', event: '🎪', doc: '🗂️' };
export const SHARE_MAX = 120_000; // 자료 한 건의 JSON 글자 수
export const SHARE_NOTICE = {
  sermon: '제목·본문 참조·원고 단락만 나눠요. 본문 옮겨 적기, 연구 메모, 서가 인용, 연습 기록은 빠져요.',
  order: '순서 전체를 나눠요. 담당자 이름은 고를 때만 들어가요.',
  curriculum: '직접 만든 계획을 나눠 주세요. 출판 교재의 본문은 저작권 때문에 올리면 안 돼요.',
  event: '개요·준비 업무·준비물만 나눠요. 참가자, 담당자, 예산·지출은 빠져요.',
  doc: '문서에 적은 칸이 그대로 보여요. 이름·연락처가 있는지 미리보기에서 확인하세요.',
};

const text = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').slice(0, n);
const line = (v, n) => text(v, n).replace(/\s+/g, ' ').trim();
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

const CLEAN = {
  sermon(d, fail) {
    const s = cleanSermon({ title: d.title, scripture: d.scripture, audience: d.audience, minutes: d.minutes, season: d.season, blocks: d.blocks, core: d.core }, fail);
    return { title: s.title, scripture: s.scripture, audience: s.audience, minutes: s.minutes, season: s.season, core: s.core, blocks: s.blocks };
  },
  order: (d, fail) => cleanSheet(d, fail),
  curriculum(d, fail) {
    const name = line(d.name, 60); if (!name) fail('교재 이름이 없어요.');
    const years = Math.max(1, Math.min(3, Math.trunc(Number(d.years)) || 1));
    const lessons = (Array.isArray(d.lessons) ? d.lessons : []).slice(0, MAX_LESSONS).filter(l => l && Number(l.year) >= 1 && Number(l.year) <= years)
      .map(l => ({ year: Math.trunc(Number(l.year)), no: Math.max(1, Math.min(200, Math.trunc(Number(l.no)) || 1)), ...cleanLesson(l) }));
    return { name, publisher: line(d.publisher, 60), years, lessons, note: text(d.note, 400), source: text(d.source, 400) };
  },
  event(d, fail) {
    const title = line(d.title, 80); if (!title) fail('행사 이름이 없어요.');
    if (!isDate(d.start_date)) fail('행사 시작일이 없어요.');
    const end = isDate(d.end_date) && d.end_date >= d.start_date ? d.end_date : d.start_date;
    return {
      title, type: line(d.type, 20) || '행사', start_date: d.start_date, end_date: end, place: line(d.place, 60), note: text(d.note, 1000),
      tasks: (Array.isArray(d.tasks) ? d.tasks : []).slice(0, 100).map(t => ({ title: line(t && t.title, 120), offset: Number.isInteger(t && t.offset) && Math.abs(t.offset) <= 800 ? t.offset : null })).filter(t => t.title),
      supplies: (Array.isArray(d.supplies) ? d.supplies : []).slice(0, 100).map(x => line(x, 80)).filter(Boolean),
    };
  },
  doc(d, fail) {
    const f = formByKey(d.form); if (!f) fail('서식을 찾을 수 없어요.');
    const values = {};
    for (const x of f.fields) { const v = (d.values || {})[x.k];
      if (x.type === 'note' || v === undefined) continue;
      if (x.type === 'table') values[x.k] = (Array.isArray(v) ? v : []).slice(0, 60).map(r => x.cols.map((_, i) => text(Array.isArray(r) ? r[i] : '', 300)));
      else if (x.type === 'check') values[x.k] = (Array.isArray(v) ? v : []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < x.items.length);
      else values[x.k] = text(v, x.type === 'area' ? 3000 : 200);
    }
    return { title: line(d.title, 80) || f.name, form: f.key, values };
  },
};

export function cleanShare(kind, data, fail = m => { throw new Error(m); }) {
  if (!Object.hasOwn(CLEAN, kind)) fail('나눌 수 없는 자료 종류예요.');
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('자료 형식이 올바르지 않아요.');
  const out = CLEAN[kind](data, fail);
  if (JSON.stringify(out).length > SHARE_MAX) fail('자료가 너무 커요. 나눠서 올려 주세요.');
  return out;
}

// 내 포네에서 나눌 수 있는 자료 목록
export function listSources(store, kind) {
  const S = store.get();
  if (kind === 'sermon') return store.sermons().map(o => ({ id: o.id, key: `sermon-${o.uid || o.id}`, title: o.title }));
  if (kind === 'order') return store.orders().map(o => ({ id: o.id, key: `order-${o.id}`, title: o.title }));
  if (kind === 'curriculum') return store.curricula().map(o => ({ id: o.id, key: `curriculum-${o.id}`, title: o.name }));
  if (kind === 'event') return S.events.slice().sort((a, b) => b.start_date.localeCompare(a.start_date)).map(o => ({ id: o.id, key: `event-${o.id}`, title: `${o.start_date} ${o.title}`, name: o.title }));
  if (kind === 'doc') return store.docs().map(o => ({ id: o.id, key: `doc-${o.id}`, title: o.title }));
  return [];
}

export function buildShare(store, kind, id, opts = {}) {
  const S = store.get(); let d = null;
  if (kind === 'sermon') { const o = store.sermon(id); if (o) d = { ...o, core: opts.core === false ? {} : o.core }; }
  else if (kind === 'order') { const o = store.order(id); if (o) d = { ...o, blocks: o.blocks.map(b => (opts.who || b.kind === 'part' ? b : { ...b, who: '' })) }; }
  else if (kind === 'curriculum') d = store.curriculum(id) || null;
  else if (kind === 'event') {
    const e = S.events.find(x => x.id === id);
    if (e) d = { ...e, tasks: S.tasks.filter(t => t.event_id === id).map(t => ({ title: t.title, offset: t.due ? days(e.start_date, t.due) : null })), supplies: (S.supplies || []).filter(x => x.event_id === id).map(x => x.name) };
  } else if (kind === 'doc') d = store.doc(id);
  if (!d) throw new Error('자료를 찾을 수 없어요.');
  return cleanShare(kind, d);
}

// 읽기 화면·미리보기·개인정보 확인에 같이 쓰는 글 모양
export function shareText(kind, d) {
  const out = [];
  if (kind === 'sermon') {
    out.push(`본문: ${d.scripture || '미정'}${d.minutes ? ` · ${d.minutes}분` : ''}`);
    for (const [k, label] of [['idea', '핵심'], ['apply', '적용'], ['question', '질문']]) if (d.core && d.core[k]) out.push(`${label}: ${d.core[k]}`);
    for (const b of d.blocks) out.push(`\n■ ${b.title || '제목 없는 단락'}${b.min ? ` (${b.min}분)` : ''}${b.outline ? '\n' + b.outline : ''}${b.memo ? '\n' + b.memo : ''}`);
  } else if (kind === 'order') {
    if (d.time) out.push(`${d.time} 시작`); if (d.note) out.push(d.note);
    for (const b of d.blocks) out.push(b.kind === 'part' ? `\n■ ${b.title}` : `· ${b.title}${b.who ? ' — ' + b.who : ''}${b.min ? ` (${b.min}분)` : ''}${b.prep ? ' · 준비: ' + b.prep : ''}${b.memo ? '\n  ' + b.memo : ''}`);
  } else if (kind === 'curriculum') {
    if (d.publisher) out.push(d.publisher); if (d.note) out.push(d.note);
    for (const l of d.lessons) { const rest = Object.entries(l).filter(([k, v]) => k !== 'year' && k !== 'no' && v).map(([, v]) => v); if (rest.length) out.push(`${d.years > 1 ? `${l.year}년차 ` : ''}${l.no}과 · ${rest.join(' · ')}`); }
  } else if (kind === 'event') {
    out.push(`${d.type} · ${d.start_date}${d.end_date !== d.start_date ? ' ~ ' + d.end_date : ''}${d.place ? ' · ' + d.place : ''}`); if (d.note) out.push(d.note);
    if (d.tasks.length) out.push('\n■ 준비 업무', ...d.tasks.map(t => `· ${t.title}${t.offset === null ? '' : t.offset === 0 ? ' (당일)' : ` (${Math.abs(t.offset)}일 ${t.offset < 0 ? '전' : '후'})`}`));
    if (d.supplies.length) out.push('\n■ 준비물', d.supplies.join(', '));
  } else if (kind === 'doc') {
    const f = formByKey(d.form) || ADMIN_FORMS[0];
    for (const x of f.fields) { const v = d.values[x.k]; if (v === undefined) continue;
      if (x.type === 'table') { const rows = v.filter(r => r.some(Boolean)); if (rows.length) out.push(`\n■ ${x.label || ''}`, x.cols.join(' | '), ...rows.map(r => r.join(' | '))); }
      else if (x.type === 'check') { if (v.length) out.push(`${x.label || ''}: ${v.map(i => x.items[i]).join(', ')}`); }
      else if (v) out.push(`${x.label || ''}: ${v}`);
    }
  }
  return out.join('\n').trim();
}

// 받은 자료를 내 포네에 새 항목으로 넣는다(원본과 연결되지 않는 복사본). from은 나눈 사람 이름.
export function importShare(store, kind, data, { deptId, from, startDate } = {}) {
  const d = cleanShare(kind, data); const by = `${from || '교회'} 나눔`; const title = (t, n) => `${t.slice(0, Math.max(1, n - by.length - 3))} · ${by}`;
  if (kind === 'sermon') {
    if ((store.get().sermons || []).length >= SERMON_MAX) throw new Error('설교 노트가 가득 찼어요.');
    return { hash: `#sermon/${store.saveSermon({ ...d, title: title(d.title, 80), titleAuto: false, dept_id: deptId })}` };
  }
  if (kind === 'order') return { hash: `#worship/${store.saveOrder({ ...d, title: title(d.title, 60), dept_id: deptId })}` };
  if (kind === 'curriculum') return { hash: `#curriculum/${store.saveCurriculum({ ...d, name: title(d.name, 60), dept_id: deptId })}` };
  if (kind === 'doc') return { hash: `#doc/${store.saveDoc({ ...d, title: title(d.title, 80), dept_id: deptId })}` };
  const start = isDate(startDate) ? startDate : d.start_date;
  const id = store.saveEvent({ dept_id: deptId, title: title(d.title, 80), type: d.type, start_date: start, end_date: shift(start, days(d.start_date, d.end_date)), place: d.place, note: d.note });
  for (const t of d.tasks) store.addTask(id, t.title, t.offset === null ? null : shift(start, t.offset));
  for (const s of d.supplies) store.addSupply(id, s);
  return { hash: `#event/${id}` };
}
