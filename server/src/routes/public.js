import { Router } from 'express';
import mongoose from 'mongoose';
import { notFound } from '../lib/errors.js';
import { openStream } from '../lib/live.js';
import { laterSchema, takeSchema, travelSchema } from '../lib/schemas.js';
import { correct, matchingDoctors, patternFor, splitWords } from '../lib/search.js';
import { Clinic } from '../models/Clinic.js';
import { Doctor } from '../models/Doctor.js';
import * as line from '../services/line.js';

const presentClinic = (clinic) => ({
  id: clinic.id,
  name: clinic.name,
  slug: clinic.slug,
  kind: clinic.kind,
  address: clinic.address,
  area: clinic.area,
  city: clinic.city,
  phone: clinic.phone,
  sample: clinic.sample,
});

async function withDoctors(clinic) {
  const doctors = await Doctor.find({ clinic: clinic._id, removed: false }).sort('createdAt');
  return { ...presentClinic(clinic), doctors: await Promise.all(doctors.map(line.presentPublic)) };
}

export const publicRoutes = Router();

/** Every word must match something about the clinic or one of its doctors. */
async function findClinics(words) {
  const conditions = await Promise.all(
    words.map(async (word) => {
      const pattern = patternFor(word);
      const byDoctor = await Doctor.distinct('clinic', { removed: false, $or: [{ name: pattern }, { speciality: pattern }] });
      return {
        $or: [{ name: pattern }, { kind: pattern }, { area: pattern }, { city: pattern }, { _id: { $in: byDoctor } }],
      };
    }),
  );
  return Clinic.find(conditions.length ? { $and: conditions } : {}).sort('createdAt').limit(24);
}

/** Every word that appears in a clinic's or doctor's details, to correct typing mistakes with. */
async function knownWords() {
  const texts = await Promise.all([
    ...['name', 'kind', 'area', 'city'].map((field) => Clinic.distinct(field)),
    ...['name', 'speciality'].map((field) => Doctor.distinct(field, { removed: false })),
  ]);
  return new Set(texts.flat().join(' ').toLowerCase().split(/[^\p{L}]+/u).filter((word) => word.length > 2));
}

publicRoutes.get('/clinics', async (req, res) => {
  let words = splitWords(req.query.q);
  let clinics = await findClinics(words);
  let corrected = null;
  // Looking for typing mistakes is slower, so only when nothing was found.
  if (clinics.length === 0) {
    const known = await knownWords();
    const better = words.map((word) => correct(word, known));
    clinics = await findClinics(better);
    if (clinics.length) [words, corrected] = [better, better.join(' ')];
  }
  const found = await Promise.all(clinics.map(withDoctors));
  res.json({
    corrected,
    clinics: found.map((clinic) => ({ ...clinic, matches: words.length ? matchingDoctors(clinic.doctors, words).map((doctor) => doctor.id) : null })),
  });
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
  'more-time': (token) => line.needMoreTime(token),
  leave: (token) => line.giveUp(token),
};
for (const [name, run] of Object.entries(actions)) {
  publicRoutes.post(`/tokens/:key/${name}`, async (req, res) => {
    await run(await byKey(req), req.body);
    res.json({ token: await line.presentToken(await byKey(req)) });
  });
}
