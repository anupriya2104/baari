import { Router } from 'express';
import mongoose from 'mongoose';
import { requireUser } from '../lib/auth.js';
import { HttpError, notFound } from '../lib/errors.js';
import { announce } from '../lib/live.js';
import { clinicSchema, doctorSchema, laterSchema, lateSchema, nextSchema, pauseSchema, restoreSchema, undoMissedSchema, walkInSchema } from '../lib/schemas.js';
import { Clinic } from '../models/Clinic.js';
import { COLOR_COUNT, Doctor } from '../models/Doctor.js';
import * as line from '../services/line.js';

const MAX_DOCTORS = 20;

export const deskRoutes = Router();
deskRoutes.use(requireUser);

// Every lookup includes the signed-in clinic, so one clinic can never reach
// another's doctors or patients, even with a correct id.
async function ownDoctor(req) {
  const valid = mongoose.isValidObjectId(req.params.id);
  const doctor = valid && (await Doctor.findOne({ _id: req.params.id, clinic: req.user.clinic, removed: false }));
  if (!doctor) throw notFound('doctor');
  return doctor;
}

const ownToken = (req) =>
  mongoose.isValidObjectId(req.params.id)
    ? line.findToken({ _id: req.params.id, clinic: req.user.clinic })
    : Promise.reject(notFound('token'));

deskRoutes.get('/', async (req, res) => {
  const [clinic, doctors] = await Promise.all([
    Clinic.findById(req.user.clinic),
    Doctor.find({ clinic: req.user.clinic, removed: false }).sort('createdAt'),
  ]);
  res.json({ clinic, doctors: await Promise.all(doctors.map(line.presentDesk)) });
});

/** Every demo visitor shares the sample clinics, so nobody may change what the others see. */
async function notInDemo(req, res, next) {
  if (await Clinic.exists({ _id: req.user.clinic, sample: true })) {
    throw new HttpError(403, 'This clinic is a shared demo, so its setup can’t be changed. Add your own clinic to try it.');
  }
  next();
}
deskRoutes.use('/clinic', notInDemo);
deskRoutes.post('/doctors', notInDemo);
deskRoutes.route('/doctors/:id').put(notInDemo).delete(notInDemo);

deskRoutes.put('/clinic', async (req, res) => {
  await Clinic.updateOne({ _id: req.user.clinic }, { $set: clinicSchema.parse(req.body) });
  announce(req.user.clinic);
  res.json({ ok: true });
});

deskRoutes.post('/doctors', async (req, res) => {
  const details = doctorSchema.parse(req.body);
  const doctors = await Doctor.find({ clinic: req.user.clinic, removed: false });
  if (doctors.length >= MAX_DOCTORS) throw new HttpError(409, `A clinic can have ${MAX_DOCTORS} doctors.`);
  // Give each doctor a colour nobody else has, for as long as there are enough.
  const used = new Set(doctors.map((doctor) => doctor.color));
  const free = Array.from({ length: COLOR_COUNT }, (_, i) => i).find((color) => !used.has(color));
  await Doctor.create({ ...details, clinic: req.user.clinic, color: free ?? doctors.length % COLOR_COUNT });
  announce(req.user.clinic);
  res.status(201).json({ ok: true });
});

deskRoutes.put('/doctors/:id', async (req, res) => {
  const doctor = await ownDoctor(req);
  doctor.set(doctorSchema.parse(req.body));
  await doctor.save();
  const today = await line.todaysLine(doctor._id);
  if (today) {
    today.limit = doctor.dailyLimit;
    await today.save();
  }
  announce(req.user.clinic);
  res.json({ ok: true });
});

deskRoutes.delete('/doctors/:id', async (req, res) => {
  const doctor = await ownDoctor(req);
  if ((await line.todaysLine(doctor._id))?.open) throw new HttpError(409, "Close this doctor's line first.");
  doctor.removed = true;
  await doctor.save();
  announce(req.user.clinic);
  res.status(204).end();
});

const doctorActions = {
  open: (doctor) => line.openLine(doctor),
  close: (doctor) => line.closeLine(doctor),
  next: (doctor, body) => line.callNext(doctor, nextSchema.parse(body)),
  'undo-missed': (doctor, body) => line.undoMissed(doctor, undoMissedSchema.parse(body)),
  pause: (doctor, body) => line.pauseLine(doctor, pauseSchema.parse(body).minutes),
  resume: (doctor) => line.resumeLine(doctor),
  late: (doctor, body) => line.startLate(doctor, lateSchema.parse(body).minutes),
  'stop-tokens': (doctor) => line.setAccepting(doctor, false),
  'allow-tokens': (doctor) => line.setAccepting(doctor, true),
  'walk-in': (doctor, body) => line.takeToken(doctor, walkInSchema.parse(body), { walkIn: true }),
};
for (const [name, run] of Object.entries(doctorActions)) {
  deskRoutes.post(`/doctors/:id/${name}`, async (req, res) => {
    const doctor = await ownDoctor(req);
    await run(doctor, req.body);
    res.json({ doctor: await line.presentDesk(doctor) });
  });
}

const tokenActions = {
  first: (token) => line.moveFirst(token),
  later: (token, body) => line.moveLater(token, laterSchema.parse(body).behind),
  restore: (token, body) => line.restore(token, restoreSchema.parse(body ?? {})),
  here: (token) => line.markHere(token),
  remove: (token) => line.giveUp(token),
};
for (const [name, run] of Object.entries(tokenActions)) {
  deskRoutes.post(`/tokens/:id/${name}`, async (req, res) => {
    const token = await ownToken(req);
    await run(token, req.body);
    res.json({ doctor: await line.presentDesk(await Doctor.findById(token.doctor)) });
  });
}
