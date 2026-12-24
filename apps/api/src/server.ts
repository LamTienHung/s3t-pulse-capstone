import { env } from './config/env'; // validates env first, exits on bad config
import { connectDB, disconnectDB } from './lib/db';
import { startRealtime } from './lib/changeStreams';
import { broadcast } from './lib/realtime';
import { realtimePipes } from './lib/realtimePipes';
import { createApp } from './app';

await connectDB();

// Mongo Change Streams → Pusher: live updates no longer depend on which route wrote the data
const stopRealtime = startRealtime(realtimePipes, { publish: broadcast });

const app = createApp();
const server = app.listen(env.PORT, () => {
  console.log(`[api] Listening on http://localhost:${env.PORT}`);
  console.log(`[api] Allowed origins: ${env.CORS_ORIGINS.join(', ')}`);
});

// Graceful shutdown: stop accepting requests, close the change streams, then the DB connection
async function shutdown(signal: string): Promise<void> {
  console.log(`[api] ${signal} received, shutting down…`);
  server.close();
  await stopRealtime();
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));