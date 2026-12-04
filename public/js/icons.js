// (자동 생성) 데스크톱 앱 renderer/icons.js와 같은 원본. 직접 그린 SVG라 외부 이미지·글꼴·아이콘 라이브러리가 필요 없다.
/* 목회 비서 시각 자산: 업무 아이콘 · 앱 아이콘. 모두 이 프로젝트에서 직접 그린 SVG라 외부 이미지·글꼴·아이콘 라이브러리 없이 쓸 수 있다.
   규칙: 아이콘은 24px 격자·선 1.75px·둥근 끝, 일러스트는 선 2px·납작한 색면(그라데이션·그림자 없음), 팔레트는 포레스트·황토·아이보리·차콜만 사용, 사람 얼굴·사진 느낌의 그림은 쓰지 않는다. */

  const F = '#285540', O = '#926116', I = '#fbfaf5', P = '#f3f0e4', K = '#243830', LN = '#bcb69f';
  const ic = body => `<svg class="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  const IC = {
    home: ic('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
    calendar: ic('<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    plan: ic('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M10 8h5"/>'),
    event: ic('<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>'),
    service: ic('<path d="M12 2v4M10 4h4"/><path d="M12 6l6 5v10H6V11z"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/>'),
    people: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-6 6-6s6 2.6 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c3 .2 5 2.3 5 5.3"/>'),
    money: ic('<rect x="3" y="6" width="18" height="13" rx="1.5"/><path d="M3 10h18M16 15h2"/><path d="M6 6l9-3 1 3"/>'),
    meeting: ic('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>'),
    sync: ic('<path d="M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.3 1.5A3.8 3.8 0 0 1 17.5 18z"/><path d="M12 11v5m-2-2l2 2 2-2"/>'),
    // 상태·동작
    close: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    alert: ic('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.3"/>'),
    search: ic('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    help: ic('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.8 2.3c-.9.5-1.3 1-1.3 1.9M12 17v.3"/>'),
    checkin: ic('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12.5l2.8 2.8L16.5 9.5"/>'),
    // 사이트(웹) 메뉴용
    ministry: ic('<path d="M12 21v-9"/><path d="M12 12c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 15c0-3-2.2-5-6-5 0 3 2.2 5 6 5z"/>'),
    admin: ic('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    church: ic('<path d="M12 2.5v5M9.5 4.8h5M5 21v-9l7-4.5 7 4.5v9M3 21h18M10 21v-4a2 2 0 0 1 4 0v4"/>'),
    community: ic('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    sermon: ic('<path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/><path d="M14 7l3 3"/><path d="M4 20h6"/>'),
    resources: ic('<path d="M5 4h4v16H5zM9 4h4v16H9z"/><path d="M14.5 5.5l3.8-1 3 14.5-3.8 1z"/>'),
    settings: ic('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  };
  // 앱 아이콘: PHŌNĒ(포네) 심볼, 흰 바탕(로고/phone-symbol.svg 원본)
  const APP_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><rect width="256" height="256" rx="48" fill="#FFFFFF"/><g transform="translate(128 128) scale(.25) translate(-641.5 -511.5)" fill="#43512E"><path d="M365 410 Q365 388 380 376 L482 293 V523 L571 577 V692 Q471 666 379 599 Q365 588 365 566Z"/><path d="M571 336 Q571 317 586 302 L785 147 Q807 130 827 143 L899 193 Q918 206 918 229 V480 Q918 501 901 515 L810 582 V339 Q810 327 799 320 L690 260 V792 L571 893Z"/><path fill="#303B23" d="M379 599 L482 523 L571 577 V692 Q474 665 379 599Z M690 582 H810 L690 680Z"/></g></svg>`;
  const PALETTE = { F, O, I, P, K, LN };
export { IC, APP_ICON, PALETTE };
