import { Schema, model } from 'mongoose';

export const COLOR_COUNT = 5;

const doctorSchema = new Schema(
  {
    clinic: { type: Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    name: { type: String, required: true },
    speciality: { type: String, required: true },
    room: { type: String, required: true },
    startsAt: { type: String, required: true }, // 'HH:MM', Indian time
    usualMinutes: { type: Number, required: true },
    dailyLimit: { type: Number, required: true },
    // Which of the token colours is this doctor's, as with real plastic tokens.
    color: { type: Number, required: true },
    photo: { type: String, default: null }, // file name in client/public/photos
    removed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Doctor = model('Doctor', doctorSchema);
