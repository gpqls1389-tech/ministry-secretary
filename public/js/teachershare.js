// Phone-Teacher 연동: 교역자(Pro)와 반 교사 사이에 오가는 자료의 ‘허용 목록’. 화면과 서버가 같은 목록을 쓴다.
// 여기에 없는 칸(연락처·보호자·건강·심방·회계·설교 등)은 서버에 저장되지 않는다.
export const TEACHER_LIMITS = { students: 60, services: 12, notices: 10, links: 30, inviteMs: 7 * 24 * 3600e3, batch: 100, pending: 2000 };
export const RECORD_KINDS = { attendance: '출석', note: '돌봄 메모', report: '주간 보고', newfriend: '새 친구' };

const text = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F]/g, '').trim().slice(0, n);
const line = (v, n) => text(v, n).replace(/\s+/g, ' ');
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const isId = v => Number.isSafeInteger(v) && v > 0;
const list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).filter(x => x && typeof x === 'object');
const unique = rows => [...new Map(rows.map(r => [r.id, r])).values()];

// Pro가 올리는 반 자료
export function cleanPacket(d = {}) {
  const students = unique(list(d.students, TEACHER_LIMITS.students)
    .map(s => ({ id: s.id, name: line(s.name, 20), birthday: /^\d{2}-\d{2}$/.test(String(s.birthday || '')) ? s.birthday : '' }))
    .filter(s => isId(s.id) && s.name));
  const known = new Set(students.map(s => s.id));
  const services = unique(list(d.services, TEACHER_LIMITS.services).filter(v => isId(v.id) && isDate(v.date)).map(v => {
    const l = v.lesson && typeof v.lesson === 'object' ? v.lesson : null;
    const attendance = {};
    for (const [k, present] of Object.entries(v.attendance || {})) if (known.has(Number(k)) && typeof present === 'boolean') attendance[Number(k)] = present;
    return {
      id: v.id, date: v.date, title: line(v.title, 80), time: line(v.time, 5), place: line(v.place, 60),
      lesson: l ? { title: line(l.title, 80), scripture: line(l.scripture, 80), memory: line(l.memory, 160), activity: line(l.activity, 200), supplies: line(l.supplies, 160) } : null,
      attendance,
    };
  }));
  const notices = list(d.notices, TEACHER_LIMITS.notices).map(n => ({ date: isDate(n.date) ? n.date : '', text: text(n.text, 400) })).filter(n => n.text);
  return { students, services, notices };
}

// 교사가 보내는 기록 한 건. 반 자료(packet)에 있는 학생·예배만 받고, 이름·날짜를 함께 담아 Pro에서 번호가 어긋났는지 확인할 수 있게 한다.
// key가 같으면 같은 기록이다(출석은 예배·학생마다 한 건이라 마지막 입력이 남는다).
export function cleanRecord(r, packet, fail) {
  if (!r || !Object.hasOwn(RECORD_KINDS, r.kind)) fail('기록 종류를 알 수 없어요.');
  const d = r.data && typeof r.data === 'object' ? r.data : {};
  const student = () => packet.students.find(s => s.id === d.person_id) || fail('우리 반 학생이 아니에요.');
  const clientKey = () => (/^[A-Za-z0-9_-]{8,40}$/.test(String(r.key || '')) ? `${r.kind}:${r.key}` : fail('기록 번호가 올바르지 않아요.'));
  const required = (v, n, label) => text(v, n) || fail(`${label}을(를) 적어 주세요.`);
  if (r.kind === 'attendance') {
    const s = student(); const v = packet.services.find(x => x.id === d.service_id) || fail('반 자료에 없는 예배예요.');
    if (typeof d.present !== 'boolean') fail('출석인지 결석인지 골라 주세요.');
    return { kind: r.kind, key: `attendance:${v.id}:${s.id}`, data: { service_id: v.id, date: v.date, person_id: s.id, name: s.name, present: d.present } };
  }
  if (r.kind === 'note') {
    const s = student(); return { kind: r.kind, key: clientKey(), data: { person_id: s.id, name: s.name, type: d.type === 'care' ? 'care' : 'prayer', text: required(d.text, 500, '내용') } };
  }
  if (r.kind === 'report') return { kind: r.kind, key: clientKey(), data: { date: isDate(d.date) ? d.date : fail('보고 날짜가 필요해요.'), text: required(d.text, 500, '보고 내용') } };
  return { kind: r.kind, key: clientKey(), data: { name: line(d.name, 20) || fail('새 친구 이름을 적어 주세요.'), memo: text(d.memo, 200) } };
}
