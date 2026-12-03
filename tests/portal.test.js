// MB12.41: 자료 포털 · 화면 색상 · 일정 색 · 예배 여러 개 삭제
import test from 'node:test';
import assert from 'node:assert/strict';
import { RESOURCES, MAJORS, RESOURCE_CATEGORIES, PRICES, majorOf } from '../public/js/resources.js';
import { allLinks, filterLinks, relatedLinks, CONTEXTS } from '../public/js/res-portal.js';
import { THEMES, themeVars, eventColor, evCls } from '../public/js/theme.js';
import { createStore, validateState } from '../public/js/store.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('[자료 포털] 분류·필수 정보가 갖춰지고 요청한 추천 사이트가 모두 있다', () => {
  assert.equal(MAJORS.length, 6); assert.equal(new Set(RESOURCE_CATEGORIES).size, RESOURCE_CATEGORIES.length);
  for (const r of RESOURCES) { assert.ok(r.words && r.use && r.checked, r.name); assert.equal(r.major, majorOf(r.sub)); assert.ok(r.price === '' || PRICES.includes(r.price), r.name); }
  const urls = RESOURCES.map(r => r.url).join(' ');
  for (const part of ['bibleproject.com/ko', 'stepbible.org', 'workingpreacher.org', 'ccel.org/fathers', 'riss.kr', 'doaj.org', 'songselect.ccli.com', 'youth.go.kr/youth/eYouth', 'alphakorea.org', 'mhdata.or.kr', 'nts.go.kr/nts/cm', 'hometax.go.kr', 'broso.or.kr', 'mentalhealth.go.kr', 'photopea.com', 'davinciresolve']) assert.ok(urls.includes(part), part);
  assert.equal(RESOURCES.filter(r => r.url === 'https://www.hometax.go.kr/').length, 1);
});
test('[자료 포털] 내 사이트는 그대로 남고, 같은 주소는 합치며, 검색·부서·언어·즐겨찾기로 거른다', () => {
  const mine = [{ id: 1, name: '우리 찬양방', url: 'https://example.org/song', category: '내 사이트', note: '반주 악보', dept_id: 0 }, { id: 2, name: '국세청 메모', url: 'https://hometax.go.kr', category: '행정·회계', sub: '', tags: '영수증', note: '1월에 확인', dept_id: 0 }];
  const list = allLinks(mine, () => '');
  assert.equal(list.length, RESOURCES.length + 1); assert.equal(list.find(r => r.mineId === 2).url, 'https://www.hometax.go.kr/');
  assert.equal(filterLinks(list, { q: '반주 악보' })[0].mineId, 1); assert.ok(filterLinks(list, { q: '영수증' }).some(r => r.mineId === 2));
  assert.ok(filterLinks(list, { dept: '청년부' }).every(r => ['공통', '청년부'].includes(r.audience)));
  assert.ok(filterLinks(list, { lang: 'ko' }).every(r => /한국어/.test(r.langs))); assert.ok(filterLinks(list, { lang: 'abroad' }).every(r => r.abroad));
  assert.deepEqual(filterLinks(list, { fav: true, favs: ['https://www.riss.kr/'] }).map(r => r.url), ['https://www.riss.kr/']);
  assert.ok(filterLinks(list, { major: '예배와 영성', sub: '찬양' }).length >= 3);
});
test('[자료 포털] 업무별 관련 자료: 해당 분류만, 즐겨찾기·주제를 먼저', () => {
  const list = allLinks();
  for (const c of Object.keys(CONTEXTS)) { const r = relatedLinks(list, c); assert.ok(r.length >= 3, c); assert.ok(r.every(x => CONTEXTS[c].includes(x.sub))); }
  assert.equal(relatedLinks(list, 'service', { favs: ['https://ccli.com/'] })[0].url, 'https://ccli.com/');
  assert.match(relatedLinks(list, 'event', { text: '여름성경학교' })[0].words + relatedLinks(list, 'event', { text: '여름성경학교' })[0].name, /성경학교|수련회/);
  assert.ok(relatedLinks(list, 'event', { dept: '청년부' }).every(r => r.audience !== '아동부'));
});
test('[화면 색상] 올리브는 기본값을 쓰고, 다른 색은 모든 바탕·강조 변수를 준다', () => {
  assert.ok(THEMES.length >= 8); assert.deepEqual(themeVars('olive'), {}); assert.deepEqual(themeVars('없음'), {});
  for (const [id] of THEMES.slice(1)) for (const v of Object.values(themeVars(id))) assert.match(v, /^#[0-9a-f]{6}$/);
  assert.equal(eventColor('red'), 'red'); assert.equal(eventColor('x"'), ''); assert.equal(evCls('blue'), ' evc ev-blue'); assert.equal(evCls(''), '');
});
test('[저장] 일정·행사 색, 즐겨찾기, 예배 여러 개 삭제, 내 사이트 태그', () => {
  const s = createStore(mem()); const d = s.depts()[0].id;
  const sid = s.saveSchedule({ dept_id: d, title: '기도회', date: '2026-12-05', color: 'purple' });
  const eid = s.saveEvent({ dept_id: d, title: '성탄잔치', start_date: '2026-12-25', color: '<b>' });
  assert.equal(s.schedule(sid).color, 'purple'); assert.equal(s.ev(eid).color, '');
  assert.equal(s.calendar(d, '2026-12-05', '2026-12-05').find(i => i.type === 'schedule' && i.id === sid).color, 'purple');
  s.toggleFavLink('https://www.riss.kr/'); assert.deepEqual(s.favLinks(), ['https://www.riss.kr/']);
  s.saveLink({ name: 'a', url: 'https://example.org/', sub: '찬양', category: '찬양', tags: '성탄', dept_id: 0 }); assert.equal(s.links(null).at(-1).tags, '성탄');
  assert.doesNotThrow(() => validateState(JSON.parse(JSON.stringify(s.get()))));
  s.toggleFavLink('https://www.riss.kr/'); assert.deepEqual(s.favLinks(), []);
  const ids = s.services(d).slice(0, 2).map(x => x.id); const before = s.get().services.length;
  assert.equal(s.deleteServices([...ids, 999999]), ids.length); assert.equal(s.get().services.length, before - ids.length); assert.ok(!s.get().attendance.some(a => ids.includes(a.service_id)));
});
