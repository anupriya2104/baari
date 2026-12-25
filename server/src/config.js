import path from 'node:path';

// Settings already in the environment win over the ones in server/.env.
try {
  process.loadEnvFile(path.join(import.meta.dirname, '../.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err; // having no .env file is fine
}

const isProduction = process.env.NODE_ENV === 'production';

function jwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  // A guessable secret would let anyone sign in as anyone, so never fall back in production.
  if (isProduction) throw new Error('JWT_SECRET must be set in production');
  return 'local-development-only';
}

export const config = {
  isProduction,
  // Read when asked for, because tests set it after some modules have loaded.
  get isTest() {
    return process.env.NODE_ENV === 'test';
  },
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/baari',
  jwtSecret: jwtSecret(),
  demo: process.env.DEMO === 'true',
  keepTokensDays: 7,
};
