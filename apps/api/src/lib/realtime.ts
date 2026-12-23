import Pusher from 'pusher';
import { env } from '../config/env';

// Channel + event names shared with the web client (useSocialFeed)
export const POSTS_CHANNEL = 'posts';
export const POST_INSERTED_EVENT = 'inserted';

const pusher = new Pusher({
  appId: env.PUSHER_APP_ID,
  key: env.PUSHER_KEY,
  secret: env.PUSHER_SECRET,
  cluster: env.PUSHER_CLUSTER,
  useTLS: true,
});

// Payload sent to every subscribed browser (the delta, never the whole feed)
export interface PostEvent {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: string;
  clientRequestId?: string;
}

// Best-effort broadcast: the post is already saved, so a Pusher outage
// must not turn a successful create into an error for the author.
export async function publishPost(post: PostEvent): Promise<boolean> {
  try {
    await pusher.trigger(POSTS_CHANNEL, POST_INSERTED_EVENT, post);
    return true;
  } catch (err) {
    console.error('[realtime] Pusher trigger failed:', err instanceof Error ? err.message : err);
    return false;
  }
}