import { Router } from 'express';
import mongoose from 'mongoose';
import { notFound } from '../lib/errors.js';
import { openStream } from '../lib/live.js';
import { laterSchema, takeSchema, travelSchema } from '../lib/schemas.js';
import { Clinic } from '../models/Clinic.js';
import { Doctor } from '../models/Doctor.js';
import * as line from '../services/line.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const presentClinic = (clinic) => ({
  id: clinic.id,
  name: clinic.name,
  slug: clinic.slug,
  kind: clinic.kind,
  address: clinic.address,
  area: clinic.area,
  city: clinic.city,
  phone: clinic.phone,
});

async function withDoctors(clinic) {
  const doctors = await Doctor.find({ clinic: clinic._id, removed: false }).sort('createdAt');
  return { ...presentClinic(clinic), doctors: await Promise.all(doctors.map(line.presentPublic)) };
}

export const publicRoutes = Router();

publicRoutes.get('/clinics', async (req, res) => {
  const words = String(req.query.q ?? '').trim().slice(0, 60).split(/\s+/).filter(Boolean);
  // Every word must match something about the clinic or one of its doctors.
  const conditions = await Promise.all(
    words.map(async (word) => {
      const pattern = { $regex: escapeRegex(word), $options: 'i' };
      const byDoctor = await Doctor.distinct('clinic', { removed: false, $or: [{ name: pattern }, { speciality: pattern }] });
      return {
        $or: [{ name: pattern }, { kind: pattern }, { area: pattern }, { city: pattern }, { _id: { $in: byDoctor } }],
      };
    }),
  );
  const clinics = await Clinic.find(conditions.length ? { $and: conditions } : {}).sort('createdAt').limit(24);
  res.json({ clinics: await Promise.all(clinics.map(withDoctors)) });
});

publicRoutes.get('/clinics/:slug', async (req, res) => {
  const clinic = await Clinic.findOne({ slug: req.params.slug });
  if (!clinic) throw notFound('clinic');
  res.json({ clinic: await withDoctors(clinic) });
});

publicRoutes.get('/clinics/:id/live', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !(await Clinic.exists({ _id: req.params.id }))) throw notFound('clinic');
  openStream(req.params.id, res);
});

publicRoutes.post('/doctors/:id/tokens', async (req, res) => {
  const patient = takeSchema.parse(req.body);
  const doctor = await Doctor.findOne({ _id: req.params.id, removed: false });
  if (!doctor) throw notFound('doctor');
  const token = await line.takeToken(doctor, patient);
  res.status(201).json({ token: await line.presentToken(token) });
});

// Knowing the secret key in the link is what lets a patient see and change a token.
const byKey = (req) => line.findToken({ key: req.params.key });

publicRoutes.get('/tokens/:key', async (req, res) => {
  res.json({ token: await line.presentToken(await byKey(req)) });
});

const actions = {
  here: (token) => line.markHere(token),
  travel: (token, body) => line.setTravel(token, travelSchema.parse(body).travel),
  later: (token, body) => line.moveLater(token, laterSchema.parse(body).behind),
  back: (token) => line.comeBack(token),
  leave: (token) => line.giveUp(token),
};
for (const [name, run] of Object.entries(actions)) {
  publicRoutes.post(`/tokens/:key/${name}`, async (req, res) => {
    await run(await byKey(req), req.body);
    res.json({ token: await line.presentToken(await byKey(req)) });
  });
}
