import { Schema, model } from 'mongoose';

// Only clinic staff have accounts. Patients never need one.
const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    clinic: { type: Schema.Types.ObjectId, ref: 'Clinic', required: true },
  },
  { timestamps: true },
);

export const User = model('User', userSchema);
