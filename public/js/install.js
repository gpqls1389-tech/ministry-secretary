// 앱으로 설치하기(PWA)와 새 버전 알림.
// 설치한 앱은 별도 프로그램이 아니라 이 사이트를 앱 창으로 여는 것이라, 열 때마다 최신 사이트(버전)를 불러옵니다.
// 로그인한 계정의 데이터는 서버에 있으므로 앱과 브라우저 어디서든 그대로입니다.
let deferred = null;
let installed = false;
if (typeof window !== 'undefined') { // (테스트처럼 브라우저가 아닌 곳에서도 불러올 수 있게)
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; });
}

export const isStandalone = () => !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
export const canPromptInstall = () => !!deferred && !installed;
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  deferred.prompt(); const r = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' })); deferred = null; return r.outcome === 'accepted' ? 'accepted' : 'dismissed';
}

// js/version.js 의 VERSION 값을 읽는다(테스트에서도 쓰는 순수 함수).
export const parseVersion = text => { const m = /export\s+const\s+VERSION\s*=\s*'(MB\d+(?:\.\d+)?)'/.exec(String(text || '')); return m ? m[1] : null; };

// 서버에 올라온 최신 버전을 가져온다. 실패하면 null.
export async function fetchLatestVersion() {
  try { const r = await fetch('js/version.js', { cache: 'no-store' }); if (!r.ok) return null; return parseVersion(await r.text()); } catch (e) { return null; }
}

// 창이 다시 보일 때(최대 30분에 한 번) 새 버전이 있는지 보고, 있으면 onNew(버전)를 부른다. 오래 켜 둔 앱 창이 옛 버전에 머물지 않게 한다.
export function watchUpdates(current, onNew) {
  let last = 0; let told = '';
  const check = async () => { if (Date.now() - last < 30 * 60 * 1000) return; last = Date.now(); const v = await fetchLatestVersion(); if (v && v !== current && v !== told) { told = v; onNew(v); } };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('focus', check);
  setTimeout(check, 5000);
}

// 데스크톱 프로그램(껍데기)이 User-Agent 끝에 붙이는 표식에서 프로그램 버전을 읽는다. 브라우저면 null.
export const desktopVersion = (ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '')) => { const m = /MokhoeBiseoDesktop\/(\d+\.\d+\.\d+)/.exec(String(ua || '')); return m ? m[1] : null; };
// 'a.b.c' 두 개를 비교해 a<b 이면 -1, 같으면 0, a>b 이면 1.
export const cmpSemver = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; } return 0; };

// 휴대폰·태블릿에 설치하는 법(설정에서 연다). 앱 스토어를 거치지 않고 홈 화면에 추가한다.
const SITE = 'ministry-secretary.pages.dev';
export const INSTALL_GUIDES = {
  ios: { title: '아이폰·아이패드에 설치하는 법', note: '무료이고, App Store를 거치지 않아요.', steps: [
    `<b>Safari</b>로 이 사이트(${SITE})를 여세요. 카카오톡 같은 앱 안에서 열었다면 Safari로 다시 열어 주세요.`,
    '<b>공유 버튼</b>(네모에서 위로 화살표가 나가는 모양)을 누르세요. 보이지 않으면 ‘⋯’ 메뉴 안에 있어요.',
    '목록에서 <b>홈 화면에 추가</b>를 고르세요.',
    '오른쪽 위 <b>추가</b>를 누르면 홈 화면에 포네 아이콘이 생겨요.'] },
  galaxy: { title: '갤럭시(휴대폰·탭)에 설치하는 법', note: '무료이고, 스토어에서 파일을 내려받지 않아요.', steps: [
    `<b>삼성 인터넷</b>이나 <b>Chrome</b>으로 이 사이트(${SITE})를 여세요. 카카오톡 같은 앱 안에서 열었다면 둘 중 하나로 다시 열어 주세요.`,
    '<b>삼성 인터넷</b>: 아래쪽 <b>메뉴(≡)</b> → <b>현재 페이지 추가</b>(또는 ‘페이지 추가’) → <b>홈 화면</b>을 고르세요.',
    '<b>Chrome</b>: 오른쪽 위 <b>⋮</b> → <b>홈 화면에 추가</b>(또는 ‘앱 설치’)를 고르세요.',
    '<b>추가</b> 또는 <b>설치</b>를 누르면 홈 화면에 포네 아이콘이 생겨요. 설정에 ‘앱으로 설치’ 버튼이 보이면 그 버튼만 눌러도 돼요.'] },
};
export const installGuideHtml = kind => { const g = INSTALL_GUIDES[kind] || INSTALL_GUIDES.ios; return `<div class="dlg"><h3>${g.title}</h3><ol class="auth-steps">${g.steps.map(x => `<li>${x}</li>`).join('')}</ol><p class="small">${g.note} 아이콘으로 열면 앱처럼 쓰고 항상 최신 화면이 열려요. 처음 열 때 한 번 다시 로그인해야 할 수 있어요.</p><p class="mute small">기기나 브라우저 버전에 따라 메뉴 이름이 조금 다를 수 있어요.</p><div class="dlg-foot"><button class="pri" type="button" data-close>닫기</button></div></div>`; };
