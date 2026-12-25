// Runs the whole app with a throwaway database and sample clinics,
// so it can be tried without installing MongoDB. Nothing is kept afterwards.
import { MongoMemoryServer } from 'mongodb-memory-server';

console.log('Starting a temporary MongoDB (the first run downloads it, which takes a few minutes)...');
const mongo = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongo.getUri('baari');
process.env.DEMO = 'true';

// Imported only now, because config.js reads the environment when it loads.
const { connect } = await import('./db.js');
const { seed } = await import('./seed/seed.js');
const { createApp } = await import('./app.js');
const { config } = await import('./config.js');

await connect(config.mongoUri);
await seed();
createApp().listen(config.port, () => {
  console.log(`\nBaari is ready at http://localhost:${config.port}`);
  console.log(`  Patient:       http://localhost:${config.port}/c/neem-tree`);
  console.log(`  Reception:     http://localhost:${config.port}/sign-in  (then "Try the reception desk")`);
  console.log(`  Waiting room:  http://localhost:${config.port}/c/neem-tree/screen`);
  console.log('\nPress Ctrl+C to stop.');
});

process.on('SIGINT', async () => {
  await mongo.stop();
  process.exit(0);
});
