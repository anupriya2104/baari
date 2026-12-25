import { Schema, model } from 'mongoose';

export const CLINIC_KINDS = ['Family', 'Children', 'Dental', 'Eye', 'Skin', 'Women', 'ENT', 'Bones and joints', 'Other'];

const clinicSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true }, // used in links and QR codes
    kind: { type: String, enum: CLINIC_KINDS, required: true },
    address: { type: String, required: true },
    area: { type: String, required: true },
    city: { type: String, required: true },
    phone: { type: String, required: true },
    sample: { type: Boolean, default: false }, // an invented clinic that every demo visitor shares
  },
  { timestamps: true },
);

export const Clinic = model('Clinic', clinicSchema);
