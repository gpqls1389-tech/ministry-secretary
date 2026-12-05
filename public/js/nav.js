// 메뉴 구성(MB12.37): 업무 성격별로 묶는다. 왼쪽 메뉴·휴대폰 서랍·아래 탭이 같은 목록을 쓴다.
export const NAV_GROUPS = [
  ['사역 관리', ['home', 'search', 'plan', 'events', 'services', 'sermon']],
  ['교인 관리', ['people', 'ministry', 'teacher']],
  ['교회 운영', ['money', 'admin']],
  ['자료 및 소통', ['church', 'community', 'resources']],
  ['환경 설정', ['settings', 'help']],
];
export const NAV_LABEL = { home: '홈', search: '통합 검색', plan: '일정·계획', events: '행사', services: '예배', sermon: '설교', people: '인원·출석', ministry: '부서 사역', teacher: '교사 연동', money: '회계', admin: '행정', church: '우리 교회', community: '커뮤니티', resources: '자료실', settings: '설정', help: '도움말' };
export const NAV_ICON = { teacher: 'people', plan: 'calendar', events: 'event', services: 'service' }; // 나머지는 메뉴 이름과 같은 아이콘
export const TABS = [['home', '홈'], ['plan', '일정'], ['checkin', '출석'], ['services', '예배']]; // 휴대폰 아래 탭(자주 쓰는 것) + 더보기

// 화면 이름 → 메뉴에서 켜 둘 항목
const BASE = { shelf: 'sermon', event: 'events', guides: 'events', season: 'events', service: 'services', worship: 'services', att: 'services', checkin: 'services', curricula: 'services', curriculum: 'services', brief: 'services', schedule: 'plan', annual: 'plan', asset: 'admin', assets: 'admin', doc: 'admin', report: 'money', handover: 'settings', cshare: 'church', cpost: 'church', post: 'community', dm: 'community', chat: 'community', allwork: 'home', weekrep: 'home', dups: 'people' };
export const baseOf = view => BASE[view] || view;
export const tabOf = view => (view === 'att' || view === 'checkin' ? 'checkin' : baseOf(view));
