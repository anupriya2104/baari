import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { minutesFrom, today } from '../lib/time.js';
import { Clinic } from '../models/Clinic.js';
import { Doctor } from '../models/Doctor.js';
import { Line } from '../models/Line.js';
import { Token } from '../models/Token.js';
import { User } from '../models/User.js';
import { CLINICS, DEMO_PASSWORD, PATIENTS } from './data.js';

/** Empties the database and fills it with sample clinics. */
export async function seed() {
  await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const { email, clinic: details, doctors } of CLINICS) {
    const clinic = await Clinic.create({ ...details, sample: true });
    await User.create({ email, passwordHash, clinic: clinic._id });
    for (const [color, doctor] of doctors.entries()) {
      await Doctor.create({ ...doctor, clinic: clinic._id, color });
    }
  }
  await fillToday();
}

/** Gives the sample doctors a busy day, as if the clinic had been open for a while. */
async function fillToday() {
  const now = new Date();
  for (const { clinic: { slug }, doctors } of CLINICS) {
    const clinic = await Clinic.findOneAndUpdate({ slug }, { $set: { sample: true } }, { returnDocument: 'after' });
    if (!clinic) continue;
    // What earlier visitors typed is not needed after their day.
    const past = await Line.distinct('_id', { clinic: clinic._id, day: { $ne: today() } });
    await Token.deleteMany({ line: { $in: past } });
    for (const { name, line: plan } of doctors) {
      const doctor = plan && (await Doctor.findOne({ clinic: clinic._id, name, removed: false }));
      if (!doctor || (await Line.exists({ doctor: doctor._id, day: today() }))) continue;

      const { seen, waiting } = plan;
      const minutes = Array.from({ length: seen }, (_, i) => doctor.usualMinutes + [1, -2, 0, 3, -1][i % 5]);
      const line = await Line.create({
        doctor: doctor._id, clinic: clinic._id, day: today(), limit: doctor.dailyLimit,
        lastNumber: seen + 1 + waiting, turn: seen + 1, seenCount: seen,
        seenMinutes: minutes.reduce((a, b) => a + b, 0), recentMinutes: minutes.slice(-10),
      });
      await Token.insertMany(
        Array.from({ length: seen + 1 + waiting }, (_, i) => {
          const status = i < seen ? 'done' : i === seen ? 'called' : 'waiting';
          const place = i - seen; // 1 is next to go in
          return {
            line: line._id, doctor: doctor._id, clinic: clinic._id, number: i + 1, rank: i + 1, status,
            name: PATIENTS[(i + doctor.color * 7) % PATIENTS.length],
            phone: i % 4 === 3 ? null : `90000000${String(i + 10).padStart(2, '0')}`,
            walkIn: i % 4 === 3,
            here: status !== 'waiting' || place <= 3 || i % 4 === 3,
            travel: [10, 20, 30][i % 3],
            calledAt: status === 'waiting' ? null : minutesFrom(now, status === 'called' ? -3 : -8 * (seen - i) - 3),
            finishedAt: status === 'done' ? minutesFrom(now, -8 * (seen - i - 1) - 3) : null,
          };
        }),
      );
    }
  }
}

let filled = null;

/** On a hosted demo, starts a fresh sample day after midnight so visitors never find empty clinics. */
export async function keepDemoFresh(req, res, next) {
  const day = today();
  // Requests that arrive together share the same promise, so the work is done once.
  if (filled?.day !== day) filled = { day, work: fillToday() };
  try {
    await filled.work;
  } catch (err) {
    filled = null;
    throw err;
  }
  next();
}
