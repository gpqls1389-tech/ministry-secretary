import test from 'node:test';
import assert from 'node:assert/strict';
import { call, envOf, signup, PW, count } from './_community_util.js';
import { cleanPacket } from '../public/js/teachershare.js';

const packet = {
  students: [{ id: 5, name: '김가온', birthday: '03-02', guardian: '010-0000-0000', health: '땅콩' }, { id: 6, name: '박서아' }],
  services: [{ id: 9, date: '2026-12-06', title: '주일예배', lesson: { title: '공과', note: '비밀 메모' }, attendance: { 5: true, 99: true } }],
  notices: [{ date: '2026-12-04', text: '교사 모임' }], visits: [{ text: '심방' }],
};
const T = (env, method, path, cookie, body, now) => call(env, method, '/api/teacher' + path, { cookie, body, now });
async function world() {
  const env = envOf({ TEACHER_ENABLED: '1' });
  const pastor = await signup(env, 'pastor@church.kr'); const teacher = await signup(env, 'teacher@church.kr'); const other = await signup(env, 'other@church.kr');
  return { env, pastor, teacher, other };
}
async function linked() {
  const w = await world(); const { env, pastor, teacher } = w;
  const inv = await T(env, 'POST', '/invites', pastor, { name: '이 교사', dept: '아동부', className: '3-1' }); assert.equal(inv.status, 201);
  assert.equal((await T(env, 'POST', '/accept', teacher, { code: inv.json.code.toLowerCase() })).status, 201);
  const id = (await T(env, 'GET', '/links', pastor)).json.items[0].id;
  return { ...w, id, code: inv.json.code };
}
async function active() {
  const w = await linked();
  assert.equal((await T(w.env, 'POST', `/links/${w.id}/approve`, w.pastor, {})).status, 200);
  assert.equal((await T(w.env, 'PUT', `/links/${w.id}/packet`, w.pastor, packet)).status, 200);
  return w;
}
const att = present => ({ records: [{ kind: 'attendance', data: { service_id: 9, person_id: 5, present } }] });

test('꺼져 있으면 연동 API는 없고, 켜도 로그인이 필요하다', async () => {
  const env = envOf(); const a = await signup(env, 'a@church.kr');
  assert.equal((await T(env, 'GET', '/links', a)).status, 404);
  assert.equal((await T(envOf({ TEACHER_ENABLED: '1' }), 'GET', '/links')).status, 401);
});

test('초대: 코드는 한 번만, 기간 안에만, 해시로만 저장하고 교역자 승인 전에는 아무것도 못 본다', async () => {
  const { env, pastor, teacher, other, id, code } = await linked();
  assert.ok(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM teacher_links').all()).includes(code));
  assert.equal((await T(env, 'POST', '/accept', other, { code })).status, 403);
  assert.equal((await T(env, 'GET', `/classes/${id}`, teacher)).status, 404);
  assert.equal((await T(env, 'PUT', `/links/${id}/packet`, pastor, packet)).status, 409);
  assert.equal((await T(env, 'POST', `/links/${id}/approve`, teacher, {})).status, 404, '교사가 스스로 승인할 수 없다');
  const mine = await T(env, 'POST', '/invites', pastor, { name: '나', dept: '아동부', className: '1' });
  assert.equal((await T(env, 'POST', '/accept', pastor, { code: mine.json.code })).status, 409);
  const late = Date.now() + 8 * 24 * 3600e3;
  const w = await world(); const old = await T(w.env, 'POST', '/invites', w.pastor, { name: '가', dept: '아동부', className: '2' });
  const login = await call(w.env, 'POST', '/api/login', { body: { email: 'teacher@church.kr', password: PW }, now: late });
  assert.equal((await T(w.env, 'POST', '/accept', login.cookie, { code: old.json.code }, late)).status, 403);
});

test('반 자료: 허용한 칸만 저장하고, 담당 교사만 본다', async () => {
  const { env, teacher, other, id } = await active();
  const r = await T(env, 'GET', `/classes/${id}`, teacher); assert.equal(r.status, 200);
  assert.deepEqual(r.json.packet.students[0], { id: 5, name: '김가온', birthday: '03-02' });
  assert.deepEqual(r.json.packet.services[0].attendance, { 5: true });
  const raw = env.DB.raw.prepare('SELECT body FROM class_packets').get().body;
  for (const secret of ['010-0000-0000', '땅콩', '비밀 메모', '심방']) assert.ok(!raw.includes(secret), secret);
  assert.equal((await T(env, 'GET', `/classes/${id}`, other)).status, 404);
  assert.equal((await T(env, 'PUT', `/links/${id}/packet`, other, packet)).status, 404);
  assert.equal((await T(env, 'PUT', `/links/${id}/packet`, teacher, packet)).status, 404);
  assert.equal((await T(env, 'DELETE', `/links/${id}`, other, {})).status, 404);
  assert.deepEqual((await T(env, 'GET', '/links', other)).json.items, []);
  assert.equal(cleanPacket({ students: Array.from({ length: 99 }, (_, i) => ({ id: i + 1, name: 'x' })) }).students.length, 60);
});

test('기록: 우리 반만 받고, 재전송은 한 건이며, 고친 값은 다시 받는다', async () => {
  const { env, pastor, teacher, other, id } = await active(); const send = (b, ck = teacher) => T(env, 'POST', `/classes/${id}/records`, ck, b);
  assert.equal((await send(att(true), other)).status, 404);
  assert.equal((await send({ records: [att(true).records[0], { kind: 'attendance', data: { service_id: 9, person_id: 99, present: true } }] })).status, 400);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM teacher_records'), 0);
  assert.equal((await send(att(true))).status, 201); assert.equal((await send(att(true))).status, 201);
  const first = (await T(env, 'GET', '/inbox', pastor)).json.items; assert.equal(first.length, 1); assert.equal(first[0].data.name, '김가온'); assert.equal(first[0].data.date, '2026-12-06');
  assert.deepEqual((await T(env, 'GET', '/inbox', other)).json.items, []);
  assert.equal((await T(env, 'POST', '/inbox/ack', other, { items: first })).json.applied, 0);
  await send(att(false)); // 교역자가 받는 사이에 고침
  assert.equal((await T(env, 'POST', '/inbox/ack', pastor, { items: first })).json.applied, 0);
  const next = (await T(env, 'GET', '/inbox', pastor)).json.items; assert.equal(next[0].data.present, false);
  assert.equal((await T(env, 'POST', '/inbox/ack', pastor, { items: next })).json.applied, 1);
  await send(att(false)); assert.deepEqual((await T(env, 'GET', '/inbox', pastor)).json.items, [], '같은 값 재전송은 다시 쌓이지 않는다');
  assert.equal((await send({ records: [{ kind: 'note', key: 'note-0001', data: { person_id: 6, text: '기도' } }] })).status, 201);
});

test('연결 해제하면 교사는 바로 막히고 보낸 기록은 남으며, 계정을 지우면 함께 지워진다', async () => {
  const { env, pastor, teacher, id } = await active();
  await T(env, 'POST', `/classes/${id}/records`, teacher, att(true));
  assert.equal((await T(env, 'DELETE', `/links/${id}`, pastor, {})).status, 200);
  assert.equal((await T(env, 'GET', `/classes/${id}`, teacher)).status, 404);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM class_packets'), 0);
  assert.equal((await T(env, 'GET', '/inbox', pastor)).json.items.length, 1);
  assert.equal((await call(env, 'POST', '/api/delete-account', { cookie: teacher, body: { password: PW } })).status, 200);
  assert.equal(count(env, 'SELECT COUNT(*) c FROM teacher_records'), 0);
});

test('접근 기록: 교사가 열고 보낸 것만 교역자가 보고, 30분 안에는 한 번만, 남에게는 안 보인다', async () => {
  const w = await active(); const t0 = Date.now();
  assert.equal((await T(w.env, 'GET', `/classes/${w.id}`, w.teacher, undefined, t0)).status, 200);
  assert.equal((await T(w.env, 'GET', `/classes/${w.id}`, w.teacher, undefined, t0 + 60_000)).status, 200); // 30분 안: 더하지 않음
  assert.equal((await T(w.env, 'GET', `/classes/${w.id}`, w.teacher, undefined, t0 + 31 * 60_000)).status, 200);
  assert.equal((await T(w.env, 'POST', `/classes/${w.id}/records`, w.teacher, att(true), t0 + 61 * 60_000)).status, 201);
  const log = await T(w.env, 'GET', `/links/${w.id}/access`, w.pastor);
  assert.equal(log.status, 200); assert.deepEqual(log.json.items.map(x => x.action), ['send', 'open', 'open']);
  assert.equal(JSON.stringify(log.json).includes('김가온'), false); // 내용은 담지 않는다
  assert.notEqual((await T(w.env, 'GET', `/links/${w.id}/access`, w.teacher)).status, 200); // 교사는 못 본다
  assert.notEqual((await T(w.env, 'GET', `/links/${w.id}/access`, w.other)).status, 200);
});
