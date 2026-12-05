// 행정 서식: 교회학교에서 자주 쓰는 서식의 항목 정의와 문서 블록(인쇄·한글 파일 공용) 만들기.
// 항목 구성은 교회 서식 예시(행사 계획·결과 보고, 결산, 연간 계획표)와 개인정보 보호법의 동의 고지 항목을 참고해 정리했다.
// type: text | date | area(여러 줄) | table(cols, widths, rows) | check(items) | status(점검 항목) | choice(하나 고르기) | note(고정 문구) | sign(서명 줄) | part(영역 제목) | compare(계획·실제 대조)
// 표시 규칙: head=결재란 앞의 기본 정보, wide=한 줄 전체, opt=작성본에서 비면 접기, fill=손으로 적는 칸(늘 남김), keep=비어도 남김,
//           legacy=예전 문서에 내용이 있을 때만, v2=예전 동의 항목으로 작성한 문서에서는 숨김
// 저장 자료의 호환: 기존 항목의 key와 표의 열 순서는 바꾸지 않는다(새 항목은 새 key로 더한다).
export const ADMIN_CATS = [['plan', '계획·보고'], ['event', '행사'], ['money', '재정'], ['people', '사람·돌봄'], ['ops', '운영']];
const T = (k, label, extra = {}) => ({ k, label, type: 'text', ...extra });
const D = (k, label, extra = {}) => ({ k, label, type: 'date', ...extra });
const A = (k, label, hint = '', extra = {}) => ({ k, label, type: 'area', hint, ...extra });
const TB = (k, label, cols, widths, rows = 5, extra = {}) => ({ k, label, type: 'table', cols, widths, rows, ...extra });
const CH = (k, label, options, extra = {}) => ({ k, label, type: 'choice', options, ...extra });
const NOTE = (k, text, extra = {}) => ({ k, type: 'note', text, ...extra });
const SIGN = (text, extra = {}) => ({ k: 'sign', type: 'sign', text, ...extra });
const H = { head: true }, HW = { head: true, wide: true };
const APPROVE = ['담당', '부장', '교역자'];
// 예전 동의 항목으로 작성한 문서에 그대로 쓰는 안내(바꾸지 않는다)
export const CONSENT_NOTE = '개인정보 보호법 제15조에 따라 아래 내용을 알려 드립니다. 동의하지 않을 권리가 있으며, 동의하지 않으면 해당 행사·연락 안내를 받기 어려울 수 있습니다. 만 14세 미만은 법정대리인(보호자)이 동의해 주세요(같은 법 제22조의2).';
export const CONSENT_NOTE2 = '개인정보 보호법에 따라 아래 내용을 알려 드립니다. 항목마다 동의 여부를 따로 선택할 수 있으며, 동의하지 않을 권리가 있습니다. 만 14세 미만은 법정대리인(보호자)의 동의가 필요합니다.';
export const AGREE = ['동의함', '동의하지 않음'];
export const EXPENSE_MODES = ['사전 신청', '사후 정산'];
export const PRIVACY_ROWS = [['수집·이용 목적', '교회학교 출석·연락 관리, 행사 안내와 안전 관리'], ['수집 항목', '이름, 생년월일, 학교·학년, 연락처, 보호자 이름·연락처, 주소'], ['보유·이용 기간', '졸업·이동 후 1년(또는 동의 철회 시까지)'], ['동의 거부 권리', '동의하지 않을 수 있으며, 이 경우 연락·행사 안내를 받기 어려울 수 있어요']];
const PI_COLS = ['구분', '수집 항목', '목적', '보유·이용 기간', '거부 시 영향'], PI_W = [18, 25, 19, 16, 22];
const PI = (rows, label = '개인정보 수집·이용 안내') => TB('pi', label, PI_COLS, PI_W, rows.length, { defaults: rows, fixed: true, remember: true, v2: true, hint: '교회의 실제 운영(항목·목적·보유 기간·거부 시 영향)에 맞게 확인하고 고쳐 쓰세요. 고친 내용은 다음에 만드는 같은 서식에 이어집니다.' });
const PI_EVENT = [['일반 개인정보', '참가자 이름·생년월일·학교·학년, 보호자 이름·관계·연락처, 비상 연락처', '참가 접수, 인솔과 연락', '행사 종료 후 1개월', '참가 접수가 어려울 수 있음'], ['건강정보(민감정보)', '알레르기, 복용 약, 건강상 주의할 점', '안전 관리와 응급 대응', '행사 종료 후 1개월', '참가할 수 있으나 맞춤 안전 조치가 어려울 수 있음'], ['사진·영상(선택)', '행사 중 촬영한 얼굴과 활동 모습', '교회 안 게시와 사역 기록', '촬영일로부터 1년', '참가에 불이익 없음']];
const PI_NEW = [['일반 개인정보', '이름, 생년월일, 학교·학년, 연락처, 주소, 보호자 이름·연락처', '교회학교 연락과 출석 관리', '졸업·이동 후 1년', '등록과 연락이 어려울 수 있음(예배 참여는 가능)']];
const PI_EXTRA = [['건강정보(민감정보)', '알레르기, 복용 약, 건강상 주의할 점', '안전 관리와 응급 대응', '졸업·이동 후 1년', '맞춤 안전 조치가 어려울 수 있음'], ['사진·영상(선택)', '예배·활동 중 촬영한 얼굴과 모습', '교회 안 게시와 사역 기록', '촬영일로부터 1년', '교회학교 활동에 불이익 없음']];

export const ADMIN_FORMS = [
  { key: 'annual', cat: 'plan', name: '연간 교육 계획서', icon: '📅', use: '새해 사역을 시작하기 전(보통 11~1월) 교육위원회·당회에 내는 부서의 한 해 계획', approve: APPROVE, ctx: 'year',
    fields: [T('year', '연도', H), T('dept', '부서', H), T('pastor', '담당 교역자', H), T('head', '부장', H), T('motto', '표어', { wide: true }), T('verse', '주제 성구', { wide: true, hint: '장·절을 적고 개역개정으로 확인하세요' }),
      A('goals', '교육 목표', '3개 안팎으로'), A('focus', '중점 사역', '예: 말씀 암송, 가정 연계, 새친구 정착'), A('review', '지난해 평가', '잘된 점, 아쉬운 점, 숫자(출석·행사)'),
      T('curriculum', '교육 과정(공과)', { wide: true }), TB('months', '월별 계획', ['월', '교회력·절기', '교육 주제', '행사·사역', '비고'], [8, 19, 24, 37, 12], 12, { fixed: true, preset: Array.from({ length: 12 }, (_, i) => [`${i + 1}월`]), center: [0] }),
      TB('org', '교사 조직·반 편성', ['반', '담임 교사', '인원', '비고'], [20, 34, 10, 36], 6, { center: [2] }), TB('budget', '예산 계획', ['항목', '금액(원)', '내용'], [24, 20, 56], 8, { money: [1], sum: true }),
      A('expect', '기대 효과·기도 제목')] },
  { key: 'monthly', cat: 'plan', name: '월간 사역 보고서', icon: '🗒️', use: '매달 초 지난달 출석·행사·재정·기도 제목을 교육위원회나 담당 교역자에게 보고', approve: APPROVE, ctx: 'month',
    fields: [T('month', '보고 월', H), T('dept', '부서', H), T('writer', '작성자', HW), TB('att', '출석 현황', ['주일', '재적', '출석', '새친구', '비고(공과)'], [13, 11, 11, 12, 53], 5, { center: [0, 1, 2, 3] }),
      TB('events', '주요 사역·행사', ['날짜', '내용', '결과'], [13, 44, 43], 4, { center: [0] }), A('next', '다음 달 일정·계획'), TB('money', '재정', ['구분', '금액(원)', '내용'], [22, 20, 58], 4, { money: [1] }), A('care', '돌봄·심방'), A('pray', '기도 제목')] },
  { key: 'meeting', cat: 'plan', name: '교사 회의록', icon: '🧑‍🤝‍🧑', use: '교사 회의·기도회에서 정한 일을 남기고 다음 회의에서 점검', ctx: 'date',
    fields: [D('date', '회의 날짜', H), T('time', '회의 시간', H), T('place', '장소', H), T('chair', '사회', H), T('writer', '기록', HW), T('attend', '참석자', HW),
      TB('items', '안건별 결정 사항', ['안건', '논의·결정 사항', '담당', '기한'], [26, 46, 14, 14], 6, { center: [2, 3] }),
      A('agenda', '안건', '', { legacy: true }), A('talk', '논의 내용'), A('decide', '결정 사항', '', { legacy: true }),
      TB('todo', '할 일', ['할 일', '담당', '기한'], [62, 19, 19], 5, { legacy: true, center: [1, 2] }), A('pray', '기도 제목')] },
  { key: 'eventPlan', cat: 'event', name: '행사 계획서', icon: '🎯', use: '행사 4~6주 전, 목적·일정·역할·예산·안전 대책을 정리해 결재받을 때', approve: APPROVE, ctx: 'event',
    fields: [T('title', '행사명', HW), T('when', '일시', H), T('place', '장소', H), T('target', '대상', H), T('owner', '책임자', H), T('expected', '예상 인원'), T('budgetPlan', '총예산(원)', { money: true, from: ['budget', 2] }), A('purpose', '목적'),
      TB('schedule', '세부 일정', ['시간', '내용', '담당'], [16, 64, 20], 8, { center: [0, 2] }), A('roles', '역할 분담'), A('prep', '준비물'),
      TB('budget', '예산', ['항목', '내역', '금액(원)'], [22, 56, 22], 6, { money: [2], sum: true }), A('safety', '안전 대책', '인솔 비율, 비상 연락, 보험, 차량, 응급 처치'), A('expect', '기대 효과')] },
  { key: 'eventReport', cat: 'event', name: '행사 결과 보고서', icon: '📝', use: '행사 뒤 2주 안에 참가 인원·경비·평가를 정리해 보고', approve: APPROVE, ctx: 'event',
    fields: [T('title', '행사명', HW), T('when', '일시', H), T('place', '장소', H), T('owner', '책임자', HW),
      T('expected', '예상 인원', { in: 'compare' }), T('count', '실제 참가 인원', { in: 'compare' }), T('budgetPlan', '예산(원)', { money: true, in: 'compare' }), T('spent', '집행액(원)', { money: true, in: 'compare', from: ['money', 1] }),
      { k: 'cmp', type: 'compare', label: '계획 대비 결과', head3: ['구분', '계획', '실제'], rows: [['참가 인원', 'expected', 'count'], ['예산·집행액(원)', 'budgetPlan', 'spent']] },
      A('changed', '계획과 달라진 점'), TB('money', '소요 경비', ['항목', '금액(원)', '비고'], [28, 22, 50], 6, { money: [1], sum: true }), A('good', '잘된 점'), A('bad', '아쉬운 점'), A('next', '다음에 바꿀 점')] },
  { key: 'consentEvent', cat: 'event', name: '참가 신청서·보호자 동의서', icon: '✍️', use: '외부·숙박 행사, 차량 이동이 있을 때 보호자 동의를 받기', ctx: 'event',
    fields: [T('title', '행사명', HW), T('when', '일시', HW), T('place', '장소', HW), T('fee', '참가비', H), T('contact', '문의처', H), A('intro', '행사 안내', '일정, 이동 방법, 준비물, 신청 마감'),
      { k: 'p1', type: 'part', text: '보호자 작성 영역' },
      T('child', '참가자 이름', { fill: true }), T('birth', '생년월일', { fill: true }), T('school', '학교·학년', { fill: true }), T('guardian', '보호자 이름(관계)', { fill: true }), T('phone', '보호자 연락처', { fill: true }), T('emergency', '비상 연락처', { fill: true }),
      A('health', '알레르기·건강상 주의할 점', '아래 건강정보 수집에 동의한 경우에만 적어요', { fill: true, lines: 2 }),
      NOTE('n2', CONSENT_NOTE2, { v2: true }), PI(PI_EVENT),
      CH('c_join', '위 행사에 자녀가 참가하는 것', AGREE, { v2: true, consent: true }), CH('c_aid', '응급 상황에서 인솔 교사의 응급 조치와 병원 이송', AGREE, { v2: true, consent: true }),
      CH('c_info', '일반 개인정보 수집·이용', AGREE, { v2: true, consent: true }), CH('c_health', '건강정보(민감정보) 수집·이용', AGREE, { v2: true, consent: true }), CH('c_photo', '(선택) 사진·영상 촬영과 교회 안 게시', AGREE, { v2: true, consent: true }),
      NOTE('n1', CONSENT_NOTE, { legacy: 'consent' }),
      { k: 'agree', label: '동의 항목', type: 'check', legacy: true, consentLegacy: true, items: ['위 행사에 자녀가 참가하는 것에 동의합니다.', '행사 중 응급 상황이 생기면 인솔 교사가 필요한 응급 조치와 병원 이송을 하는 것에 동의합니다.', '개인정보(이름·생년월일·연락처·건강 정보) 수집·이용 — 목적: 행사 운영과 안전 관리 / 보유 기간: 행사 종료 후 1개월', '행사 사진·영상 촬영과 교회 안 게시에 동의합니다(선택).'] },
      SIGN('20      년      월      일          보호자                         (서명)')] },
  { key: 'safety', cat: 'event', name: '행사 안전 점검표', icon: '🦺', use: '행사 1주 전과 당일 아침에 함께 점검', ctx: 'event',
    fields: [T('title', '행사명', HW), T('when', '일시', H), T('checker', '점검자', H), { k: 'items', label: '점검 항목', type: 'status', no: 'items_no', na: 'items_na', items: ['보호자 동의서와 비상 연락처를 모두 받았다', '알레르기·복용 약이 있는 아이와 담당 교사를 정했다', '인솔 교사 수가 충분하다(아이 수에 맞게)', '구급상자·상비약을 챙겼다', '가까운 병원·응급실 위치를 확인했다', '차량·운전자 보험과 안전벨트를 확인했다', '장소의 비상구·위험한 곳을 미리 살폈다', '날씨(더위·추위·비)에 맞는 준비를 했다', '아이를 보호자에게 넘기는 방법(귀가 확인)을 정했다', '행사 보험(여행자 보험 등) 가입 여부를 확인했다'] }, A('note', '특이 사항·미완료 항목의 조치'), SIGN('점검자                         (서명)')] },
  { key: 'incident', cat: 'event', name: '안전사고 보고서', icon: '🚑', use: '다침·분실 등 사고가 났을 때 당일 기록(보호자 연락과 후속 조치 포함)', approve: APPROVE,
    fields: [T('when', '발생 일시', H), T('place', '장소', H), T('who', '관련 인원', H), T('writer', '작성자', H),
      A('what', '① 발생 상황(있는 그대로)', '', { keep: true }),
      T('firstAt', '응급 조치 시각', { in: 'first' }), A('first', '② 응급 조치', '', { keep: true, at: 'firstAt' }),
      T('familyAt', '보호자 연락 시각', { in: 'family' }), A('family', '③ 보호자 연락(받은 사람·내용)', '', { keep: true, at: 'familyAt' }),
      A('after', '④ 후속 조치·재발 방지', '', { keep: true }), TB('log', '후속 처리 기록(시간순)', ['일시', '처리 내용', '담당'], [18, 66, 16], 4, { center: [0, 2] })] },
  { key: 'expense', cat: 'money', name: '지출결의서(예산 청구서)', icon: '🧾', use: '돈을 쓰기 전 청구하거나, 쓴 뒤 영수증을 붙여 정산할 때', approve: APPROVE, ctx: 'none',
    fields: [CH('mode', '구분', EXPENSE_MODES, HW), D('date', '신청일', H), T('dept', '부서', H), T('who', '신청자', H), T('item', '예산 항목', H),
      T('total', '신청액(원)', { money: true }), T('spent', '실제 지출액(원)', { money: true }),
      TB('rows', '사용 내역', ['날짜', '내용', '금액(원)', '증빙'], [13, 54, 20, 13], 6, { money: [2], sum: true, center: [0, 3] }), T('account', '지급 방법', { wide: true, opt: true, hint: '교회 재정 규정에 따라 적어 주세요' }), A('note', '비고'), NOTE('proof', '', { auto: true })] },
  { key: 'settle', cat: 'money', name: '결산 보고서', icon: '📊', use: '분기·연말에 부서의 예산 대비 지출을 보고', approve: APPROVE, ctx: 'year',
    fields: [T('period', '기간', H), T('dept', '부서', H), T('writer', '작성자', HW), TB('summary', '총괄', ['구분', '금액(원)'], [40, 60], 4, { money: [1], preset: [['예산'], ['수입'], ['지출'], ['예산 잔액']] }), TB('cats', '항목별 명세', ['항목', '예산(원)', '지출(원)', '잔액(원)'], [34, 22, 22, 22], 8, { money: [1, 2, 3], sum: true }), A('note', '설명·특이 사항')] },
  { key: 'privacy', cat: 'people', name: '개인정보 수집·이용 동의서', icon: '🔐', use: '새 학기 등록 때 연락처·보호자 정보를 받기 전에', ctx: 'none',
    fields: [T('church', '교회·부서', HW), T('contact', '문의처', { head: true, wide: true, opt: true }), NOTE('n2', CONSENT_NOTE2, { v2: true }), NOTE('n1', CONSENT_NOTE, { legacy: 'consent' }),
      TB('table', '일반 개인정보 수집·이용 내용', ['구분', '내용'], [22, 78], 4, { defaults: PRIVACY_ROWS, fixed: true, remember: true }), PI(PI_EXTRA, '건강정보·사진·영상 안내'),
      { k: 'p1', type: 'part', text: '보호자 작성 영역' }, T('child', '학생 이름', { fill: true }), T('guardian', '보호자 이름(관계)', { fill: true }),
      CH('c_info', '일반 개인정보 수집·이용', AGREE, { v2: true, consent: true }), CH('c_health', '건강정보(민감정보) 수집·이용', AGREE, { v2: true, consent: true }), CH('c_photo', '(선택) 사진·영상 촬영과 교회 안 게시', AGREE, { v2: true, consent: true }),
      { k: 'agree', label: '동의 여부', type: 'check', legacy: true, consentLegacy: true, items: ['위 개인정보 수집·이용에 동의합니다.', '(선택) 건강 정보(알레르기 등)를 안전 관리 목적으로 수집·이용하는 것에 동의합니다.'] },
      SIGN('20      년      월      일          보호자                         (서명)')] },
  { key: 'newcomer', cat: 'people', name: '새친구 등록 카드', icon: '🌱', use: '처음 온 친구를 맞을 때(보호자 동의를 함께 받기)', ctx: 'none',
    fields: [D('date', '처음 온 날', H), T('by', '인도한 사람', H), T('name', '이름', { fill: true }), T('birth', '생년월일', { fill: true }), T('school', '학교·학년', { fill: true }), T('phone', '본인 연락처(있을 때)', { fill: true }),
      T('guardian', '보호자 이름(관계)', { fill: true }), T('gphone', '보호자 연락처', { fill: true }), T('address', '주소', { fill: true, wide: true }), T('reach', '연락 가능한 방법·시간', { wide: true, opt: true }),
      A('likes', '좋아하는 것·기도 제목'), { k: 'p1', type: 'part', text: '보호자 확인' }, NOTE('n2', CONSENT_NOTE2, { v2: true }), PI(PI_NEW), NOTE('n1', CONSENT_NOTE, { legacy: 'consent' }),
      CH('c_info', '교회학교 연락과 출석 관리를 위한 개인정보 수집·이용', AGREE, { v2: true, consent: true }),
      { k: 'agree', label: '동의', type: 'check', legacy: true, consentLegacy: true, items: ['교회학교 연락과 출석 관리를 위한 개인정보 수집·이용에 동의합니다(보유: 졸업·이동 후 1년).'] },
      SIGN('보호자 확인    20      년      월      일          보호자                         (서명)')] },
  { key: 'visit', cat: 'people', name: '심방 보고서', icon: '🏠', use: '가정·전화 심방 뒤 내용과 후속 연락을 남기기', ctx: 'none',
    fields: [D('date', '심방 일시', H), T('who', '대상', H), T('how', '방법(방문·전화 등)', H), T('by', '심방한 사람', H), A('talk', '나눈 이야기'), A('pray', '기도 제목'), D('follow', '후속 연락일', { opt: true, wide: true }), A('next', '후속 연락·필요한 도움')] },
  { key: 'teacher', cat: 'people', name: '교사 봉사 신청서', icon: '🙋', use: '새해 교사 모집 때(11~12월)', ctx: 'none',
    fields: [T('name', '이름', H), T('phone', '연락처', H), T('duty', '직분', H), T('want', '희망 부서·반', H), T('hours', '봉사 가능 시간', { head: true, wide: true, opt: true, hint: '예: 주일 오전, 토요일 오후' }), A('faith', '신앙 고백·봉사 동기'), A('career', '봉사 경력'), { k: 'agree', label: '약속', type: 'check', items: ['교사 기도회·교육에 성실히 참여하겠습니다.', '아이들의 안전과 개인정보를 소중히 지키겠습니다.'] }, SIGN('20      년      월      일          신청자                         (서명)')] },
  { key: 'facility', cat: 'ops', name: '장소·비품 사용 신청서', icon: '🔑', use: '교회 시설·차량·비품을 빌릴 때', approve: ['신청', '관리 담당'], ctx: 'none',
    fields: [T('who', '신청자(부서)', HW), T('when', '사용 일시', { head: true, wide: true, legacy: true }), T('from', '사용 시작', { head: true, opt: true }), T('to', '사용 종료', { head: true, opt: true }), T('place', '장소·비품', H), T('people', '인원', H), T('purpose', '사용 목적', HW), A('note', '요청 사항'), { k: 'agree', label: '확인', type: 'check', items: ['사용 후 정리·원상 복구하겠습니다.', '파손·분실 시 관리 담당에게 바로 알리겠습니다.'] },
      CH('returned', '반납 상태', ['정상 반납', '파손·분실 있음'], { opt: true, inline: true, wide: true }), T('returnNote', '반납 확인(일시·확인자)', { wide: true, opt: true })] },
];
export const formByKey = k => ADMIN_FORMS.find(f => f.key === k);

const emptyRow = f => f.cols.map(() => '');
const fullRow = (f, r) => f.cols.map((_, i) => String((r || [])[i] ?? ''));
// 빈 값: 표는 지정한 줄 수의 빈 칸(기본 문구가 있는 표는 그 문구)
export function blankValues(form) {
  const v = {};
  for (const f of form.fields) {
    if (f.type === 'table') v[f.k] = f.defaults ? f.defaults.map(r => fullRow(f, r)) : Array.from({ length: f.rows }, () => emptyRow(f));
    else if (f.type === 'check') v[f.k] = [];
    else if (f.type === 'status') { v[f.k] = []; v[f.no] = []; v[f.na] = []; }
    else if (f.type === 'text' || f.type === 'date' || f.type === 'area' || f.type === 'choice') v[f.k] = '';
  }
  return v;
}
// 저장 문서에 없는 새 항목은 빈 값으로 채워 읽는다(예전 문서 호환)
export function docValues(form, values = {}) { const v = blankValues(form); for (const k of Object.keys(v)) if (values[k] !== undefined && values[k] !== null) v[k] = values[k]; return v; }
// 입력값 정리(저장·교회 나눔 공용). 서식에 없는 칸은 버린다.
export function cleanValues(form, input = {}, clip = (s, n) => String(s ?? '').slice(0, n)) {
  const base = blankValues(form); const out = {};
  const picks = (v, n) => (Array.isArray(v) ? v : []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < n);
  for (const f of form.fields) {
    if (!(f.k in base)) continue; const v = input[f.k];
    if (f.type === 'table') out[f.k] = (Array.isArray(v) ? v : base[f.k]).slice(0, 60).map(r => f.cols.map((_, i) => clip(Array.isArray(r) ? r[i] : '', 300)));
    else if (f.type === 'check') out[f.k] = picks(v, f.items.length);
    else if (f.type === 'status') { out[f.k] = picks(v, f.items.length); out[f.no] = picks(input[f.no], f.items.length); out[f.na] = picks(input[f.na], f.items.length); }
    else if (f.type === 'choice') out[f.k] = f.options.includes(v) ? v : '';
    else out[f.k] = clip(v, f.type === 'area' ? 3000 : 200);
  }
  return out;
}
export const STATUS_NAMES = { done: '완료', no: '미완료', na: '해당 없음', '': '미점검' };
export const statusOf = (f, v, i) => ((v[f.k] || []).includes(i) ? 'done' : (v[f.no] || []).includes(i) ? 'no' : (v[f.na] || []).includes(i) ? 'na' : '');

// 금액: ‘1,200,000원’처럼 적어도 읽는다. 숫자가 아니면 null(적은 글을 그대로 둔다).
export function parseWon(s) { const t = String(s ?? '').replace(/[,\s원₩]/g, ''); return /^-?\d{1,15}$/.test(t) ? Number(t) : null; }
export const fmtWon = s => { const n = parseWon(s); return n === null ? String(s ?? '') : n.toLocaleString('ko-KR'); };
const rowHas = r => (r || []).some(c => String(c ?? '').trim());
// 열 합계: 내용이 있는 모든 줄의 금액을 읽을 수 있을 때만 낸다(일부만 더한 합계는 보이지 않는다)
export function columnSum(rows, col) {
  const used = (rows || []).filter(rowHas); if (!used.length) return null; let s = 0;
  for (const r of used) { const n = parseWon(r[col]); if (n === null) return null; s += n; }
  return s;
}

// 선택(사전/사후)에 따라 바뀌는 이름·열
export function viewFields(form, values = {}, blank = false) {
  if (form.key !== 'expense') return form.fields;
  const mode = blank ? '' : values.mode || '';
  return form.fields.map(f => {
    if (mode === '사전 신청') {
      if (f.k === 'spent') return { ...f, off: true };
      if (f.k === 'rows') return { ...f, label: '신청 내역', cols: ['예정일', '내용', '예상 금액(원)', '견적·참고'] };
      if (f.k === 'proof') return { ...f, text: '견적서 등 금액을 확인할 수 있는 자료를 붙여 주세요.' };
    } else if (mode === '사후 정산') {
      if (f.k === 'date') return { ...f, label: '정산일' };
      if (f.k === 'total') return { ...f, label: '신청액(원)' };
      if (f.k === 'rows') return { ...f, label: '지출 내역', cols: ['사용일', '내용', '지출액(원)', '영수증'] };
      if (f.k === 'proof') return { ...f, text: '영수증(증빙) 원본을 뒤에 붙여 주세요.' };
    } else if (!blank) {
      if (f.k === 'date') return { ...f, label: '청구일' };
      if (f.k === 'total') return { ...f, label: '청구 금액(원)' };
      if (f.k === 'spent') return { ...f, opt: true };
    } else if (f.k === 'proof') return { ...f, text: '사전 신청은 견적 자료를, 사후 정산은 영수증을 붙여 주세요.' };
    return f;
  });
}
// 지출결의서: 명세 합계와 상단 금액이 맞지 않으면 알릴 말을, 맞으면 null
export function amountCheck(form, values = {}) {
  if (!form || form.key !== 'expense') return null;
  const used = (values.rows || []).filter(rowHas); if (!used.some(r => String(r[2] ?? '').trim())) return null;
  const post = values.mode === '사후 정산'; const label = post ? '실제 지출액' : values.mode ? '신청액' : '청구 금액'; const top = String((post ? values.spent : values.total) ?? '').trim();
  const sum = columnSum(used, 2);
  if (sum === null) return '명세에 금액이 비었거나 숫자가 아닌 줄이 있어 합계를 확인할 수 없어요.';
  const won = n => `${n.toLocaleString('ko-KR')}원`;
  if (!top) return `명세 합계는 ${won(sum)}인데 위의 ${label} 칸이 비어 있어요.`;
  if (parseWon(top) !== sum) return `위의 ${label}(${parseWon(top) === null ? top : won(parseWon(top))})과 명세 합계(${won(sum)})가 달라요.`;
  return null;
}

const box = (on, text) => `${on ? '■' : '□'} ${text}`;
// 문서 블록: title / p / approve(결재) / info(이름표 표) / h / part / table / choices / check / sign
// meta: { title(문서 이름), sub(부서), blank(손으로 쓰는 빈 양식) }
export function formBlocks(form, values = {}, meta = {}) {
  const blank = !!meta.blank; const v = blank ? blankValues(form) : docValues(form, values);
  const fields = viewFields(form, v, blank);
  const legacyConsent = !blank && fields.some(f => f.consentLegacy && v[f.k].length) && !fields.some(f => f.consent && v[f.k]);
  const text = k => String(v[k] ?? '').trim();
  const has = f => f.type === 'table' ? v[f.k].some(rowHas) : f.type === 'check' ? v[f.k].length > 0 : !!text(f.k);
  const shown = f => {
    if (f.off || f.in) return false;
    if (f.legacy === 'consent') return legacyConsent;
    if (f.v2 && legacyConsent) return false;
    if (f.legacy) return !blank && (f.consentLegacy ? legacyConsent : has(f));
    if (!blank && f.opt && !f.fill && !has(f)) return false;
    return true;
  };
  const B = [{ t: 'title', text: String(meta.title || '').trim() || form.name, doc: true }];
  if (meta.sub && !fields.some(f => (f.k === 'dept' || f.k === 'church') && (blank || text(f.k)))) B.push({ t: 'p', text: meta.sub, align: 'right' });

  let info = [], choices = [];
  const flushInfo = () => {
    if (!info.length) return; const rows = [], right = [], tall = blank || info.some(c => c.fill);
    for (let i = 0; i < info.length;) {
      const a = info[i], b = info[i + 1];
      if (a.wide || !b || b.wide) { if (a.money) right.push([rows.length, 1]); rows.push([a.label, a.v]); i += 1; }
      else { if (a.money) right.push([rows.length, 1]); if (b.money) right.push([rows.length, 3]); rows.push([a.label, a.v, b.label, b.v]); i += 2; }
    }
    B.push({ t: 'info', rows, right, tall }); info = [];
  };
  const flushChoices = () => { if (choices.length) { B.push({ t: 'h', text: choices.some(c => c.consent) ? '동의 여부(해당하는 칸에 표시)' : '확인' }, { t: 'choices', rows: choices }); choices = []; } };
  const flush = () => { flushInfo(); flushChoices(); };
  const moneyValue = f => { if (blank) return ''; if (text(f.k)) return fmtWon(text(f.k)); if (f.from) { const s = columnSum(v[f.from[0]], f.from[1]); if (s !== null) return s.toLocaleString('ko-KR'); } return ''; };
  const infoItem = f => ({ label: f.label, wide: f.wide, fill: f.fill, money: f.money, v: f.type === 'choice' ? f.options.map(o => box(v[f.k] === o, o)).join('     ') : f.money ? moneyValue(f) : String(blank ? '' : v[f.k] || '') });

  const place = f => {
    if (f.type === 'text' || f.type === 'date' || (f.type === 'choice' && (f.head || f.inline))) { flushChoices(); info.push(infoItem(f)); return; }
    if (f.type === 'choice') { flushInfo(); choices.push({ text: f.label, options: f.options, value: v[f.k], consent: !!f.consent }); return; }
    flush();
    if (f.type === 'note') { if (f.text) B.push({ t: 'p', text: f.text, small: true }); }
    else if (f.type === 'part') B.push({ t: 'part', text: f.text });
    else if (f.type === 'sign') B.push({ t: 'sign', text: f.text });
    else if (f.type === 'area') {
      const body = blank ? '' : String(v[f.k] || '').replace(/\s+$/, ''); const at = f.at ? text(f.at) : '';
      const head = f.at ? `${f.label}    시각: ${blank ? '' : at || '기록 없음'}` : f.label;
      if (body) B.push({ t: 'h', text: head }, { t: 'p', text: body });
      else if (blank || f.keep || f.fill || at) B.push({ t: 'h', text: head }, { t: 'p', text: '', box: true, lines: f.lines || 4 });
    } else if (f.type === 'table') {
      let rows = (blank && !f.defaults ? Array.from({ length: f.rows }, (_, i) => (f.preset || [])[i] || []) : v[f.k]).map(r => fullRow(f, r));
      // 달 이름처럼 줄 자체에 뜻이 있는 표는 줄과 이름을 지킨다
      if (f.preset && f.fixed) rows = f.preset.map((p, i) => (rows[i] || emptyRow(f)).map((c, ci) => c || p[ci] || '')).concat(rows.slice(f.preset.length));
      if (!blank && !f.fixed) { while (rows.length && !rowHas(rows[rows.length - 1])) rows.pop(); if (!rows.length) return; }
      const money = f.money || []; let foot = null;
      if (f.sum) {
        const sums = money.map(c => (blank ? null : columnSum(rows, c)));
        if (blank || sums.some(s => s !== null)) { foot = f.cols.map((_, c) => { const i = money.indexOf(c); return i < 0 || sums[i] === null ? '' : sums[i].toLocaleString('ko-KR'); }); foot[0] = '합계'; }
      }
      rows = rows.map(r => r.map((c, i) => (money.includes(i) ? fmtWon(c) : c)));
      B.push({ t: 'h', text: f.label }, { t: 'table', head: f.cols, widths: f.widths, align: f.cols.map((_, i) => (money.includes(i) ? 'r' : (f.center || []).includes(i) ? 'c' : 'l')), rows, foot, blank: blank && !f.defaults });
    } else if (f.type === 'check') B.push({ t: 'h', text: f.label }, { t: 'check', items: f.items.map((x, i) => ({ text: x, on: v[f.k].includes(i) })) });
    else if (f.type === 'status') {
      if (blank) B.push({ t: 'h', text: f.label }, { t: 'table', head: [f.label, '완료', '미완료', '해당 없음'], widths: [62, 12, 12, 14], align: ['l', 'c', 'c', 'c'], rows: f.items.map(x => [x, '□', '□', '□']), foot: null });
      else {
        const st = f.items.map((_, i) => statusOf(f, v, i)); const n = k => st.filter(s => s === k).length;
        B.push({ t: 'h', text: f.label }, { t: 'p', text: `완료 ${n('done')} · 미완료 ${n('no')} · 해당 없음 ${n('na')} · 미점검 ${n('')}` }, { t: 'table', head: [f.label, '결과'], widths: [80, 20], align: ['l', 'c'], rows: f.items.map((x, i) => [x, STATUS_NAMES[st[i]]]), foot: null });
      }
    } else if (f.type === 'compare') {
      const val = k => { const x = form.fields.find(y => y.k === k); return x.money ? moneyValue(x) : blank ? '' : String(v[k] || ''); };
      B.push({ t: 'h', text: f.label }, { t: 'table', head: f.head3, widths: [30, 35, 35], align: ['l', 'r', 'r'], rows: f.rows.map(([name, a, b]) => [name, val(a), val(b)]), foot: null, blank });
    }
  };
  const list = fields.filter(shown);
  if (form.approve) { list.filter(f => f.head).forEach(place); flush(); B.push({ t: 'approve', cols: form.approve }); list.filter(f => !f.head).forEach(place); }
  else list.forEach(place);
  flush(); return B;
}
// 블록 → 일반 글(미리보기 글자·복사용)
export function blocksText(B) {
  return B.map(b => b.t === 'title' ? `【${b.text}】` : b.t === 'h' || b.t === 'part' ? `\n■ ${b.text}` : b.t === 'p' || b.t === 'sign' ? b.text : b.t === 'approve' ? `결재: ${b.cols.join(' / ')}` : b.t === 'info' ? b.rows.map(r => `${r[0]}: ${r[1]}${r[2] ? `    ${r[2]}: ${r[3]}` : ''}`).join('\n') : b.t === 'table' ? [b.head.join(' | '), ...b.rows.filter(r => r.some(Boolean)).map(r => r.join(' | ')), ...(b.foot ? [b.foot.join(' | ')] : [])].join('\n') : b.t === 'choices' ? b.rows.map(r => `${r.text}: ${r.options.map(o => box(r.value === o, o)).join('  ')}`).join('\n') : b.t === 'check' ? b.items.map(i => box(i.on, i.text)).join('\n') : '').join('\n');
}

// 블록 → 인쇄용 HTML(한글 파일과 같은 블록). 소제목은 바로 아래 내용과, 서명 줄은 앞 내용과 같은 쪽에 둔다.
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cols = w => { const sum = w.reduce((a, b) => a + b, 0); return `<colgroup>${w.map(x => `<col style="width:${(x * 100 / sum).toFixed(2)}%">`).join('')}</colgroup>`; };
const AL = { r: ' class="num"', c: ' class="mid"', l: '' };
function blockHtml(b) {
  if (b.t === 'title') return `<h1 class="doctitle">${escH(b.text)}</h1>`;
  if (b.t === 'h') return `<h3>${escH(b.text)}</h3>`;
  if (b.t === 'part') return `<h2 class="docpart">${escH(b.text)}</h2>`;
  if (b.t === 'p') return b.box ? `<div class="docbox" style="min-height:${(b.lines || 4) * 8}mm"></div>` : `<p class="docpara${b.small ? ' docsmall' : ''}${b.align === 'right' ? ' docright' : ''}">${escH(b.text)}</p>`;
  if (b.t === 'sign') return `<p class="docsign">${escH(b.text)}</p>`;
  if (b.t === 'approve') return `<table class="approve"><tr>${b.cols.map(c => `<th>${escH(c)}</th>`).join('')}</tr><tr>${b.cols.map(() => '<td></td>').join('')}</tr></table>`;
  if (b.t === 'info') return `<table class="docinfo${b.tall ? ' tall' : ''}">${cols([16, 34, 16, 34])}${b.rows.map((r, ri) => { const cls = ci => (b.right.some(([a, c]) => a === ri && c === ci) ? ' class="num"' : ''); return r.length === 2 ? `<tr><th>${escH(r[0])}</th><td colspan="3"${cls(1)}>${escH(r[1])}</td></tr>` : `<tr><th>${escH(r[0])}</th><td${cls(1)}>${escH(r[1])}</td><th>${escH(r[2])}</th><td${cls(3)}>${escH(r[3])}</td></tr>`; }).join('')}</table>`;
  if (b.t === 'table') return `<table class="doclist${b.blank ? ' tall' : ''}">${cols(b.widths)}<thead><tr>${b.head.map(h => `<th>${escH(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => `<td${AL[b.align[i]]}>${escH(c)}</td>`).join('')}</tr>`).join('')}${b.foot ? `<tr class="total">${b.foot.map((c, i) => `<td${i ? AL[b.align[i]] : ' class="mid"'}>${escH(c)}</td>`).join('')}</tr>` : ''}</tbody></table>`;
  if (b.t === 'choices') return `<table class="docchoice">${cols([62, 38])}${b.rows.map(r => `<tr><td>${escH(r.text)}</td><td class="mid">${r.options.map(o => `<span>${box(r.value === o, escH(o))}</span>`).join(' ')}</td></tr>`).join('')}</table>`;
  if (b.t === 'check') return `<ul class="docchecks">${b.items.map(i => `<li>${box(i.on, escH(i.text))}</li>`).join('')}</ul>`;
  return '';
}
const blockSize = b => b.t === 'table' ? b.rows.reduce((a, r) => a + Math.max(1, Math.ceil(Math.max(...r.map(c => String(c).length)) / 30)), 1) : b.t === 'p' ? String(b.text).split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 45)), 0) : 4;
export function docHtml(B) {
  const parts = []; // [{ html, keep }]
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    if (b.t === 'h' && B[i + 1]) {
      let html = blockHtml(b), size = 0; let j = i + 1;
      html += blockHtml(B[j]); size += blockSize(B[j]);
      if (B[j].t === 'p' && B[j + 1] && B[j + 1].t === 'table') { j++; html += blockHtml(B[j]); size += blockSize(B[j]); }
      parts.push({ html, keep: size <= 14 }); i = j;
    } else if (b.t === 'sign' && parts.length) { const last = parts.pop(); parts.push({ html: last.html + blockHtml(b), keep: last.keep, sec: true }); }
    else parts.push({ html: blockHtml(b), keep: null });
  }
  return parts.map(p => (p.keep === null && !p.sec ? p.html : `<section class="docsec${p.keep ? ' keep' : ''}">${p.html}</section>`)).join('');
}
