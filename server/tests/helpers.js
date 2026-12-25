import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { connect, disconnect } = await import('../src/db.js');

let memoryServer;
export const app = createApp();
export const patient = request(app);

export async function startDatabase() {
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri('baari_test');
  }
  await connect(uri);
  await clearDatabase();
}

export async function stopDatabase() {
  await disconnect();
  await memoryServer?.stop();
}

export const clearDatabase = () =>
  Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));

export const clinicDetails = {
  name: 'Test Clinic', kind: 'Family', address: '1 Test Road', area: 'Aluva', city: 'Kochi', phone: '0484 000 0000',
};
export const doctorDetails = {
  name: 'Dr. Test', speciality: 'Family doctor', room: '1', startsAt: '00:00', usualMinutes: 10, dailyLimit: 50,
};

/** Registers a clinic with one doctor whose line is open. Returns a signed-in client. */
export async function openClinic(email = 'desk@test.example', doctor = {}) {
  const desk = request.agent(app);
  const res = await desk.post('/api/auth/register').send({ ...clinicDetails, email, password: 'long-enough' });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  await desk.post('/api/desk/doctors').send({ ...doctorDetails, ...doctor });
  desk.clinic = res.body.user.clinic;
  desk.doctor = (await desk.get('/api/desk')).body.doctors[0].id;
  desk.act = (action, body) => desk.post(`/api/desk/doctors/${desk.doctor}/${action}`).send(body);
  desk.line = async () => (await desk.get('/api/desk')).body.doctors[0].line;
  desk.next = async (outcome) => desk.act('next', { turn: (await desk.line()).turn, outcome });
  desk.numbers = async () => (await desk.line()).waiting.map((token) => token.number);
  await desk.act('open');
  return desk;
}

let phone = 9_000_000_000;
export async function take(desk, name = 'Patient', extra = {}) {
  phone += 1;
  return patient.post(`/api/doctors/${desk.doctor}/tokens`).send({ name, phone: String(phone), travel: 10, ...extra });
}

/** Takes several tokens, one after another, and returns them. */
export async function fill(desk, count, extra) {
  const tokens = [];
  for (let i = 0; i < count; i += 1) tokens.push((await take(desk, `Patient ${i + 1}`, extra)).body.token);
  return tokens;
}

export const look = async (token) => (await patient.get(`/api/tokens/${token.key}`)).body.token;
export const tap = (token, action, body) => patient.post(`/api/tokens/${token.key}/${action}`).send(body);
