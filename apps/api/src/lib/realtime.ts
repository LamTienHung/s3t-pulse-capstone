import Pusher from 'pusher';
import { env } from '../config/env';

// Channel + event names shared with the web client
export const POSTS_CHANNEL = 'posts';
export const POST_INSERTED_EVENT = 'inserted';
export const REELS_CHANNEL = 'reels';
export const REEL_INSERTED_EVENT = 'inserted';
export const DOSSIERS_CHANNEL = 'dossiers';
export const DOSSIER_CHANGED_EVENT = 'changed';
export const PETITIONS_CHANNEL = 'petitions';
export const PETITION_COUNTED_EVENT = 'counted';

const pusher = new Pusher({
  appId: env.PUSHER_APP_ID,
  key: env.PUSHER_KEY,
  secret: env.PUSHER_SECRET,
  cluster: env.PUSHER_CLUSTER,
  useTLS: true,
});

// Best-effort broadcast of one delta. The data is already saved in Mongo, so a Pusher
// outage only delays live updates (clients still get it on their next load); it never throws.
export async function broadcast(channel: string, event: string, payload: unknown): Promise<boolean> {
  try {
    await pusher.trigger(channel, event, payload);
    return true;
  } catch (err) {
    console.error(`[realtime] Pusher trigger ${channel}/${event} failed:`, err instanceof Error ? err.message : err);
    return false;
  }
}