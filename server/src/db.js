import mongoose from 'mongoose';

export async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  // Build indexes before serving traffic. The unique index on DayLock is what
  // prevents double bookings, so the app must not run without it.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export const disconnect = () => mongoose.disconnect();
