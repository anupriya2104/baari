import { config } from '../config.js';
import { connect, disconnect } from '../db.js';
import { User } from '../models/User.js';
import { CLINICS, DEMO_EMAIL, DEMO_PASSWORD } from './data.js';
import { seed } from './seed.js';

await connect(config.mongoUri);

const real = await User.countDocuments({ email: { $nin: CLINICS.map(({ email }) => email) } });
if (real && !process.argv.includes('--force')) {
  console.error(`This database has ${real} real clinic(s). Seeding would erase everything.`);
  console.error('If you are sure, run: npm run seed -- --force');
  await disconnect();
  process.exit(1);
}

await seed();
console.log(`Added ${CLINICS.length} sample clinics.`);
console.log(`Sign in as ${DEMO_EMAIL} with the password "${DEMO_PASSWORD}".`);
await disconnect();
