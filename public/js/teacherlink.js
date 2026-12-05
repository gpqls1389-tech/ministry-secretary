// Phone-Teacher 연동(교역자 쪽 로직): 반 자료를 만들고, 서버와 주고받는다. 화면은 teacher-view.js
import { cleanPacket, TEACHER_LIMITS } from './teachershare.js';

const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const isLearner = p => p.kind !== 'teacher' && p.kind !== 'volunteer';
export const learnersOf = (store, deptId, className) => store.people({ deptId, status: 'active' }).filter(p => isLearner(p) && p.class_name === className);
export const classNames = (store, deptId) => [...new Set(store.people({ deptId, status: 'active' }).filter(isLearner).map(p => p.class_name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));

// 연결 한 건의 반 자료. 부서 이름이 바뀌었거나 반이 비었으면 null(올리지 않는다)
export function buildPacket(store, link, today) {
  const dept = store.depts().find(d => d.name === link.dept); if (!dept) return null;
  const people = learnersOf(store, dept.id, link.className); if (!people.length) return null;
  const students = people.map(p => ({ id: p.id, name: p.name, birthday: p.info && p.info.birth ? p.info.birth.slice(5, 10) : '' }));
  const distance = s => Math.abs(Date.parse(s.date) - Date.parse(today));
  const near = store.services(dept.id).filter(s => s.date >= shift(today, -35) && s.date <= shift(today, 21))
    .sort((a, b) => distance(a) - distance(b)).slice(0, TEACHER_LIMITS.services).sort((a, b) => a.date.localeCompare(b.date));
  const services = near.map(s => ({ id: s.id, date: s.date, title: s.title, time: s.time, place: s.place, lesson: s.lesson || null, attendance: Object.fromEntries([...store.attendanceOf(s.id)].map(([id, a]) => [id, a.present])) }));
  const notice = store.teacherNotice(dept.id);
  return cleanPacket({ students, services, notices: notice ? [notice] : [] });
}

// 받기 → 반영 → 서버 저장 확인 → 받았다고 알리기 → 반 자료 올리기. 저장이 확인되지 않으면 ‘받음’을 알리지 않아 다음에 다시 받는다.
export async function syncTeacher({ api, store, saved, sent, today }) {
  const result = { attendance: 0, boxed: 0, held: 0, shared: 0, skipped: [], unsaved: false };
  const links = (await api.links()).items;
  for (let n = 0; n < 20; n++) { // 연결을 해제한 뒤에도 이미 보낸 기록은 받는다
    const box = await api.inbox(); if (!box.items.length) break;
    const done = store.applyTeacherRecords(box.items); for (const k of ['attendance', 'boxed', 'held']) result[k] += done[k];
    if (!(await saved())) { result.unsaved = true; return result; }
    const r = await api.ack(box.items.map(x => ({ id: x.id, rev: x.rev }))); if (!box.more || !r.applied) break;
  }
  for (const l of links.filter(x => x.status === 'active')) {
    const packet = buildPacket(store, l, today); if (!packet) { result.skipped.push(l); continue; }
    const text = JSON.stringify(packet); if (l.revision && sent.get(l.id) === text) continue; // 바뀐 것이 없으면 올리지 않는다
    await api.packet(l.id, packet); sent.set(l.id, text); result.shared++;
  }
  return result;
}
