import express, { type Express } from 'express';
import cors from 'cors';
import { env } from './config/env';
import { dossiersRouter } from './routes/dossiers';
import { mediaRouter } from './routes/media';
import { petitionsRouter } from './routes/petitions';
import { postsRouter } from './routes/posts';
import { reelsRouter } from './routes/reels';
import { streakRouter } from './routes/streak';
import { errorHandler, notFound } from './middleware/error';

// Express 5 app factory (kept separate from server.ts so it can be tested)
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by'); // do not advertise the framework

  // Basic hardening headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // CORS allowlist from env (no wildcard "*")
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow non-browser clients (curl, PowerShell) that send no Origin header
        if (!origin || env.CORS_ORIGINS.includes(origin)) callback(null, true);
        else callback(null, false);
      },
      allowedHeaders: ['Content-Type', 'Authorization'],
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    }),
  );

  // Small JSON bodies only: media never goes through JSON
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/v2/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  app.use('/api/v2/dossiers', dossiersRouter);
  app.use('/api/v2/media', mediaRouter);
  app.use('/api/v2/petitions', petitionsRouter);
  app.use('/api/v2/posts', postsRouter);
  app.use('/api/v2/reels', reelsRouter);
  app.use('/api/v2/streak', streakRouter);

  // Must be registered last
  app.use(notFound);
  app.use(errorHandler);

  return app;
}