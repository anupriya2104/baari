import { Schema, model } from 'mongoose';

/** One doctor's line on one day. */
const lineSchema = new Schema(
  {
    doctor: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    clinic: { type: Schema.Types.ObjectId, ref: 'Clinic', required: true },
    day: { type: String, required: true }, // 'YYYY-MM-DD'
    open: { type: Boolean, default: true },
    accepting: { type: Boolean, default: true }, // false: finish this line, take nobody new
    limit: { type: Number, required: true },
    lastNumber: { type: Number, default: 0 },
    // Goes up by one with every "call next". See callNext in services/line.js.
    turn: { type: Number, default: 0 },
    pausedUntil: { type: Date, default: null },
    startsLateAt: { type: Date, default: null }, // today's start, when the doctor is running late
    recentMinutes: { type: [Number], default: [] }, // the last few visits, for the estimate
    seenCount: { type: Number, default: 0 },
    seenMinutes: { type: Number, default: 0 },
    missedCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

lineSchema.index({ doctor: 1, day: 1 }, { unique: true });

export const Line = model('Line', lineSchema);
