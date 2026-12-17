# 포네 입력 화면 점검 (2026-12-17, 브랜치 ux-input-1, 배포 전)

## 고친 것 12건 (P0 0 · P1 1 · P2 9 · P3 2)

| 중요도 | 화면 | 전 | 후 | 확인 |
|---|---|---|---|---|
| P1 | 설교 성경 본문 | `요한복음 1장 9절부터 14절`을 못 읽음 | 읽음 | 자동 테스트 |
| P2 | 휴대폰 입력칸 | 화면별 14~15px 규칙 때문에 16px보다 작음(순서지 36칸) | 모두 16px | 9개 폭 점검 |
| P2 | 설교 본문 예시 | `예: 눅 19:1-10 · 창 1:1-2:3 · 시 23 · 롬 8:1; 요 3:16` | `예: 눅 19:1-10` + 도움말 | 코드 |
| P2 | 순서지 메모 | `메모 — 대본·멘트·주의할 점·성경 본문(개역개정 확인)` | 항목명 `진행 메모`, `예: 찬양 후 바로 대표기도` | 390px 화면 |
| P2 | 순서지 메모 높이 | 고정 2줄 | 적는 만큼 늘어남 | 390px 화면(5줄) |
| P2 | 공과 붙여 넣기 | `1 \| (공과 제목) \| (본문 장·절) \| (암송 구절)` | 실제 예시 2줄, 제목만 필수라고 안내 | 코드 |
| P2 | 메시지 입력 | `메시지 (Enter로 보내기, … 500자까지)` | `메시지 입력`, 키 설명·글자 수 분리 | 화면 미확인 |
| P2 | 생일·문서 날짜 | `YYYY-MM-DD` 직접 입력 | 날짜 선택(옛 형식 값은 글 칸 유지) | 생일 칸만 확인 |
| P2 | 명단 붙여 넣기 | `이름 [탭] 구분 [탭] …` | 실제 예시 2줄 + 열 순서 | 390px 화면 |
| P2 | 자료 검색 Enter | 한글 조합 중에도 실행 | 조합 중에는 무시 | 실제 입력기 미확인 |
| P3 | 순서지 담당 칸 | 너비 110px | 190px | 390px 화면 |
| P3 | 이름 검색칸 | 170px·240px 고정 | 남는 폭까지, 최대 320px | 코드 |

## 화면 폭 점검
320·360·390·412·768·1024·1366·1440·1920px에서 27개 화면(게스트 데이터): 가로 넘침 0, 휴대폰 16px 미만 입력칸 0, 이름 없는 입력칸 0. 대화상자 안과 출석부는 이 자동 점검에 들어가지 않았습니다. 실제 기기는 확인하지 않았습니다.

## 입력 요소 목록 (소스에서 자동 추출, 234개)
항목별 불편 사항·검증까지 사람이 본 목록은 아닙니다. 위 표에 있는 것만 검토·수정했습니다.

| 파일:줄 | 요소 | 종류 | 이름 | 예시 문구 | 접근 이름 | 글자 제한 |
|---|---|---|---|---|---|---|
| app.js:113 | select |  | ${f.k} |  |  |  |
| app.js:114 | input | checkbox | ${f.k} |  |  |  |
| app.js:115 | textarea |  | ${f.k} | ${esc(f.ph \|\| '')} |  |  |
| app.js:116 | input | file | ${f.k} |  |  |  |
| app.js:118 | input | ${f.type \|\| 'text'} | ${f.k} | ${esc(f.ph \|\| '')} |  |  |
| app.js:313 | select |  |  |  |  |  |
| app.js:327 | select |  |  |  |  |  |
| app.js:359 | input | checkbox |  |  |  |  |
| app.js:359 | input | checkbox |  |  |  |  |
| app.js:366 | textarea |  |  | 올해 사역 목표 |  |  |
| app.js:367 | input |  |  | 교육 주제 |  |  |
| app.js:429 | select |  |  |  |  |  |
| app.js:467 | select |  |  |  |  |  |
| app.js:478 | input | checkbox |  |  | 완료 |  |
| app.js:479 | input | checkbox |  |  | 준비 완료 |  |
| app.js:482 | select |  |  |  |  |  |
| app.js:536 | input | checkbox |  |  |  |  |
| app.js:543 | input | checkbox |  |  | ${esc(md(s.date))} ${esc(s.title)} 선택 |  |
| app.js:559 | input | checkbox |  |  | ${esc(p.name)} 출석 |  |
| app.js:603 | input | search |  | 이름으로 찾기 | 출석 명단에서 이름 찾기 |  |
| app.js:631 | input | search |  | 이름으로 찾기 | 출석 명단에서 이름 찾기 |  |
| app.js:642 | input | checkbox |  |  | ${esc(p.name)} ${esc(c.label)} |  |
| app.js:652 | input | checkbox |  |  | ${esc(n.person.name)} ${k} |  |
| app.js:704 | select |  |  |  |  |  |
| app.js:704 | input | date |  |  |  |  |
| app.js:704 | input | date |  |  |  |  |
| app.js:704 | select |  |  |  |  |  |
| app.js:706 | input | checkbox |  |  |  |  |
| app.js:713 | select |  |  |  |  |  |
| app.js:713 | select |  |  |  |  |  |
| app.js:714 | input | checkbox |  |  |  |  |
| app.js:715 | input | checkbox |  |  |  |  |
| app.js:715 | select |  |  |  |  |  |
| app.js:715 | select |  |  |  |  |  |
| app.js:721 | select |  |  |  | ${md(d)} 공과 고정 |  |
| app.js:723 | input | checkbox |  |  |  |  |
| app.js:802 | input | checkbox | pick |  |  |  |
| app.js:802 | textarea |  | ${k} |  |  | 200 |
| app.js:802 | input |  | ${k} |  |  | 160 |
| app.js:833 | input | checkbox | on${i} |  | ${esc(c.name)} 넣기 |  |
| app.js:834 | select |  | dept${i} |  | 부서 |  |
| app.js:835 | select |  | year${i} |  | 몇 년차 |  |
| app.js:836 | input | checkbox | skip${i} |  | 다섯째 주일 비우기 |  |
| app.js:868 | input | file |  |  |  |  |
| app.js:870 | input | file |  |  |  |  |
| app.js:872 | input | checkbox |  |  | 공과 배치 전체 선택 |  |
| app.js:872 | input | checkbox |  |  | ${md(s.date)} 선택 |  |
| app.js:881 | input |  |  |  | ${l.no}과 ${LESSON_FIELDS.find(f => f[0] === k)[1]} | ${k === 'memory' \|\| k === 'supplies' ? 160 : k === 'activity' ? 200 : 80} |
| app.js:886 | textarea |  |  | 1 \| (공과 제목) \| (본문 장·절) \| (암송 구절) |  |  |
| app.js:887 | input | number |  |  | 과 번호 |  |
| app.js:915 | input | checkbox |  |  |  |  |
| app.js:934 | input | search |  | 이름으로 찾기 | 명단에서 이름 찾기 |  |
| app.js:934 | select |  |  |  |  |  |
| app.js:934 | input | checkbox |  |  |  |  |
| app.js:934 | input | checkbox |  |  | 전체 선택 |  |
| app.js:934 | input | checkbox |  |  | ${esc(p.name)} 선택 |  |
| app.js:953 | select |  |  |  | 월 선택 |  |
| app.js:995 | select |  |  |  |  |  |
| app.js:995 | select |  |  |  |  |  |
| app.js:1009 | input | month |  |  | 결산 월 |  |
| app.js:1009 | input | checkbox |  |  |  |  |
| app.js:1033 | textarea |  |  | 예: 새친구 초청 주일 이후 출석이 늘었습니다. 교사가 부족해 두 반을 합쳐 운영했습니다. |  | 3000 |
| app.js:1059 | textarea |  |  | 예: 말씀을 삶으로 살아내는 어린이 |  | 1000 |
| app.js:1073 | input |  |  |  |  |  |
| app.js:1073 | input |  |  | 교사 연락처 등 |  |  |
| app.js:1073 | textarea |  |  |  |  |  |
| app.js:1131 | input | checkbox |  |  |  |  |
| app.js:1161 | input | checkbox |  |  |  |  |
| app.js:1166 | input | file |  |  |  |  |
| app.js:1170 | select |  |  |  |  |  |
| app.js:1171 | select |  |  |  |  |  |
| app.js:1172 | textarea |  |  | 예: 구유 옆에서 양들과 함께 있는 따뜻한 성탄 장면, 부드러운 노란 불빛 |  | 500 |
| app.js:1173 | select |  |  |  |  |  |
| app.js:1219 | input | checkbox | ${f.k} |  |  |  |
| app.js:1219 | textarea |  | ${f.k} |  |  | ${f.max} |
| app.js:1219 | input | ${f.type === 'tel' ? 'tel' : f.type === 'email' ? 'email' : 'text'} | ${f.k} | YYYY-MM-DD |  | ${f.max} |
| app.js:1268 | input |  |  |  |  | 60 |
| app.js:1269 | select |  |  |  |  |  |
| app.js:1270 | select |  |  |  |  |  |
| app.js:1271 | select |  |  |  |  |  |
| app.js:1272 | input | time |  |  |  |  |
| app.js:1273 | textarea |  |  | 예: 대림 첫째 주 · 보라색 초 · 설교자 확인 |  | 600 |
| app.js:1329 | input |  | title |  | 파트 이름 | ${WS.LIMITS.title} |
| app.js:1331 | input |  | title | 순서 이름 | 순서 이름 | ${WS.LIMITS.block} |
| app.js:1332 | input |  | who | 이름 |  | ${WS.LIMITS.who} |
| app.js:1332 | input | number | min | 0 |  |  |
| app.js:1332 | input |  | prep | 예: 대림초, 성냥 |  | ${WS.LIMITS.prep} |
| app.js:1333 | textarea |  | memo | 메모 — 대본·멘트·주의할 점·성경 본문(개역개정 확인) | 메모 | ${WS.LIMITS.memo} |
| app.js:1392 | select |  |  |  |  |  |
| app.js:1399 | input |  |  | YYYY-MM-DD |  | 200 |
| app.js:1401 | textarea |  |  | ${esc(x.hint)} |  | 3000 |
| app.js:1402 | input | checkbox |  |  |  |  |
| app.js:1404 | input |  |  |  | ${esc(`${c} ${ri + 1}줄`)} | 300 |
| app.js:1408 | input |  |  |  |  | 80 |
| app.js:1450 | select |  |  |  |  |  |
| app.js:1451 | textarea |  |  |  |  |  |
| app.js:1453 | input | checkbox |  |  |  |  |
| app.js:1550 | input | date |  |  |  | 40 |
| app.js:1554 | textarea |  |  |  | ${esc(f.label)} | ${HANDOVER_MAX} |
| app.js:1569 | select |  |  |  |  |  |
| app.js:1569 | input | number |  |  |  |  |
| app.js:1570 | input | file |  |  |  |  |
| app.js:1577 | select |  | ${col.k} |  |  |  |
| app.js:1577 | input | ${col.type === 'number' ? 'number' : col.type} | ${col.k} |  |  | 80 |
| app.js:1579 | input | checkbox |  |  | 가져오기 |  |
| app.js:1606 | input |  | label${i} | 예: 말씀 암송 | 항목 ${i + 1} 이름 | 20 |
| app.js:1606 | input | number | points${i} |  | 항목 ${i + 1} 점수 |  |
| app.js:1606 | input | hidden | key${i} |  |  |  |
| app.js:1649 | select |  |  |  |  |  |
| app.js:1704 | textarea |  |  |  |  |  |
| app.js:1709 | select |  |  |  |  |  |
| app.js:1741 | input |  | code |  |  | 6 |
| app.js:1884 | input | file |  |  |  |  |
| app.js:1884 | textarea |  |  | 이름 [탭] 구분 [탭] 부서 [탭] 반·조 [탭] 나이 [탭] 생일 |  |  |
| auth.js:220 | input | password | pin |  |  | 6 |
| auth.js:221 | input | email | email |  |  |  |
| auth.js:222 | input |  | name |  |  | 40 |
| auth.js:222 | input |  | org | 예: 새빛교회 초등부 |  | 60 |
| auth.js:223 | input | password | password |  |  |  |
| auth.js:224 | input |  | code |  |  | 12 |
| auth.js:225 | input | checkbox |  |  |  |  |
| auth.js:226 | input | checkbox |  |  |  |  |
| auth.js:227 | input |  | invite |  |  |  |
| auth.js:227 | input |  | church |  |  | 20 |
| church-view.js:29 | input |  | ${name} |  |  |  |
| church-view.js:70 | textarea |  | body |  |  | 4000 |
| church-view.js:74 | textarea |  | body |  |  | 1000 |
| church-view.js:95 | select |  | kind |  | 자료 종류 |  |
| church-view.js:96 | select |  | dept |  | 부서 |  |
| church-view.js:97 | input |  | q | 제목·설명·이름 검색 | 검색어 | 30 |
| church-view.js:98 | input | checkbox | mine |  |  |  |
| church-view.js:108 | select |  | kind |  |  |  |
| church-view.js:109 | select |  | src |  |  |  |
| church-view.js:110 | input | checkbox | who |  |  |  |
| church-view.js:111 | input | checkbox | core |  |  |  |
| church-view.js:113 | textarea |  | summary | 어떻게 썼는지, 참고 링크(https://…) |  | 1000 |
| church-view.js:114 | select |  | vis |  |  |  |
| church-view.js:134 | select |  | dept |  |  |  |
| church-view.js:154 | input | checkbox | admin |  |  |  |
| community.js:103 | input | search | q | 글 찾기(제목·내용) | 글 찾기 | 30 |
| community.js:127 | input | search | q | 이름·교회·맡은 사역·소개로 찾기 | 사람 찾기 | 30 |
| community.js:138 | input |  | nick | 예: 박OO 전도사 |  | 20 |
| community.js:139 | input |  | church |  |  | 30 |
| community.js:140 | input |  | role | 예: 유치부 교사 |  | 30 |
| community.js:141 | textarea |  | bio |  |  | 200 |
| community.js:142 | input | checkbox | listed |  |  |  |
| community.js:143 | input | checkbox | dm_ok |  |  |  |
| community.js:162 | input |  | name |  |  | 20 |
| community.js:162 | input |  | topic |  |  | 60 |
| community.js:162 | input | checkbox | closed |  |  |  |
| community.js:184 | textarea |  | body | 메시지 (Enter로 보내기, Shift+Enter로 줄바꿈 · 500자까지) | 메시지 | 500 |
| community.js:231 | textarea |  | body | 1000자까지 쓸 수 있어요. 아이들의 개인정보·연락처는 적지 마세요. |  | 1000 |
| community.js:246 | input |  | reason |  |  | 200 |
| community.js:261 | textarea |  | body | 따뜻한 말 한마디를 남겨 주세요(1000자까지) |  | 1000 |
| community.js:280 | input |  | reason | 예: 연락처가 적혀 있어요 |  | 200 |
| community.js:295 | select |  | category |  |  |  |
| community.js:296 | input |  | title | 2~60자 |  | 60 |
| community.js:297 | textarea |  | body | 4000자까지 쓸 수 있어요. 웹 주소(https://…)는 눌러서 열 수 있게 보여요. |  | 4000 |
| console-admin.js:36 | input | search |  |  |  |  |
| console-admin.js:81 | input | password | pw |  |  |  |
| console-admin.js:94 | textarea |  |  | 예: 이번 주 토요일 밤에 점검이 있어요. |  | ${d.max} |
| home-view.js:35 | input | checkbox |  |  | ${esc(x.title)} 완료 |  |
| home-view.js:39 | input |  | title | 할 일을 적고 Enter | 할 일 | 120 |
| home-view.js:39 | input | time | time |  | 알림 시간(선택) |  |
| home-view.js:65 | input | checkbox |  |  | ${esc(k.title)} 완료 |  |
| home-view.js:124 | input | date |  |  |  |  |
| library-view.js:44 | input | search |  | 자료 안에서 낱말 찾기(한국어·영어·헬라어·히브리어) | 자료 낱말 검색 |  |
| library-view.js:78 | input | number |  |  | 위치 번호 |  |
| library-view.js:80 | select |  |  |  | 구분 |  |
| library-view.js:80 | textarea |  |  |  | 기록 내용 |  |
| library-view.js:81 | input |  |  | 예: 눅 19:1-10 | 본문 |  |
| library-view.js:118 | input |  |  | 본문 예: 눅 19:1-10 | 본문 |  |
| library-view.js:118 | input | number |  | ${/\.pdf$/i.test(x.name) ? 'PDF 쪽' : '구역'} | 위치 |  |
| library-view.js:118 | input |  |  | 소제목(선택) | 소제목 |  |
| library-view.js:140 | input | checkbox |  |  |  |  |
| library-view.js:140 | input | checkbox |  |  |  |  |
| library-view.js:140 | input | checkbox |  |  |  |  |
| library-view.js:164 | input |  | ${k} |  |  |  |
| library-view.js:166 | input |  | books |  |  |  |
| library-view.js:166 | input |  | tags |  |  |  |
| library-view.js:167 | input | checkbox | nat |  |  |  |
| library-view.js:168 | input |  | memo |  |  | 300 |
| library-view.js:168 | input | checkbox | public |  |  |  |
| library-view.js:168 | input | checkbox | verified |  |  |  |
| library-view.js:188 | input | file |  |  |  |  |
| library-view.js:188 | input | file |  |  |  |  |
| library-view.js:188 | input | file |  |  |  |  |
| library-view.js:190 | input |  |  | 본문 예: 눅 19:1-10 | 본문 검색 |  |
| library-view.js:190 | input |  |  | 낱말(한국어·영어·헬라어·히브리어) | 낱말 검색 |  |
| library-view.js:191 | input | search |  | 제목·저자·태그 | 서가 검색 |  |
| library-view.js:191 | select |  |  |  | 구약·신약 |  |
| library-view.js:191 | select |  |  |  | 성경 책 |  |
| library-view.js:191 | select |  |  |  | 시리즈 |  |
| library-view.js:191 | select |  |  |  | 연구 성격 |  |
| library-view.js:191 | input | checkbox |  |  |  |  |
| overview-view.js:92 | select |  |  |  |  |  |
| overview-view.js:93 | select |  |  |  |  |  |
| overview-view.js:134 | input | date |  |  |  |  |
| overview-view.js:134 | input | date |  |  |  |  |
| overview-view.js:152 | select |  |  |  |  |  |
| overview-view.js:188 | textarea |  |  |  |  | 20000 |
| overview-view.js:189 | textarea |  |  |  |  | 3000 |
| overview-view.js:218 | select |  |  |  |  |  |
| overview-view.js:218 | select |  |  |  |  |  |
| overview-view.js:233 | input | search |  | 검색어 | 통합 검색어 |  |
| overview-view.js:237 | input | search |  | 교인·예배·설교·행사·일정·문서 검색 | 통합 검색어 |  |
| res-portal.js:67 | input | search |  | 사이트 이름·설명·태그 검색 | 자료 검색 |  |
| res-portal.js:68 | select |  |  |  |  |  |
| res-portal.js:68 | select |  |  |  |  |  |
| sermon-view.js:42 | input | search |  | 제목·본문·주제·주석·신학 낱말 | 설교 검색 |  |
| sermon-view.js:43 | select |  |  |  | 청중 |  |
| sermon-view.js:44 | select |  |  |  | 교회력 |  |
| sermon-view.js:45 | select |  |  |  | 시리즈 |  |
| sermon-view.js:46 | select |  |  |  | 성경 책 |  |
| sermon-view.js:71 | textarea |  |  | ${esc(ph)} |  | ${max} |
| sermon-view.js:72 | input |  |  |  |  |  |
| sermon-view.js:73 | select |  |  |  |  |  |
| sermon-view.js:114 | input |  |  | ${esc(SMN.tempTitle(sm))} (임시 제목) |  | 80 |
| sermon-view.js:142 | select |  |  |  | 설교 형식 |  |
| sermon-view.js:152 | input | checkbox |  |  |  |  |
| sermon-view.js:185 | input |  |  | 예: 112-118 |  | 30 |
| sermon-view.js:185 | input | checkbox |  |  |  |  |
| sermon-view.js:186 | textarea |  |  | 이 주석의 주장을 내 말로 | ${esc(r.title)} 요약 | 600 |
| sermon-view.js:215 | input |  | title | 예: 첫째 대지 |  | 40 |
| sermon-view.js:215 | input | number | min | 0 |  |  |
| sermon-view.js:216 | textarea |  | memo | ${esc(b.guide \|\| '원고')} | 원고 | ${SMN.LIMITS.memo} |
| sermon-view.js:216 | textarea |  | outline | ${esc(b.guide \|\| '이 부분의 요점')} | 요점 | ${SMN.LIMITS.outline} |
| sermon-view.js:332 | select |  |  |  | 구간 이동 |  |
| sermon-view.js:356 | select |  |  |  | 문서 종류 |  |
| teacher-view.js:75 | textarea |  | text |  |  | 400 |
| teacher-view.js:96 | select |  | dept |  |  |  |
| teacher-view.js:97 | select |  | cls |  |  |  |
| teacher-view.js:98 | input |  | name |  |  | 20 |
| teacher-view.js:99 | select |  | role |  |  |  |
