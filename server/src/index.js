import { createApp } from './app.js';
import { config } from './config.js';
import { connect, disconnect } from './db.js';
import { closeStreams } from './lib/live.js';

try {
  await connect(config.mongoUri);
} catch (err) {
  console.error(`Could not reach MongoDB: ${err.message}`);
  console.error('Check MONGODB_URI in server/.env, or run "npm run demo" to use a temporary database.');
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  console.log(`Baari is running at http://localhost:${config.port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await disconnect();
      process.exit(0);
    });
    closeStreams();
    // Give requests in progress a second to finish, then stop waiting for open connections.
    setTimeout(() => server.closeAllConnections(), 1000).unref();
  });
}
