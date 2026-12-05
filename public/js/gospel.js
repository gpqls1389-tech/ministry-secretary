// 두란노 《가스펠 프로젝트》 목차를 교재(공과)로 바꾸는 순수 함수. 목차 자료는 gospel-data.js에 있다(권·단원·과 제목 수준).
// 과별 성경 본문은 공개 목차에 없어 비워 둔다. 단원 이름(출처에 본문 범위가 함께 적힌 경우 그대로)은 과의 메모에 남긴다.
import { GOSPEL_DATA } from './gospel-data.js';
import { blankLessons } from './curriculum.js';

export const GOSPEL_CHECKED = '2026-12-05';
export const GOSPEL_PUBLISHER = '두란노서원';
export const GOSPEL_HOME = 'https://www.duranno.com/gospelproject/view/curriculum.asp';
const SITE = 'https://www.duranno.com/gospelproject/view/';
export const VOLS_PER_YEAR = 4; // 3년 과정 12권을 차례대로 한 해 4권씩 나눈다(앱에서 정한 나눔)

// books: 공식 ‘커리큘럼’ 페이지에 권마다 적힌 성경 범위
export const GOSPEL_VOLUMES = [
  ['OT01', '구약1', '위대한 시작', '창'], ['OT02', '구약2', '하나님의 구출 계획', '출·레·신'], ['OT03', '구약3', '약속의 땅', '민·수·삿·룻·삼상'],
  ['OT04', '구약4', '왕국의 성립', '삼상·삼하·왕상·욥·전·시·잠'], ['OT05', '구약5', '선지자와 왕', '왕상·왕하·선지서·대하'], ['OT06', '구약6', '돌아온 하나님의 백성', '단·스·에·느·말'],
  ['NT01', '신약1', '위대한 복음', '복음서'], ['NT02', '신약2', '비유와 기적', '복음서'], ['NT03', '신약3', '십자가와 부활', '복음서·행'],
  ['NT04', '신약4', '복음으로 세워진 교회', '행'], ['NT05', '신약5', '하나님의 편지', '서신서'], ['NT06', '신약6', '다시 오실 그리스도', '행·서신서·계'],
].map(([code, short, title, books]) => ({ code, short, title, books }));

// 연령별 교재. kind: 연결할 부서 종류, names: 부서 이름으로 먼저 찾는 말
export const GOSPEL_LINES = [
  { key: 'CH', label: '유치부', kind: 'toddler', dept: '유치부', names: [/유치/, /유아|영아|미취학/], kinds: ['toddler'] },
  { key: 'KL', label: '어린이 저학년', kind: 'kid', dept: '아동부', names: [/저학년|유년/, /아동|초등|어린이|주일학교/], kinds: ['elem', 'kid'] },
  { key: 'KH', label: '어린이 고학년', kind: 'kid', dept: '아동부', names: [/고학년|소년/, /아동|초등|어린이|주일학교/], kinds: ['kid'] },
  { key: 'ST', label: '중고등부', kind: 'teen', dept: '중고등부', names: [/중고등|청소년|학생/, /중등|고등/], kinds: ['teen'] },
  { key: 'AD', label: '청장년(청년부)', kind: 'youth', dept: '청년부', names: [/청년|대학/, /청장년/], kinds: ['youth'] },
];

// 넣을 부서 짐작: 이름 → 종류 차례. 맞는 부서가 없으면 'new'(새로 만들기)
export function gospelDept(lineKey, depts) {
  const line = GOSPEL_LINES.find(l => l.key === lineKey); if (!line) return 0;
  for (const re of line.names) { const d = depts.find(x => re.test(x.name)); if (d) return d.id; }
  for (const k of line.kinds) { const d = depts.find(x => x.kind === k); if (d) return d.id; }
  return 'new';
}

export function gospelUrl(vol, lineKey) {
  const e = GOSPEL_DATA[vol] && GOSPEL_DATA[vol][lineKey]; if (!e) return '';
  if (e.src[0] === 'y') return `https://www.yes24.com/product/goods/${e.src.slice(1)}`;
  if (e.src[0] === 'm') return `https://www.duranno.com/Store/test/item_detail.asp?itm_num=${e.src.slice(1)}`;
  return `${SITE}book_detail.asp?cd=${vol}${lineKey}_${e.src}`;
}
export const gospelSourceName = (vol, lineKey) => ({ y: '예스24 상품 목차', m: '두란노몰 상품 목차' }[(GOSPEL_DATA[vol][lineKey].src)[0]] || '두란노 공식 교재 안내');

// 연령 하나와 고른 권들로 교재 하나를 만든다(권은 항상 구약1→신약6 차례)
export function buildGospel(lineKey, codes) {
  const line = GOSPEL_LINES.find(l => l.key === lineKey); const vols = GOSPEL_VOLUMES.filter(v => (codes || []).includes(v.code));
  if (!line || !vols.length) return null;
  const years = Math.ceil(vols.length / VOLS_PER_YEAR); const lessons = []; const count = {};
  vols.forEach((v, i) => {
    const year = Math.floor(i / VOLS_PER_YEAR) + 1;
    GOSPEL_DATA[v.code][lineKey].units.forEach(([unit, titles], u) => titles.forEach(title => {
      const no = count[year] = (count[year] || 0) + 1;
      lessons.push({ ...blankLessons(1, 1)[0], year, no, title, note: `${v.short} ${v.title}(${v.books}) · ${u + 1}단원 ${unit}` });
    }));
  });
  const range = vols.length === 1 ? vols[0].short : `${vols[0].short}~${vols[vols.length - 1].short}${vols.length < GOSPEL_VOLUMES.indexOf(vols[vols.length - 1]) - GOSPEL_VOLUMES.indexOf(vols[0]) + 1 ? ` 중 ${vols.length}권` : ''}`;
  return {
    name: `가스펠 프로젝트 ${line.label} (${range})`, publisher: GOSPEL_PUBLISHER, years, lessons,
    note: `단원·과 제목만 담은 목차예요(교재 본문·활동은 없어요). 출처: 두란노 《가스펠 프로젝트》 공식 교재 안내, 일부 권은 예스24·두란노몰 상품 목차(${GOSPEL_CHECKED} 확인). 과별 성경 본문은 공개 목차에 없어 비워 뒀어요.${years > 1 ? ' 한 해 4권씩 차례로 나눴어요.' : ''} 교재와 다르면 고쳐 쓰세요.`,
    source: `${SITE}book_list.asp?age=${lineKey}`,
  };
}

// 가스펠 프로젝트에서 만든 교재면 권별 출처 목록을 돌려준다(이름을 바꿔도 남는 source·메모로 알아본다)
export function gospelSources(c) {
  const m = /gospelproject\/view\/book_list\.asp\?age=(CH|KL|KH|ST|AD)$/.exec((c && c.source) || ''); if (!m) return [];
  return GOSPEL_VOLUMES.filter(v => (c.lessons || []).some(l => String(l.note || '').startsWith(`${v.short} `)))
    .map(v => ({ ...v, url: gospelUrl(v.code, m[1]), from: gospelSourceName(v.code, m[1]) }));
}
