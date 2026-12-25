import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { Line } from '../src/models/Line.js';
import { Token } from '../src/models/Token.js';
import { clearDatabase, fill, look, openClinic, patient, startDatabase, stopDatabase, take, tap } from './helpers.js';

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
