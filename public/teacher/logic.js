// Phone-Teacher 화면 로직(화면 없이 시험할 수 있는 부분): 이번 주 예배, 출석 겹쳐 보기, 챙길 아이, 보낼 기록함
import { TEACHER_LIMITS } from '../js/teachershare.js';

export const kstDay = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const dayLabel = d => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일(${'일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()]})`;

// 오늘 이후 가장 가까운 예배, 없으면 가장 최근 예배
export const weekService = (packet, today) => packet.services.find(s => s.date >= today) || packet.services[packet.services.length - 1] || null;

// 한 예배의 출석: 반 자료 위에 ‘교역자가 아직 받지 않은 내 기록’, ‘보낼 기록’ 순으로 덮는다
export function attendanceOf(serviceId, packet, sent = [], outbox = []) {
  const s = packet.services.find(x => x.id === serviceId); const out = { ...(s ? s.attendance : {}) };
  for (const r of [...sent.filter(r => !r.received), ...outbox]) if (r.kind === 'attendance' && r.data.service_id === serviceId) out[r.data.person_id] = r.data.present;
  return out;
}

// 학생의 최근 출석(오래된 것 → 새 것, 최대 4번). 기록이 있는 지난 예배만 센다.
export function history(studentId, packet, sent, outbox, today) {
  return packet.services.filter(s => s.date <= today).map(s => attendanceOf(s.id, packet, sent, outbox)[studentId]).filter(v => v !== undefined).slice(-4);
}

export function birthdayIn(birthday, today) {
  if (!birthday) return null; const y = Number(today.slice(0, 4));
  for (const year of [y, y + 1]) { const d = `${year}-${birthday}`; if (Number.isNaN(Date.parse(d + 'T00:00:00Z'))) continue; const n = days(today, d); if (n >= 0) return n <= 7 ? { date: d, in: n } : null; }
  return null;
}

// 챙길 아이: 2번 이상 연속 결석, 7일 안의 생일
export function students(packet, sent, outbox, today) {
  return packet.students.map(s => {
    const past = history(s.id, packet, sent, outbox, today); let absent = 0; for (let i = past.length - 1; i >= 0 && past[i] === false; i--) absent++;
    return { ...s, past, absent: absent >= 2 ? absent : 0, birth: birthdayIn(s.birthday, today) };
  }).sort((a, b) => (b.absent - a.absent) || ((a.birth ? a.birth.in : 99) - (b.birth ? b.birth.in : 99)) || a.name.localeCompare(b.name, 'ko'));
}

// 보낼 기록함: 출석은 예배·학생마다 한 건(마지막 입력)
const sameAtt = (a, b) => a.kind === 'attendance' && b.kind === 'attendance' && a.data.service_id === b.data.service_id && a.data.person_id === b.data.person_id;
export const queue = (outbox, records) => records.reduce((box, r) => [...box.filter(x => !sameAtt(x, r)), r], outbox);
// 반 자료에서 빠진 학생·예배의 기록은 서버가 받지 않으므로 따로 뺀다
export function sendable(outbox, packet) {
  const who = new Set(packet.students.map(s => s.id)); const when = new Set(packet.services.map(s => s.id));
  const ok = r => (r.kind === 'attendance' ? who.has(r.data.person_id) && when.has(r.data.service_id) : r.kind === 'note' ? who.has(r.data.person_id) : true);
  return { good: outbox.filter(ok), dropped: outbox.filter(r => !ok(r)) };
}
// 나눠서 보내고, 보낸 만큼만 기록함에서 뺀다. 실패하면 남은 것을 그대로 돌려준다.
export async function flush(outbox, packet, send) {
  const { good, dropped } = sendable(outbox, packet); let left = good; let sent = 0;
  try { while (left.length) { const part = left.slice(0, TEACHER_LIMITS.batch); await send(part); sent += part.length; left = left.slice(part.length); } }
  catch (error) { return { left, sent, dropped: dropped.length, error }; }
  return { left, sent, dropped: dropped.length, error: null };
}
