import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from '../config/env';

// Some ISP / router DNS servers refuse SRV lookups from Node on Windows
// (querySrv ECONNREFUSED). Use public resolvers for the mongodb+srv lookup.
dns.setServers(['8.8.8.8', '1.1.1.1']);

// Mongoose 8: promise-based connect, no legacy flags
// (useNewUrlParser / useUnifiedTopology were removed and must not be passed)
export async function connectDB(): Promise<void> {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));

  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB, // overrides any database name inside the URI
    serverSelectionTimeoutMS: 10_000, // fail fast if Atlas is unreachable
  });
}

// Graceful shutdown helper used by server.ts
export async function disconnectDB(): Promise<void> {
  await mongoose.connection.close();
}