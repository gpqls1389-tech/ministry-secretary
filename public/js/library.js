// 개인 서가의 기기 저장소(MB12.40): 주석 파일·글자·본문 색인·설교 원고 수정 이력을 이 기기의 IndexedDB 에만 둔다.
// 서버로 보내지 않는다. 계정마다 저장소 이름을 나눠 같은 컴퓨터의 다른 계정에는 보이지 않게 한다.
import { SUPPORTED, MAX_FILE, decodeText, txtSegments, docxSegments, hwpxSegments, epubSegments, guessPrinted, buildIndex, searchText } from './libindex.js';
import { itemsToLines } from './pdfimport.js';

export const REV_MAX = 20;
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });

async function loadPdf(data) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data, cMapUrl: new URL('../vendor/pdfjs/cmaps/', import.meta.url).href, cMapPacked: true, isEvalSupported: false, enableXfa: false });
  try { const pdf = await task.promise; return { pdf, close: () => task.destroy().catch(() => {}) }; }
  catch (e) { throw new Error(e && e.name === 'PasswordException' ? '암호가 걸린 PDF는 읽지 않아요.' : 'PDF를 읽지 못했어요. 파일이 손상되었을 수 있어요.'); }
}
// → { segments, status: 'indexed' | 'scan' | 'restricted', pages }
export async function extractSegments(file, u8, onProgress = () => {}) {
  const ext = (file.name.match(/\.(\w+)$/) || [])[1]?.toLowerCase();
  if (ext === 'pdf') {
    const { pdf, close } = await loadPdf(u8.slice());
    try {
      const perm = await pdf.getPermissions().catch(() => null);
      if (perm && !perm.includes(16)) return { segments: [], status: 'restricted', pages: pdf.numPages }; // 복사 제한: 글자를 꺼내지 않는다
      const labels = await pdf.getPageLabels().catch(() => null); const pages = [];
      for (let p = 1; p <= pdf.numPages; p++) { if (p % 10 === 1) onProgress(p, pdf.numPages); const page = await pdf.getPage(p); pages.push(itemsToLines((await page.getTextContent()).items)); page.cleanup(); }
      const own = labels && labels.some((l, i) => l !== String(i + 1)); const guess = own ? labels : guessPrinted(pages);
      const segments = pages.map((lines, i) => ({ n: i + 1, label: `PDF ${i + 1}쪽`, printed: guess[i] || '', lines }));
      const chars = pages.reduce((a, l) => a + l.join('').length, 0);
      return { segments, status: chars < pdf.numPages * 30 ? 'scan' : 'indexed', pages: pdf.numPages };
    } finally { await close(); }
  }
  const segments = ext === 'epub' ? await epubSegments(u8) : ext === 'docx' ? await docxSegments(u8) : ext === 'hwpx' ? await hwpxSegments(u8) : txtSegments(decodeText(u8));
  return { segments, status: segments.length ? 'indexed' : 'scan', pages: segments.length };
}
export const sha256 = async u8 => [...new Uint8Array(await crypto.subtle.digest('SHA-256', u8))].map(b => b.toString(16).padStart(2, '0')).join('');

export function openLibrary(scope = 'local') {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('이 브라우저에서는 기기 저장소를 쓸 수 없어요.')); return; }
    const r = indexedDB.open(`phone-library:${scope}`, 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('docs', { keyPath: 'id' }); d.createObjectStore('pages', { keyPath: 'docId' }); d.createObjectStore('files', { keyPath: 'docId' }); d.createObjectStore('revs', { keyPath: 'key', autoIncrement: true }).createIndex('uid', 'uid'); };
    r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(new Error('기기 저장소를 열지 못했어요(비공개 창이거나 저장이 막혀 있을 수 있어요).')); };
  }));
  const store = async (name, mode = 'readonly') => (await db()).transaction(name, mode).objectStore(name);
  const api = {
    docs: async () => req((await store('docs')).getAll()),
    doc: async id => req((await store('docs')).get(id)),
    putDoc: async d => req((await store('docs', 'readwrite')).put(d)),
    segments: async id => ((await req((await store('pages')).get(id))) || { segments: [] }).segments,
    file: async id => ((await req((await store('files')).get(id))) || {}).blob || null,
    async remove(id) { const tx = (await db()).transaction(['docs', 'pages', 'files'], 'readwrite'); for (const n of ['docs', 'pages', 'files']) tx.objectStore(n).delete(id); await done(tx); },
    async clear() { const tx = (await db()).transaction(['docs', 'pages', 'files', 'revs'], 'readwrite'); for (const n of ['docs', 'pages', 'files', 'revs']) tx.objectStore(n).clear(); await done(tx); },
    // 파일 한 개 등록. 이미 같은 내용의 파일이 있으면 다시 분석하지 않는다(증분 색인).
    async add(file, { title, series = '', books = [], keepFile = true, path = '' } = {}, onProgress) {
      if (!SUPPORTED.test(file.name)) throw new Error('PDF·EPUB·TXT·DOCX·HWPX 파일만 색인할 수 있어요.');
      if (file.size > MAX_FILE) throw new Error('파일이 너무 커요(200MB 이하).');
      const u8 = new Uint8Array(await file.arrayBuffer()); const id = await sha256(u8);
      const have = await api.doc(id); if (have) return { doc: have, duplicate: true };
      const r = await extractSegments(file, u8, onProgress);
      const doc = { id, name: file.name, path: path || file.name, title: title || file.name.replace(SUPPORTED, ''), series, books, size: file.size, pages: r.pages, status: r.status, added: new Date().toISOString().slice(0, 10), hasFile: keepFile, entries: buildIndex(r.segments, books) };
      const tx = (await db()).transaction(['docs', 'pages', 'files'], 'readwrite');
      tx.objectStore('docs').put(doc); tx.objectStore('pages').put({ docId: id, segments: r.segments }); if (keepFile) tx.objectStore('files').put({ docId: id, blob: file });
      await done(tx); return { doc, duplicate: false };
    },
    // 책 분류를 고친 뒤 그 자료만 다시 색인한다. 직접 색인은 남긴다.
    async reindex(id, books) { const d = await api.doc(id); if (!d) return null; d.books = books || d.books; d.entries = [...(d.entries || []).filter(e => e.kind === 'manual'), ...buildIndex(await api.segments(id), d.books)]; await api.putDoc(d); return d; },
    async search(query, ids) { const out = []; for (const d of await api.docs()) { if (ids && !ids.includes(d.id)) continue; const hits = searchText(await api.segments(d.id), query, { limit: 8 }); if (hits.length) out.push({ doc: d, hits }); } return out; },
    // ----- 설교 원고 수정 이력(이 기기) -----
    async revisions(uid) { return (await req((await store('revs')).index('uid').getAll(uid))).sort((a, b) => b.key - a.key); },
    async keepRevision(uid, data, { force = false, now = Date.now() } = {}) {
      const list = await api.revisions(uid); const body = JSON.stringify(data);
      if (list[0] && (list[0].body === body || (!force && now - list[0].at < 5 * 60000))) return false;
      const s = await store('revs', 'readwrite'); s.add({ uid, at: now, body }); for (const old of list.slice(REV_MAX - 1)) s.delete(old.key); return true;
    },
  };
  return api;
}
export async function renderPdfPage(blob, n, canvas, width) {
  const { pdf, close } = await loadPdf(new Uint8Array(await blob.arrayBuffer()));
  try { const page = await pdf.getPage(n); const base = page.getViewport({ scale: 1 }); const scale = (width / base.width) * Math.min(2, window.devicePixelRatio || 1); const vp = page.getViewport({ scale }); canvas.width = vp.width; canvas.height = vp.height; canvas.style.width = width + 'px'; await page.render({ canvasContext: canvas.getContext('2d'), canvas, viewport: vp }).promise; }
  finally { await close(); }
}
