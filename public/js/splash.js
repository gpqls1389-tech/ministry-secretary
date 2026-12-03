// 시작(로딩) 화면은 이 기기에서 이미 앱에 들어온 적이 있을 때만 보여 준다. 처음 로그인할 때(로그인 화면)는 띄우지 않는다.
try { if (localStorage.getItem('ms:splash') === '1') document.documentElement.classList.add('splash-on'); } catch { /* 저장소를 못 쓰면 로딩 화면 없이 연다 */ }
