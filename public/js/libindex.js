// 개인 주석 색인(MB12.40): 파일에서 글자를 꺼내고, 장·절 표기를 찾아 본문별 색인을 만든다. 화면·저장소와 무관한 계산만 담는다.
// 모두 이 기기 안에서 처리한다. DRM·암호·복사 제한이 걸린 자료는 풀지 않는다.
import { BOOKS, EN_NAMES, parseRefs, overlaps, covers, spanOf, WHOLE } from './scripture.js';

export const SUPPORTED = /\.(pdf|epub|docx|hwpx|txt)$/i;
export const MAX_FILE = 200 * 1024 * 1024;
export const ENTRY_MAX = 8000;
const CHUNK = 2500;

// ----- zip (EPUB·DOCX·HWPX) -----
export function zipEntries(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('압축 형식의 파일이 아니에요(파일이 손상되었거나 암호가 걸려 있을 수 있어요).');
  const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = new Map(); const td = new TextDecoder(); let total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) break;
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), full = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    total += full; if (total > 400 * 1024 * 1024) throw new Error('압축을 푼 크기가 너무 커요.');
    out.set(name, async () => {
      if (flags & 1) throw new Error('암호가 걸린 파일은 읽지 않아요.');
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true); const raw = u8.subarray(start, start + size);
      if (method === 0) return raw; if (method !== 8) throw new Error('지원하지 않는 압축 방식이에요.');
      return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    });
  }
  return out;
}
const read = async (z, name) => (z.has(name) ? new TextDecoder().decode(await z.get(name)()) : '');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' };
const decodeEnt = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, parseInt(e.slice(e[1] === 'x' || e[1] === 'X' ? 2 : 1), e[1] === 'x' || e[1] === 'X' ? 16 : 10) || 32)) : ENT[e.toLowerCase()] ?? m));
const lines = s => decodeEnt(s).split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
// 긴 글을 보기 좋은 구역으로 나눈다(쪽 개념이 없는 형식)
export function chunkLines(all, size = CHUNK) {
  const out = []; let cur = []; let n = 0;
  for (const l of all) { if (n > size && cur.length) { out.push(cur); cur = []; n = 0; } cur.push(l); n += l.length; }
  if (cur.length) out.push(cur); return out;
}
const seg = (list, label, extra = {}) => list.map((ls, i) => ({ n: i + 1, label: label(i + 1), printed: '', lines: ls, ...extra }));

export function decodeText(u8) { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^\ufeff/, ''); } catch { return new TextDecoder('euc-kr').decode(u8); } }
export function txtSegments(text) {
  const t = String(text).replace(/\r\n?/g, '\n');
  const pages = t.includes('\f') ? t.split('\f').map(x => x.split('\n').map(l => l.trim()).filter(Boolean)) : chunkLines(t.split('\n').map(l => l.trim()).filter(Boolean));
  return seg(pages, n => `${n}번째 구역`);
}
export async function docxSegments(u8) {
  const z = zipEntries(u8); const xml = await read(z, 'word/document.xml'); if (!xml) throw new Error('워드 문서(docx)의 본문을 찾지 못했어요.');
  const t = xml.replace(/<w:br [^>]*w:type="page"[^>]*\/>|<w:lastRenderedPageBreak\/>/g, '<w:t>\f</w:t>').replace(/<\/w:p>/g, '<w:t>\n</w:t>');
  const text = (t.match(/<w:t(?: [^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>/g) || []).map(m => (m === '<w:tab/>' ? ' ' : m.replace(/<[^>]+>/g, ''))).join('');
  if (text.includes('\f')) return seg(text.split('\f').map(lines).filter(x => x.length), n => `${n}번째 구역(문서 쪽 나눔 기준)`);
  return seg(chunkLines(lines(text)), n => `${n}번째 구역`);
}
export async function hwpxSegments(u8) {
  const z = zipEntries(u8); const names = [...z.keys()].filter(n => /^Contents\/section\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));
  if (!names.length) throw new Error('한글 문서(hwpx)의 본문을 찾지 못했어요. 배포용·암호 문서는 읽지 않아요.');
  const all = [];
  for (const n of names) { const x = (await read(z, n)).replace(/<\/hp:p>/g, '<hp:t>\n</hp:t>'); all.push(...lines((x.match(/<hp:t(?: [^>]*)?>[\s\S]*?<\/hp:t>/g) || []).map(m => m.replace(/<[^>]+>/g, '')).join(''))); }
  return seg(chunkLines(all), n => `${n}번째 구역`);
}
const joinPath = (base, rel) => { const parts = (base ? base.split('/') : []); for (const s of decodeURIComponent(rel.split('#')[0]).split('/')) { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); } return parts.join('/'); };
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"|\\s${name}\\s*=\\s*'([^']*)'`)) || []).slice(1).find(x => x !== undefined) || '';
export async function epubSegments(u8) {
  const z = zipEntries(u8);
  const enc = await read(z, 'META-INF/encryption.xml'); if (enc && /EncryptedData/.test(enc) && !/obfuscation|idpf\.org\/2008\/embedding/.test(enc)) throw new Error('DRM(복제 방지)이 걸린 전자책은 읽지 않아요. 서지 정보와 직접 색인만 사용할 수 있어요.');
  const root = attr(((await read(z, 'META-INF/container.xml')).match(/<rootfile\b[^>]*>/) || [''])[0], 'full-path'); const opf = await read(z, root); if (!opf) throw new Error('전자책(EPUB)의 구성 정보를 찾지 못했어요.');
  const dir = root.includes('/') ? root.slice(0, root.lastIndexOf('/')) : '';
  const items = new Map((opf.match(/<item\b[^>]*>/g) || []).map(t => [attr(t, 'id'), attr(t, 'href')]));
  const spine = (opf.match(/<itemref\b[^>]*>/g) || []).map(t => items.get(attr(t, 'idref'))).filter(Boolean);
  const out = [];
  for (const [i, href] of spine.entries()) {
    const html = (await read(z, joinPath(dir, href))).replace(/<(head|script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]*(?:epub:type\s*=\s*"pagebreak"|role\s*=\s*"doc-pagebreak")[^>]*>/gi, t => `\f${(attr(t, 'title') || attr(t, 'aria-label') || '').replace(/\D/g, '')}\f`);
    const parts = html.split('\f'); // [글, 쪽번호, 글, 쪽번호, 글 …]
    const title = lines(((html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i) || [])[1] || '').replace(/<[^>]+>/g, ''))[0] || '';
    for (let k = 0; k < parts.length; k += 2) {
      const ls = lines(parts[k].replace(/<\/(p|div|h[1-6]|li|tr|section)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
      if (ls.length) out.push({ n: out.length + 1, label: `${i + 1}번째 장${title ? ` ‘${title.slice(0, 30)}’` : ''}`, printed: k > 0 ? parts[k - 1] : '', lines: ls });
    }
  }
  return out;
}

// 인쇄된 쪽 번호 추정: 위·아래 줄의 숫자와 PDF 쪽의 차이가 여러 쪽에서 똑같을 때만 믿는다.
export function guessPrinted(pages) {
  const cand = pages.map(ls => { const out = []; for (const l of [ls[0], ls[1], ls[ls.length - 1], ls[ls.length - 2]]) { if (!l) continue; const m = l.match(/^[\s\-–|·]*(\d{1,4})[\s\-–|·]*$/) || l.match(/^(\d{1,4})\s{0,3}\D/) || l.match(/\D\s(\d{1,4})$/); if (m && !/\d:\d/.test(l)) out.push(Number(m[1])); } return out; });
  const votes = new Map(); cand.forEach((c, i) => new Set(c.map(v => v - (i + 1))).forEach(d => votes.set(d, (votes.get(d) || 0) + 1)));
  const [best, n] = [...votes].sort((a, b) => b[1] - a[1])[0] || [0, 0];
  if (n < 3 || n < pages.length * 0.25) return pages.map(() => '');
  return pages.map((_, i) => (i + 1 + best > 0 ? String(i + 1 + best) : ''));
}

// ----- 장·절 찾기 -----
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NAME_RE = (() => { const ko = BOOKS.flatMap(b => [b[1], ...b[2]]); const en = EN_NAMES.flat(); return [...new Set([...ko, ...en])].sort((a, b) => b.length - a.length).map(n => esc(n).replace(/ /g, '\\s*')).join('|'); })();
const NUMS = '\\d{1,3}(?:\\s*[:：]\\s*\\d{1,3}[ab]?(?:\\s*[-–—~]\\s*\\d{1,3}[ab]?(?:\\s*[:：]\\s*\\d{1,3})?)?|\\s*[장편](?:\\s*\\d{1,3}\\s*절(?:\\s*[-–—~]\\s*\\d{1,3}\\s*절?)?)?)';
const EXPLICIT = new RegExp(`(?<![가-힣A-Za-z])(?:${NAME_RE})\\.?\\s*${NUMS}`, 'g');
const BARE = /(?<![\d:.])(\d{1,3}):(\d{1,3})[ab]?\s*[-–—~]\s*(\d{1,3})[ab]?(?::(\d{1,3}))?(?![\d:])/g;
export function findRefs(line, book = 0) {
  const out = []; const used = [];
  for (const m of line.matchAll(EXPLICIT)) { const p = parseRefs(m[0]); if (p.refs.length === 1 && !p.errors.length) { out.push({ ...p.refs[0], at: m.index, len: m[0].length, explicit: true }); used.push([m.index, m.index + m[0].length]); } }
  if (book) for (const m of line.matchAll(BARE)) {
    if (used.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const r = m[4] ? { c1: +m[1], v1: +m[2], c2: +m[3], v2: +m[4] } : { c1: +m[1], v1: +m[2], c2: +m[1], v2: +m[3] };
    const p = parseRefs(`${BOOKS[book - 1][1]} ${r.c1}:${r.v1}-${r.c2}:${r.v2}`); if (p.refs.length === 1 && !p.errors.length) out.push({ ...p.refs[0], at: m.index, len: m[0].length, explicit: false });
  }
  return out.sort((a, b) => a.at - b.at);
}
const isHeading = (line, r) => line.length <= 80 && (r.at <= 6 || line.length - (r.at + r.len) <= 3) && !/[.。]$/.test(line.trim());
const entry = (r, seg, kind, title, extra = {}) => ({ book: r.book, c1: r.c1, v1: r.v1, c2: r.c2, v2: r.v2, seg, kind, title: title.slice(0, 80), ...(r.explicit ? {} : { guess: true }), ...extra });
// segments → 색인 항목. books 가 한 권이면 책 이름 없이 ‘19:1-10’만 적힌 제목도 그 책으로 읽되 ‘확인 필요’로 둔다.
export function buildIndex(segments, books = []) {
  const only = books.length === 1 ? books[0] : 0; const out = []; const seen = new Set(); const early = Math.max(15, Math.ceil(segments.length * 0.06));
  for (const s of segments) for (const line of s.lines) for (const r of findRefs(line, only)) {
    const toc = s.n <= early && line.match(/(?:\.{3,}|…|·{3,}|\s)\s*(\d{1,4})$/);
    const tocPage = toc && line.length <= 100 && r.at + r.len < line.length - toc[0].length + 1 ? toc[1] : '';
    const kind = tocPage ? 'toc' : isHeading(line, r) ? 'head' : 'text';
    if (kind === 'text' && !r.explicit) continue;
    const key = `${kind}|${s.n}|${r.book}|${r.c1}|${r.v1}|${r.c2}|${r.v2}`; if (seen.has(key)) continue; seen.add(key);
    out.push(entry(r, s.n, kind, line, tocPage ? { page: tocPage } : {}));
  }
  const heads = out.filter(e => e.kind === 'head').sort((a, b) => a.seg - b.seg);
  // 제목이 다루는 범위의 끝: 같은 책의 뒤 본문을 다루는 다음 제목 앞까지
  heads.forEach((h, i) => { const next = heads.slice(i + 1).find(x => x.book === h.book && x.seg > h.seg && !covers(h, x) && !overlaps(h, x)); if (next) h.end = next.seg - 1 > h.seg ? next.seg - 1 : h.seg; });
  // 목차의 인쇄 쪽 번호를 파일 위치로 바꾼다
  for (const e of out) if (e.kind === 'toc') { const t = segments.find(s => s.printed === e.page); if (t) e.target = t.n; }
  const rank = { head: 0, toc: 1, text: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.seg - b.seg).slice(0, ENTRY_MAX);
}
export const KIND_LABEL = { manual: '직접 색인', head: '제목에서 찾음', toc: '목차에서 찾음 · 확인 필요', text: '본문 중 언급 · 확인 필요' };
export const certain = e => e.kind === 'manual' || (e.kind === 'head' && !e.guess);
// 설교 본문(range 목록)을 다루는 위치. 더 넓은 범위를 다루는 항목도 찾는다. 자료마다 좋은 것부터 limit 개.
export function searchIndex(docs, ranges, { limit = 6 } = {}) {
  const score = (e, r) => ({ manual: 100, head: e.guess ? 70 : 80, toc: 55, text: 20 }[e.kind]) + (covers(e, r) ? 8 : 0) - Math.min(7, spanOf(e) / 1000) - (e.v2 === WHOLE ? 3 : 0);
  return docs.map(d => {
    const hits = [];
    for (const e of d.entries || []) { const r = ranges.find(x => overlaps(e, x)); if (r) hits.push({ ...e, score: score(e, r) }); }
    hits.sort((a, b) => b.score - a.score || a.seg - b.seg);
    const strong = hits.filter(h => h.kind !== 'text'); const list = (strong.length ? [...strong, ...hits.filter(h => h.kind === 'text').slice(0, 2)] : hits).slice(0, limit);
    return { doc: d, hits: list, total: hits.length, score: list.length ? list[0].score : 0 };
  }).filter(x => x.hits.length).sort((a, b) => b.score - a.score);
}

// ----- 낱말 검색(한국어·영어·헬라어·히브리어: 악센트·모음 부호를 빼고 견준다) -----
export const fold = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC').toLowerCase().replace(/ς/g, 'σ');
export function searchText(segments, query, { limit = 20 } = {}) {
  const words = fold(query).split(/\s+/).filter(Boolean); if (!words.length) return [];
  const out = [];
  for (const s of segments) {
    const text = s.lines.join(' '); const f = fold(text); if (!words.every(w => f.includes(w))) continue;
    const line = s.lines.find(l => fold(l).includes(words[0])) || text; const at = Math.max(0, fold(line).indexOf(words[0]) - 40);
    out.push({ seg: s.n, label: s.label, printed: s.printed, snippet: (at ? '…' : '') + line.slice(at, at + 140) + (line.length > at + 140 ? '…' : '') });
    if (out.length >= limit) break;
  }
  return out;
}
