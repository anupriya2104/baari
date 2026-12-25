import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config } from './config.js';
import { loadUser } from './lib/auth.js';
import { HttpError, errorHandler } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { deskRoutes } from './routes/desk.js';
import { publicRoutes } from './routes/public.js';
import { keepDemoFresh } from './seed/seed.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

const limit = (minutes, max, message) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => config.isTest,
    handler: () => {
      throw new HttpError(429, message);
    },
  });

export function createApp() {
  const app = express();
  // Hosts such as Render sit behind one proxy; without this every visitor shares one IP.
  if (config.isProduction) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:'],
          // Would otherwise break the app when it is served over plain http locally.
          'upgrade-insecure-requests': config.isProduction ? [] : null,
        },
      },
    }),
  );
  app.use(compression());

  app.get('/api/health', (req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ ok });
  });

  // Generous, because a whole waiting room can share one IP address.
  app.use('/api', limit(1, 1500, 'Too many requests. Wait a minute and try again.'));
  app.use(
    ['/api/auth/login', '/api/auth/register'],
    limit(15, 20, 'Too many attempts. Try again in 15 minutes.'),
  );
  app.use(
    '/api/doctors/:id/tokens',
    limit(10, 60, 'Too many tokens from this network. Ask at the desk.'),
  );
  app.use('/api', cookieParser(), express.json({ limit: '20kb' }), loadUser);
  if (config.demo && !config.isTest) app.use('/api', keepDemoFresh);

  app.use('/api/auth', authRoutes);
  app.use('/api/desk', deskRoutes);
  app.use('/api', publicRoutes);
  app.use('/api', () => {
    throw new HttpError(404, 'There is nothing at that address.');
  });

  // In production one server does everything: API and built React app.
  if (existsSync(clientDist)) {
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(clientDist));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
