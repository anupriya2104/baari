import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import request from 'supertest';
import { config } from '../src/config.js';
import { Doctor } from '../src/models/Doctor.js';
import { Line } from '../src/models/Line.js';
import { Token } from '../src/models/Token.js';
import { keepDemoFresh, seed } from '../src/seed/seed.js';
import { app, clinicDetails, doctorDetails, patient, startDatabase, stopDatabase } from './helpers.js';

before(startDatabase);
after(stopDatabase);
beforeEach(async () => {
  config.demo = true;
  await seed();
});

async function openDemoDesk() {
  const desk = request.agent(app);
  const res = await desk.post('/api/auth/demo');
  assert.equal(res.status, 200);
  assert.equal(res.body.user.clinic.sample, true);
  return desk;
}
const visit = async (extra = {}) => {
  const doctor = await Doctor.findOne({ name: 'Dr. Imran Qureshi' });
  return patient.post(`/api/doctors/${doctor.id}/tokens`).send({ name: 'Meera Pillai', phone: '9812345678', travel: 20, ...extra });
};

test('a demo visitor’s number is never stored, and the desk sees a shortened name', async () => {
  const mine = await visit();
  assert.equal(mine.status, 201);
  assert.equal(mine.body.token.name, 'Meera Pillai', 'their own page shows the whole name');
  assert.doesNotMatch(JSON.stringify(await Token.find().lean()), /9812345678/);

  const desk = await openDemoDesk();
  const seen = JSON.stringify((await desk.get('/api/desk')).body);
  assert.match(seen, /Meera P\./);
  assert.doesNotMatch(seen, /Pillai"|981234/);
  assert.doesNotMatch(seen, new RegExp(mine.body.token.key), 'the desk never learns a patient’s secret link');
  assert.equal((await visit()).status, 409, 'booking twice is still noticed');
});

test('numbers saved before this rule are hidden too', async () => {
  await visit();
  await Token.updateOne({ name: 'Meera Pillai' }, { phone: '9812345678' });
  const desk = await openDemoDesk();
  assert.doesNotMatch(JSON.stringify((await desk.get('/api/desk')).body), /981234/);
});

test('the shared clinic’s setup cannot be changed, but its line can be run', async () => {
  const desk = await openDemoDesk();
  const { doctors } = (await desk.get('/api/desk')).body;
  const [doctor] = doctors;
  assert.equal((await desk.put('/api/desk/clinic').send(clinicDetails)).status, 403);
  assert.equal((await desk.post('/api/desk/doctors').send(doctorDetails)).status, 403);
  assert.equal((await desk.put(`/api/desk/doctors/${doctor.id}`).send(doctorDetails)).status, 403);
  assert.equal((await desk.delete(`/api/desk/doctors/${doctor.id}`)).status, 403);
  assert.equal((await desk.post(`/api/desk/doctors/${doctor.id}/next`).send({ turn: doctor.line.turn })).status, 200);
});

test('a visitor of the demo can still add a clinic of their own', async () => {
  const desk = await openDemoDesk();
  const res = await desk.post('/api/auth/register').send({ ...clinicDetails, email: 'new@test.example', password: 'long-enough' });
  assert.equal(res.status, 201);
  assert.equal(res.body.user.clinic.sample, false);
  assert.equal((await desk.put('/api/desk/clinic').send(clinicDetails)).status, 200);
});

test('a new day fills itself and forgets yesterday’s visitors', async () => {
  await visit();
  await Line.updateMany({}, { day: '2020-01-01' });
  await Promise.all([1, 2, 3].map(() => keepDemoFresh(null, null, () => {})));
  assert.equal(await Line.countDocuments({ day: { $ne: '2020-01-01' } }), 4);
  assert.equal(await Token.countDocuments({ name: 'Meera Pillai' }), 0);
});

test('search understands everyday words and typing mistakes', async () => {
  const find = async (q) => (await patient.get('/api/clinics').query({ q })).body;
  const names = async (q) => (await find(q)).clinics.map((clinic) => clinic.name);
  assert.deepEqual(await names('teeth'), ['Molar Street Dental']);
  assert.deepEqual(await names('eyes'), ['Firefly Eye Clinic']);
  assert.deepEqual(await names('kids'), ['Neem Tree Clinic']);
  assert.deepEqual(await names('submarine'), []);
  const typo = await find('lela');
  assert.equal(typo.corrected, 'leela');
  assert.equal(typo.clinics[0].name, 'Neem Tree Clinic');
  assert.equal((await find('leela')).corrected, null);
});

test('a search says which doctors it is about', async () => {
  const about = async (q) => {
    const [clinic] = (await patient.get('/api/clinics').query({ q })).body.clinics;
    return clinic.matches && clinic.doctors.filter((doctor) => clinic.matches.includes(doctor.id)).map((doctor) => doctor.name);
  };
  assert.deepEqual(await about('family'), ['Dr. Leela Thomas']);
  assert.deepEqual(await about('dr. rao'), ['Dr. Sunita Rao']);
  assert.equal((await about('neem')).length, 3, 'a clinic’s own name means all its doctors');
  assert.equal(await about(''), null);
});
