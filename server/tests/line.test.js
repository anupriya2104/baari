import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { today } from '../src/lib/time.js';
import { Doctor } from '../src/models/Doctor.js';
import { Line } from '../src/models/Line.js';
import { Token } from '../src/models/Token.js';
import { clearDatabase, doctorDetails, fill, look, openClinic, patient, startDatabase, stopDatabase, take, tap } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

test('from taking a token to being seen', async () => {
  const desk = await openClinic();
  const [first, second, third] = await fill(desk, 3);
  assert.deepEqual([first.number, second.number, third.number], [1, 2, 3]);
  assert.equal(third.ahead, 2);
  assert.equal(third.wait, 20);

  await desk.next();
  assert.equal((await look(first)).status, 'called');
  const waiting = await look(third);
  assert.equal(waiting.now, 1);
  assert.equal(waiting.ahead, 1);
  assert.deepEqual(waiting.aheadNumbers, [2]);

  await desk.next();
  assert.equal((await look(first)).status, 'done');
  assert.equal((await look(second)).status, 'called');
  assert.equal((await desk.line()).seenCount, 1);
});

test('40 people tapping together for 25 places: 25 different numbers, 15 polite refusals', async () => {
  const desk = await openClinic('desk@test.example', { dailyLimit: 25 });
  const results = await Promise.all(Array.from({ length: 40 }, (_, i) => take(desk, `Person ${i}`)));
  const numbers = results.filter((res) => res.status === 201).map((res) => res.body.token.number);
  assert.deepEqual(numbers.sort((a, b) => a - b), Array.from({ length: 25 }, (_, i) => i + 1));
  assert.equal(results.filter((res) => res.status === 409).length, 15);
});

test('doctor and reception tap "call next" together: nobody is skipped', async () => {
  const desk = await openClinic();
  await fill(desk, 4);
  const { turn } = await desk.line();
  const results = await Promise.all(Array.from({ length: 5 }, () => desk.act('next', { turn })));
  assert.deepEqual(results.map((res) => res.status).sort(), [200, 409, 409, 409, 409]);
  const line = await desk.line();
  assert.equal(line.current.number, 1);
  assert.deepEqual(await desk.numbers(), [2, 3, 4]);
});

test('the same person cannot hold two places, but a family can share a phone', async () => {
  const desk = await openClinic();
  const send = (name) => patient.post(`/api/doctors/${desk.doctor}/tokens`).send({ name, phone: '98765 43210', travel: 0 });
  const results = await Promise.all([send('Asha'), send('asha'), send('ASHA ')]);
  assert.deepEqual(results.map((res) => res.status).sort(), [201, 409, 409]);
  assert.equal((await send('Asha’s mother')).status, 201);
  await send('Third');
  await send('Fourth');
  assert.equal((await send('Fifth')).status, 409);
});

test('running late: others go first', async () => {
  const desk = await openClinic();
  const tokens = await fill(desk, 5);
  await tap(tokens[1], 'later', { behind: 2 });
  assert.deepEqual(await desk.numbers(), [1, 3, 4, 2, 5]);
  await tap(tokens[0], 'later', { behind: 5 });
  assert.deepEqual(await desk.numbers(), [3, 4, 2, 5, 1]);
  assert.equal((await tap(tokens[0], 'later', { behind: 1 })).status, 409, 'already last');
  await take(desk);
  assert.deepEqual(await desk.numbers(), [3, 4, 2, 5, 1, 6], 'newcomers always join at the end');
});

test('a missed patient can rejoin behind the next two', async () => {
  const desk = await openClinic();
  const tokens = await fill(desk, 5);
  await desk.next();
  await desk.next('missed');
  assert.equal((await look(tokens[0])).status, 'missed');
  assert.equal((await tap(tokens[0], 'back')).status, 200);
  assert.deepEqual(await desk.numbers(), [3, 4, 1, 5]);
  const line = await desk.line();
  assert.equal(line.missedCount, 1);
  assert.equal(line.seenCount, 0, 'a missed visit does not count as seen');
});

test('reception can bring anyone to the front, even after calling past them', async () => {
  const desk = await openClinic();
  await fill(desk, 4);
  const move = async (number) => {
    const { waiting, done } = await desk.line();
    const { id } = [...waiting, ...done].find((token) => token.number === number);
    return desk.post(`/api/desk/tokens/${id}/first`);
  };
  await move(4);
  assert.deepEqual(await desk.numbers(), [4, 1, 2, 3]);
  await desk.next();
  await desk.next();
  await move(4);
  assert.deepEqual(await desk.numbers(), [4, 2, 3]);
});

test('giving up a place moves everyone behind forward', async () => {
  const desk = await openClinic();
  const tokens = await fill(desk, 3);
  await tap(tokens[0], 'leave');
  assert.equal((await look(tokens[2])).ahead, 1);
  assert.equal((await look(tokens[0])).status, 'left');
  assert.equal((await tap(tokens[0], 'here')).status, 409);
  const { left } = await desk.line();
  await desk.post(`/api/desk/tokens/${left[0].id}/first`);
  assert.deepEqual(await desk.numbers(), [1, 2, 3], 'reception can undo it');
});

test('the estimate learns from the day and tells people when to leave', async () => {
  const desk = await openClinic();
  const tokens = await fill(desk, 8, { travel: 20 });
  const last = tokens.at(-1);
  assert.equal((await look(last)).wait, 70);
  assert.equal((await look(last)).leaveNow, false);
  assert.equal(tokens[1].leaveNow, true, '10 minutes to wait, 20 to travel');

  await Line.updateOne({}, { recentMinutes: Array(9).fill(2) });
  assert.equal((await look(last)).wait, 28);

  await tap(tokens[1], 'here');
  assert.equal((await look(tokens[1])).leaveNow, false, 'already at the clinic');
});

test('a break adds to the wait and ends with the next call', async () => {
  const desk = await openClinic();
  const [, second] = await fill(desk, 2);
  await desk.act('pause', { minutes: 30 });
  const paused = await look(second);
  assert.equal(paused.wait, 40);
  assert.ok(paused.pausedUntil);
  await desk.next();
  assert.equal((await look(second)).pausedUntil, null);
});

test('stopping new tokens still lets reception add someone at the desk', async () => {
  const desk = await openClinic();
  await desk.act('stop-tokens');
  assert.equal((await take(desk)).status, 409);
  assert.equal((await desk.act('walk-in', { name: 'Grandfather', phone: '' })).status, 200);
  assert.equal((await desk.line()).waiting[0].here, true);
});

test('closing the line tells the people still waiting', async () => {
  const desk = await openClinic();
  const [first, second] = await fill(desk, 2);
  await desk.next();
  await desk.act('close');
  assert.equal((await look(first)).status, 'done');
  assert.equal((await look(second)).status, 'closed');
  assert.equal((await take(desk)).status, 409);
  assert.equal((await desk.next()).status, 409);
});

test('calling with nobody left is refused', async () => {
  const desk = await openClinic();
  assert.equal((await desk.next()).status, 409);
  await fill(desk, 1);
  await desk.next();
  assert.equal((await desk.next()).status, 200, 'finishes the last patient');
  assert.equal((await desk.line()).current, null);
  assert.equal((await desk.next()).status, 409);
});

test('patient details delete themselves after a week', async () => {
  const desk = await openClinic();
  await fill(desk, 1);
  const { expireAt } = await Token.findOne();
  const days = (expireAt - Date.now()) / 86_400_000;
  assert.ok(days > 6.9 && days < 7.1);
  const index = (await Token.collection.indexes()).find((i) => i.key.expireAt);
  assert.equal(index.expireAfterSeconds, 0);
});

test('before the doctor starts, the first patient is first in line and not next', async (t) => {
  const desk = await openClinic();
  const [first] = await fill(desk, 1);
  assert.equal(first.early, false);
  // Noon in India, for a doctor who starts at 5 pm.
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${today()}T12:00:00+05:30`) });
  await Doctor.updateOne({}, { startsAt: '17:00' });
  const token = await look(first);
  assert.equal(token.early, true);
  assert.equal(new Date(token.turnAt).toISOString(), new Date(`${today()}T17:00:00+05:30`).toISOString());
  assert.equal(token.leaveNow, false);
  const { doctors } = (await patient.get(`/api/clinics/${desk.clinic.slug}`)).body.clinic;
  assert.equal(doctors[0].line.early, true);
  await desk.next();
  assert.equal((await patient.get(`/api/clinics/${desk.clinic.slug}`)).body.clinic.doctors[0].line.early, false, 'the doctor came early');
});

const at = (clock) => new Date(`${today()}T${clock}:00+05:30`);

test('when the doctor is late, everyone’s turn and leave time move', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('12:00') });
  const desk = await openClinic('desk@test.example', { startsAt: '17:00' });
  const [, second] = await fill(desk, 2, { travel: 20 });
  assert.equal(second.turnAt, at('17:10').toISOString());
  assert.equal(second.leaveAt, at('16:45').toISOString());

  assert.equal((await desk.act('late', { minutes: 30 })).status, 200);
  const token = await look(second);
  assert.equal(token.turnAt, at('17:40').toISOString());
  assert.equal(token.leaveAt, at('17:15').toISOString());
  const { doctors } = (await patient.get(`/api/clinics/${desk.clinic.slug}`)).body.clinic;
  for (const doctor of [token.doctor, doctors[0]]) {
    assert.equal(doctor.startsAt, '17:30');
    assert.equal(doctor.runningLate, true);
  }
});

test('a new late time replaces the old one, and zero takes it back', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('12:00') });
  const desk = await openClinic('desk@test.example', { startsAt: '17:00' });
  const [first] = await fill(desk, 2, { travel: 20 });
  for (const [minutes, turnAt] of [[30, '17:30'], [15, '17:15'], [0, '17:00']]) {
    await desk.act('late', { minutes });
    assert.equal((await look(first)).turnAt, at(turnAt).toISOString(), `${minutes} minutes`);
  }
  assert.equal((await look(first)).doctor.runningLate, false);
  assert.equal((await desk.line()).startsLateAt, null);
});

test('after the usual start, late minutes count from now', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('17:20') });
  const desk = await openClinic('desk@test.example', { startsAt: '17:00' });
  const [first] = await fill(desk, 2, { travel: 20 });
  assert.equal(first.turnAt, at('17:20').toISOString());

  await desk.act('late', { minutes: 30 });
  const token = await look(first);
  assert.equal(token.turnAt, at('17:50').toISOString());
  assert.equal(token.doctor.startsAt, '17:50');
});

test('the desk keeps the usual start time next to today’s late one', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('12:00') });
  const desk = await openClinic('desk@test.example', { startsAt: '17:00' });
  await desk.act('late', { minutes: 30 });
  const [doctor] = (await desk.get('/api/desk')).body.doctors;
  assert.equal(doctor.startsAt, '17:00', 'Setup fills its form from this');
  assert.equal(doctor.line.startsLateAt, at('17:30').toISOString());
});

test('calling the first patient ends the late start, and it cannot be set again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('12:00') });
  const desk = await openClinic('desk@test.example', { startsAt: '17:00' });
  const [, second] = await fill(desk, 2, { travel: 20 });
  await desk.act('late', { minutes: 30 });
  await desk.next();
  const check = async () => {
    assert.equal((await desk.line()).startsLateAt, null);
    const token = await look(second);
    assert.equal(token.doctor.runningLate, false);
    assert.equal(token.doctor.startsAt, '17:00');
    assert.equal(token.turnAt, at('12:10').toISOString());
  };
  await check();
  assert.equal((await desk.act('late', { minutes: 15 })).status, 409);
  await check();
});

test('the doctor can only be late by one of the offered times', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: at('12:00') });
  const desk = await openClinic('desk@test.example', { startsAt: '17:00' });
  for (const minutes of [-15, 10, 20, 15.5, 90, '30', undefined]) {
    assert.equal((await desk.act('late', { minutes })).status, 400, `${minutes}`);
    assert.equal((await desk.line()).startsLateAt, null, `${minutes}`);
  }
  for (const minutes of [0, 15, 30, 45, 60]) {
    assert.equal((await desk.act('late', { minutes })).status, 200, `${minutes}`);
  }
});

test('someone too far away is told how late they are and how many to let past', async () => {
  const desk = await openClinic();
  await take(desk, 'Ahead');
  const { token } = (await take(desk, 'Far away', { travel: 60 })).body;
  assert.equal(token.late, 50);
  assert.equal(token.letPast, 0, 'nobody is behind yet');
  await fill(desk, 7);
  assert.equal((await look(token)).letPast, 5);
  await tap(token, 'later', { behind: 5 });
  assert.equal((await look(token)).late, 0);
});

test('called but not there yet: two go first and nobody is inside', async () => {
  const desk = await openClinic();
  const tokens = await fill(desk, 4);
  await desk.next();
  assert.equal((await tap(tokens[1], 'more-time')).status, 409, 'only for the one who was called');
  assert.equal((await tap(tokens[0], 'more-time')).status, 200);
  assert.deepEqual(await desk.numbers(), [2, 3, 1, 4]);
  assert.equal((await desk.line()).current, null);
  await desk.next();
  assert.equal((await desk.line()).current.number, 2);
});

test('the desk can undo "remove", "put first" and "didn’t come"', async () => {
  const desk = await openClinic();
  await fill(desk, 4);
  const send = (token, action, body) => desk.post(`/api/desk/tokens/${token.id}/${action}`).send(body);
  const third = (await desk.line()).waiting[2];

  await send(third, 'remove');
  await send(third, 'restore', { rank: third.rank });
  assert.deepEqual(await desk.numbers(), [1, 2, 3, 4], 'back in the old place, not at the front');
  await send(third, 'first');
  await send(third, 'restore', { rank: third.rank });
  assert.deepEqual(await desk.numbers(), [1, 2, 3, 4]);
  await send(third, 'remove');
  await send(third, 'restore');
  assert.deepEqual(await desk.numbers(), [1, 2, 3, 4], 'the old place is remembered');

  await desk.next();
  await desk.next('missed');
  const { missed, turn } = await desk.line();
  const undo = () => desk.act('undo-missed', { turn, token: missed[0].id });
  assert.deepEqual((await Promise.all([undo(), undo()])).map((res) => res.status).sort(), [200, 409]);
  const line = await desk.line();
  assert.equal(line.current.number, 1);
  assert.equal(line.missedCount, 0);
  assert.deepEqual(await desk.numbers(), [2, 3, 4]);
});

test('a doctor needs a real name', async () => {
  const desk = await openClinic();
  const save = (name) => desk.post('/api/desk/doctors').send({ ...doctorDetails, name });
  for (const name of ['Dr.', 'Dr. ', 'Dr. 1', '...']) assert.equal((await save(name)).status, 400, name);
  for (const name of ['Dr. Li', 'Drishti Rao', 'Dr. സുനിത']) assert.equal((await save(name)).status, 201, name);
});
