import { z } from 'zod';
import { CLINIC_KINDS } from '../models/Clinic.js';

const text = (label, min, max) =>
  z
    .string({ error: `${label} is needed.` })
    .trim()
    .min(min, min === 1 ? `${label} is needed.` : `${label} needs at least ${min} characters.`)
    .max(max, `${label} can be at most ${max} characters.`);

/** Accepts '+91 98765 43210', '098765-43210' and so on. Keeps the ten digits. */
const mobile = z
  .string({ error: 'Mobile number is needed.' })
  .transform((value) => value.replace(/[\s-]/g, '').replace(/^(\+91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number.'));

const email = z
  .string({ error: 'Email is needed.' })
  .trim()
  .toLowerCase()
  .pipe(z.email('That email address does not look right.'));

export const clinicSchema = z.object({
  name: text('Clinic name', 3, 60),
  kind: z.enum(CLINIC_KINDS, { error: 'Choose what kind of clinic it is.' }),
  address: text('Address', 5, 140),
  area: text('Area', 2, 40),
  city: text('City', 2, 40),
  phone: text('Clinic phone', 6, 20).regex(/^[+\d][\d\s-]+$/, 'Use digits only.'),
});

export const registerSchema = clinicSchema.extend({
  email,
  // bcrypt ignores everything after 72 bytes, so longer passwords would be misleading.
  password: z
    .string({ error: 'Password is needed.' })
    .min(8, 'Password needs at least 8 characters.')
    .refine((value) => Buffer.byteLength(value) <= 72, 'Password is too long.'),
});

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Password is needed.' }).min(1, 'Password is needed.'),
});

export const doctorSchema = z.object({
  // The form starts with 'Dr. ', which is not a name yet.
  name: text('Name', 3, 50).refine((name) => /\p{L}.*\p{L}/u.test(name.replace(/^dr\b\.?/i, '')), 'Enter the doctor’s name.'),
  speciality: text('Speciality', 3, 50),
  room: text('Room', 1, 20),
  startsAt: z.string({ error: 'Choose a start time.' }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a start time.'),
  usualMinutes: z.number({ error: 'Enter the minutes.' }).int().min(1, 'At least 1 minute.').max(45, 'At most 45 minutes.'),
  dailyLimit: z.number({ error: 'Enter a number.' }).int().min(1, 'At least 1.').max(300, 'At most 300.'),
});

export const takeSchema = z.object({ name: text('Name', 2, 40), phone: mobile, travel: z.number().int().min(0).max(180) });

export const walkInSchema = z.object({
  name: text('Name', 2, 40),
  phone: z.union([z.literal('').transform(() => null), mobile]).nullish(),
});

export const travelSchema = z.object({ travel: z.number().int().min(1).max(180) });
export const laterSchema = z.object({ behind: z.number().int().min(1).max(5) });
export const pauseSchema = z.object({ minutes: z.number().int().min(5).max(120) });
export const lateSchema = z.object({ minutes: z.literal([0, 15, 30, 45, 60]) }); // 0: not late after all
export const restoreSchema = z.object({ rank: z.number().optional() });
export const undoMissedSchema = z.object({ turn: z.number().int().min(0), token: z.string().regex(/^[a-f\d]{24}$/i) });
export const nextSchema = z.object({
  turn: z.number().int().min(0),
  outcome: z.enum(['done', 'missed']).default('done'),
});
