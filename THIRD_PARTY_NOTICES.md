# 제3자 소프트웨어·글꼴 고지

## Pretendard v1.3.9 (웹 글꼴)
- 위치: `public/fonts/pretendard/` (공식 배포본의 변수 글꼴 동적 서브셋, **수정 없이 그대로**)
- 저작권: Copyright (c) 2021, Kil Hyung-jin (https://github.com/orioncactus/pretendard), with Reserved Font Name 'Pretendard'.
  - 구성 요소: Copyright 2014-2021 Adobe (Source Han Sans, Reserved Font Name 'Source'), Copyright (c) 2016 The Inter Project Authors (Reserved Font Name 'Inter'), Copyright 2021 The M+ FONTS Project Authors (Reserved Font Name 'M PLUS 1')
- 라이선스: SIL Open Font License, Version 1.1 — 전문: `public/fonts/pretendard/LICENSE.txt`, FAQ: https://scripts.sil.org/OFL
- 이 프로젝트가 지키는 조건: 저작권 고지와 라이선스 전문을 글꼴과 함께 배포함 / 글꼴을 단독으로 판매하지 않음 / 글꼴을 수정하지 않았고 이름도 바꾸지 않음 / 저작권자의 이름으로 홍보하지 않음
- 화면에서도 `설정 → 글꼴·오픈소스 고지`에 같은 내용을 표시합니다.

## pdf.js (pdfjs-dist) 6.5.438 (PDF 글자 읽기)
- 위치: `public/vendor/pdfjs/` (`pdf.min.mjs`, `pdf.worker.min.mjs`, `cmaps/` — **수정 없이 그대로**)
- 저작권·라이선스: Mozilla 및 pdf.js 기여자, Apache License 2.0 — 전문: `public/vendor/pdfjs/LICENSE.txt`, 출처: https://github.com/mozilla/pdf.js
- 받은 곳: npm 공식 저장소 `pdfjs-dist-6.5.438.tgz` (npm이 제공하는 sha512 무결성 해시와 일치함을 확인)
- 쓰임: `설정 → 일정·계획 → PDF에서 가져오기`에서 PDF의 글자를 **브라우저 안에서만** 읽습니다(PDF를 서버로 보내지 않음).
## 화면 부품 4종 (달력·타임라인·차트·디자인 변수) — 모두 MIT License
받은 곳은 모두 npm 공식 저장소이며, npm이 제공하는 sha512 무결성 해시와 일치함을 확인했습니다. 파일은 **수정 없이 그대로** `public/vendor/` 에 두었고, 자동 테스트가 파일이 바뀌지 않았는지(SHA-256) 확인합니다. 각 폴더의 `LICENSE.txt` 가 라이선스 전문입니다.
- **vanilla-calendar-pro 3.4.0** — Copyright (c) 2024 Yury Uvarov, 출처 https://github.com/uvarov-frontend/vanilla-calendar-pro, 위치 `public/vendor/vanilla-calendar-pro/` (`index.mjs`, `index.css`). 쓰임: 날짜 입력칸의 달력 선택(마우스가 있는 기기에서만).
- **frappe-gantt 1.2.2** — Copyright (c) 2024 Frappe Technologies Pvt. Ltd., 출처 https://github.com/frappe/gantt, 위치 `public/vendor/frappe-gantt/` (`frappe-gantt.es.js`, `frappe-gantt.css`). 쓰임: 행사·준비 일정 타임라인(읽기 전용). 이 라이브러리는 제목을 HTML로 그리는 곳이 있어, 사용자가 입력한 글은 항상 이스케이프해서 넘깁니다.
- **uPlot 1.6.32** — Copyright (c) 2022 Leon Sorokin, 출처 https://github.com/leeoniya/uPlot, 위치 `public/vendor/uplot/` (`uPlot.esm.js`, `uPlot.min.css`). 쓰임: 예배 화면의 출석 추이 차트.
- **Open Props 1.7.23** — Copyright (c) 2021 Adam Argyle, 출처 https://github.com/argyleink/open-props, 위치 `public/vendor/open-props/` (`sizes.min.css`, `borders.min.css`, `shadows.min.css` 만 사용). 쓰임: 새 화면 부품의 간격·모서리·그림자 값.
## python-hwpx의 빈 문서 틀 (한글 HWPX 파일 만들기)
- 위치: `public/vendor/hwpx/` (`header.xml`, `version.xml`, `settings.xml`, `container.xml`, `container.rdf`, `manifest.xml`)
- 출처: https://github.com/airmang/python-hwpx 의 `src/hwpx/data/Skeleton.hwpx` 를 풀어서 사용. Copyright 2025-2026 airmang, **Apache License 2.0** — 전문: `public/vendor/hwpx/LICENSE.txt`, 고지: `public/vendor/hwpx/NOTICE.txt`
- **바꾼 점**: `header.xml`에 표 테두리(borderFill 3·4), 굵은 글자·제목·작은 글자 모양(charPr 7~9), 가운데·오른쪽·왼쪽 정렬 문단 모양(paraPr 20~22)을 더했습니다. 나머지 파일은 그대로입니다.
- 쓰임: `행정 → 서식`에서 한글(HWPX) 파일을 **브라우저 안에서** 만듭니다(서버로 보내지 않음). 본문(section0.xml)과 ZIP은 `public/js/hwpx.js`가 직접 만듭니다.

## Noto·Nanum 등 내장 한글 글꼴 28종 (MB12.15)
- 위치: `public/fonts/kr/<글꼴>/` (한글·영문 조각만 골라 수정 없이 사용), 각 폴더에 `LICENSE.txt`
- 배포본: Fontsource(npm, https://fontsource.org) — 원본은 Google Fonts. 라이선스: SIL Open Font License, Version 1.1 (영리·비영리 사용·내장·재배포 허용, 글꼴 단독 판매·이름 바꿔 배포 금지, 저작권 고지·라이선스 전문 함께 배포)
- 글꼴: 노토 산스 KR, 나눔고딕, IBM 플렉스 산스 KR, 고딕 A1, 고운돋움, 해바라기, 노토 세리프 KR, 나눔명조, 고운바탕, 함렛, 송명, 블랙한산스, 도현, 주아, 연성, 스타일리시, 싱글데이, 동글, 귀여운 폰트, 키랑해랑, 나눔손글씨 펜·붓, 하이멜로디, 동해독도, 개구, 푸어스토리, 감자꽃, 흑백사진
- 화면에서는 `설정 → 글꼴`에서 라이선스 전문 링크를 함께 표시합니다.

## 화면 디자인 참고 (홈 달력 시안)
- **Calendar Dashboard UI - June 2026** — Jessica Lott, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), 출처 https://www.figma.com/community/file/1636344072110577986 . 홈의 구성(큰 월 달력, 옆 패널, 연한 일정 칩)을 참고해 이 프로젝트의 코드로 새로 작성했어요(구성과 색·글꼴을 바꿨고, 원본 파일·코드·그림은 넣지 않았어요).
- **shadcn/ui** (https://ui.shadcn.com, MIT) — 흑백 단추·가는 선·모서리의 모양을 참고해 직접 작성했어요(라이브러리 코드는 넣지 않았어요).

## Lucide icons 1.93.0

https://lucide.dev — `public/js/icons.js` 의 업무 아이콘.

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
