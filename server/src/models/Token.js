import { randomBytes } from 'node:crypto';
import { Schema, model } from 'mongoose';
import { config } from '../config.js';

const DAY_MS = 86_400_000;

const tokenSchema = new Schema(
  {
    // The secret in the patient's link. 128 random bits, so it can't be guessed.
    key: { type: String, required: true, default: () => randomBytes(16).toString('base64url') },
    line: { type: Schema.Types.ObjectId, ref: 'Line', required: true },
    doctor: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    clinic: { type: Schema.Types.ObjectId, ref: 'Clinic', required: true },
    number: { type: Number, required: true }, // printed on the token, never changes
    rank: { type: Number, required: true }, // place in the line, can change
    name: { type: String, required: true },
    phone: { type: String, default: null },
    // Phone and name together, for tokens taken online. A family shares one
    // phone, so the phone alone must not count as a duplicate.
    person: { type: String },
    aheadAtStart: { type: Number, default: 0 }, // to show how far the line has come
    status: { type: String, enum: ['waiting', 'called', 'done', 'missed', 'left'], default: 'waiting' },
    walkIn: { type: Boolean, default: false },
    here: { type: Boolean, default: false },
    travel: { type: Number, default: 0 }, // minutes needed to reach the clinic
    calledAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    // MongoDB deletes the document by itself at this moment (TTL index below).
    expireAt: { type: Date, default: () => new Date(Date.now() + config.keepTokensDays * DAY_MS) },
  },
  { timestamps: true },
);

tokenSchema.index({ key: 1 }, { unique: true });
tokenSchema.index({ line: 1, number: 1 }, { unique: true });
tokenSchema.index({ line: 1, status: 1, rank: 1 });
tokenSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
// The same person can't wait twice in one line, however fast they tap.
// `person` is cleared when a token is finished, so they may take another later.
tokenSchema.index(
  { line: 1, person: 1 },
  { unique: true, partialFilterExpression: { person: { $type: 'string' } } },
);
// Only one patient can be inside at a time.
tokenSchema.index(
  { line: 1 },
  { unique: true, name: 'one_called_per_line', partialFilterExpression: { status: 'called' } },
);

export const Token = model('Token', tokenSchema);
