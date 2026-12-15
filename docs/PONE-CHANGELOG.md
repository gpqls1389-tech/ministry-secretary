# 이번 작업 변경 내역 (브랜치 audit/pone-qa-20261215, 배포·병합 안 함)

버전 번호(version.js)·캐시 목록(precache)은 **올리지 않았다**(배포 때 한 번에).

1. **검수 수정 이식** — 사용자 작업 폴더의 미커밋 수정을 main 위에 옮김: 예배 변경 시 반·검색 초기화, 일괄 출석 범위 표시·0명 비활성, 반 버튼 줄바꿈/44px, 로컬 파일 저장 실패 5초 재시도, 설교·순서지 저장 순서, 설교 즉시 저장 중복 제거. (app.js, attsearch.js, localfile.js, sermon-view.js, style.css, 관련 시험 5개)
2. **U-1** 새 사용자 홈·전체 현황 맨 위에 '처음 시작하기' (home-view.js, overview-view.js, style.css)
3. **U-2** 명단이 비면 인원·출석을 명단 탭으로 시작 (app.js)
4. **U-3** 휴대폰 터치 영역 44px (style.css)
5. 시험 `tests/newuser.test.js` 4건 추가, 문서 6종, 스크린샷 3장.
각 항목의 재현·원인·전후 동선은 PONE-UX-REVIEW.md, 저장 점검은 PONE-PROJECT-AUDIT.md.
사용자 폴더에 이미 있는 같은 수정이 나중에 커밋되면 app.js·style.css에서 겹칠 수 있다(동일 내용).
