import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { endSession, startSession } from '../lib/auth.js';
import { HttpError } from '../lib/errors.js';
import { loginSchema, registerSchema } from '../lib/schemas.js';
import { Clinic } from '../models/Clinic.js';
import { User } from '../models/User.js';
import { DEMO_EMAIL } from '../seed/data.js';

// Compared against when the email is unknown, so both cases take the same time
// and the response doesn't reveal which clinics have an account.
const DUMMY_HASH = bcrypt.hashSync('nobody-has-this-password', 10);

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function createClinic(details) {
  const base = slugify(`${details.name} ${details.area}`) || 'clinic';
  try {
    return await Clinic.create({ ...details, slug: base });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return Clinic.create({ ...details, slug: `${base}-${randomBytes(2).toString('hex')}` });
  }
}

async function presentUser(user) {
  if (!user) return null;
  const { clinic } = await user.populate('clinic');
  return { email: user.email, clinic: { id: clinic.id, name: clinic.name, slug: clinic.slug, sample: clinic.sample } };
}

export const authRoutes = Router();

authRoutes.get('/me', async (req, res) => {
  res.json({ user: await presentUser(req.user), demo: config.demo });
});

authRoutes.post('/register', async (req, res) => {
  const { email, password, ...details } = registerSchema.parse(req.body);
  const message = 'That email already has an account. Sign in instead.';
  const taken = new HttpError(409, message, { email: message });
  if (await User.exists({ email })) throw taken;
  const passwordHash = await bcrypt.hash(password, 10);
  const clinic = await createClinic(details);
  try {
    const user = await User.create({ email, passwordHash, clinic: clinic._id });
    startSession(res, user);
    res.status(201).json({ user: await presentUser(user) });
  } catch (err) {
    await Clinic.deleteOne({ _id: clinic._id }); // don't leave a clinic nobody can manage
    if (err.code === 11000) throw taken;
    throw err;
  }
});

authRoutes.post('/login', async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw new HttpError(401, "That email and password don't match.");
  startSession(res, user);
  res.json({ user: await presentUser(user) });
});

authRoutes.post('/demo', async (req, res) => {
  const user = config.demo ? await User.findOne({ email: DEMO_EMAIL }) : null;
  if (!user) throw new HttpError(404, 'The sample clinic is not available here.');
  startSession(res, user);
  res.json({ user: await presentUser(user) });
});

authRoutes.post('/logout', (req, res) => {
  endSession(res);
  res.status(204).end();
});
