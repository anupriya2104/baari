import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { closeStreams } from '../src/lib/live.js';
import { app, clearDatabase, clinicDetails, doctorDetails, fill, openClinic, patient, startDatabase, stopDatabase, take } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(clearDatabase);

test('names and phone numbers never appear in public answers', async () => {
  const desk = await openClinic();
  const [, second] = await fill(desk, 3);
  await desk.next();
  for (const url of ['/api/clinics', `/api/clinics/${desk.clinic.slug}`]) {
    const res = await patient.get(url);
    assert.equal(res.status, 200);
    assert.doesNotMatch(JSON.stringify(res.body), /Patient \d|"key"|desk@test|90000/);
  }
  const own = JSON.stringify((await patient.get(`/api/tokens/${second.key}`)).body);
  assert.match(own, /Patient 2/);
  assert.doesNotMatch(own, /Patient [13]|90000/);
});

test('one clinic cannot touch another', async () => {
  const mine = await openClinic('mine@test.example');
  const other = await openClinic('other@test.example');
  await fill(mine, 2);
  const { id } = (await mine.line()).waiting[0];
  assert.equal((await other.post(`/api/desk/doctors/${mine.doctor}/next`).send({ turn: 0 })).status, 404);
  assert.equal((await other.put(`/api/desk/doctors/${mine.doctor}`).send(doctorDetails)).status, 404);
  assert.equal((await other.post(`/api/desk/tokens/${id}/remove`)).status, 404);
  assert.doesNotMatch(JSON.stringify((await other.get('/api/desk')).body), /Patient/);
});

test('the desk needs a signed-in clinic', async () => {
  const desk = await openClinic();
  assert.equal((await patient.get('/api/desk')).status, 401);
  assert.equal((await patient.post(`/api/desk/doctors/${desk.doctor}/next`).send({ turn: 0 })).status, 401);
  await desk.post('/api/auth/logout');
  assert.equal((await desk.get('/api/desk')).status, 401);
});

test('sign-in gives nothing away and refuses query operators', async () => {
  await openClinic();
  const login = (email, password) => patient.post('/api/auth/login').send({ email, password });
  const wrong = await login('desk@test.example', 'not-this-one');
  const unknown = await login('ghost@test.example', 'not-this-one');
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
  assert.equal((await login({ $ne: null }, { $ne: null })).status, 400);
  const good = await login('desk@test.example', 'long-enough');
  assert.match(good.headers['set-cookie'][0], /HttpOnly.*SameSite=Lax/);
  assert.doesNotMatch(JSON.stringify(good.body), /hash/i);
});

test('mistakes in forms are explained field by field', async () => {
  const desk = await openClinic();
  const bad = await take(desk, 'A', { phone: '12345' });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['name', 'phone']);
  assert.equal((await take(desk, 'Asha', { phone: '+91 98765-43210' })).status, 201);
});

test('two clinics with the same name get different links', async () => {
  const one = await openClinic('one@test.example');
  const two = await openClinic('two@test.example');
  assert.equal(one.clinic.slug, 'test-clinic-aluva');
  assert.notEqual(one.clinic.slug, two.clinic.slug);
});

test('search finds clinics by doctor, speciality or place, and treats symbols as text', async () => {
  await openClinic();
  const count = async (q) => (await patient.get('/api/clinics').query({ q })).body.clinics.length;
  assert.equal(await count('family aluva'), 1);
  assert.equal(await count('dr. test'), 1);
  assert.equal(await count('dentist'), 0);
  assert.equal(await count('.*'), 0);
});

test('unknown ids and links are a 404, not a crash', async () => {
  for (const url of ['/api/clinics/nowhere', '/api/tokens/nope', '/api/clinics/banana/live', '/api/nothing']) {
    assert.equal((await patient.get(url)).status, 404, url);
  }
  assert.equal((await patient.post('/api/doctors/banana/tokens').send({ name: 'Asha', phone: '9876543210', travel: 0 })).status, 404);
});

test('a doctor cannot be removed while the line is open', async () => {
  const desk = await openClinic();
  assert.equal((await desk.delete(`/api/desk/doctors/${desk.doctor}`)).status, 409);
  await desk.act('close');
  assert.equal((await desk.delete(`/api/desk/doctors/${desk.doctor}`)).status, 204);
  assert.equal((await desk.put('/api/desk/clinic').send({ ...clinicDetails, name: 'New Name' })).status, 200);
});

test('changes are announced live, without any patient details', async () => {
  const desk = await openClinic();
  const server = app.listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/clinics/${desk.clinic.id}/live`);
    const reader = res.body.getReader();
    let heard = '';
    const listening = (async () => {
      while (!heard.includes('data:')) heard += Buffer.from((await reader.read()).value).toString();
    })();
    await take(desk, 'Secret Person');
    await listening;
    assert.match(heard, /data: changed/);
    assert.doesNotMatch(heard, /Secret/);
  } finally {
    closeStreams();
    server.close();
  }
});

test('the sample clinics load, and a new day fills itself', async () => {
  const { keepDemoFresh, seed } = await import('../src/seed/seed.js');
  const { Line } = await import('../src/models/Line.js');
  await seed();
  assert.equal((await patient.get('/api/clinics')).body.clinics.length, 3);
  await Line.deleteMany({});
  await Promise.all([1, 2, 3].map(() => keepDemoFresh(null, null, () => {})));
  assert.equal(await Line.countDocuments(), 4);
});
