import { env } from './config/env'; // validates env first, exits on bad config
import { connectDB, disconnectDB } from './lib/db';
import { createApp } from './app';

await connectDB();

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`[api] Listening on http://localhost:${env.PORT}`);
  console.log(`[api] Allowed origins: ${env.CORS_ORIGINS.join(', ')}`);
});

// Graceful shutdown: stop accepting requests, then close the DB connection
async function shutdown(signal: string): Promise<void> {
  console.log(`[api] ${signal} received, shutting down…`);
  server.close();
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));