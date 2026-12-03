// 시작(로딩) 화면. 이 기기에서 앱에 들어온 적이 있을 때만 보여 준다(처음 로그인할 때는 로그인 화면부터).
// 빠르면 약 1.5초 안에 걷히고, 2초를 넘기면 지금 하고 있는 일을, 12초를 넘기면 ‘다시 시도’를 보여 준다.
(function () {
  var root = document.documentElement; var on = false;
  try { on = localStorage.getItem('ms:splash') === '1'; } catch (e) { /* 저장소를 못 쓰면 로딩 화면 없이 연다 */ }
  if (!on) return;
  root.classList.add('splash-on');
  if ((navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2) root.classList.add('splash-lite'); // 낮은 사양: 조각 대신 로고 전체를 한 번에
  var step = ''; var slow = false;
  var el = function (id) { return document.getElementById(id); };
  var paint = function () { if (!slow) return; var m = el('boot-msg'); var s = el('boot-step'); if (m) m.textContent = '사역 공간을 준비하고 있습니다.'; if (s) s.textContent = step; };
  window.mbBoot = function (t) { step = t || ''; paint(); };
  setTimeout(function () { slow = true; paint(); }, 2000);
  setTimeout(function () { var b = el('boot-retry'); if (b) { b.hidden = false; b.addEventListener('click', function () { location.reload(); }); } }, 12000);
})();
