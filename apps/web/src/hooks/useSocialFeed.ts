import { useEffect, useReducer, useState } from 'react';
import Pusher from 'pusher-js';
import { apiFetch } from '../lib/http';
import { PostListSchema, PostSchema } from '../schemas/post';
import { feedReducer, initialFeedState } from '../features/feed/feedReducer';

// Feed state: one initial GET, then Pusher deltas only (never a full refetch per event)
export function useSocialFeed() {
  const [state, dispatch] = useReducer(feedReducer, initialFeedState);
  const [live, setLive] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Initial page of posts; aborted on unmount (StrictMode mounts twice in dev)
  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/v2/posts', PostListSchema, { signal: controller.signal })
      .then((posts) => dispatch({ type: 'loaded', posts }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load the feed');
      });
    return () => controller.abort();
  }, []);

  // Real-time deltas, subscribed once per mount
  useEffect(() => {
    const key = import.meta.env.VITE_PUSHER_KEY;
    const cluster = import.meta.env.VITE_PUSHER_CLUSTER;
    if (!key || !cluster) return; // real-time disabled when not configured

    let pusher: Pusher | null = null;

    // Connect on the next macrotask. StrictMode (dev) runs mount → cleanup → mount synchronously,
    // so the first timer is cleared before it fires and no socket is opened and closed while
    // still CONNECTING (that produced "WebSocket is closed before the connection is established").
    const timer = window.setTimeout(() => {
      const client = new Pusher(key, { cluster });
      pusher = client;
      client.connection.bind('state_change', (states: { current: string }) => {
        setLive(states.current === 'connected');
      });

      const channel = client.subscribe('posts');
      channel.bind('inserted', (raw: unknown) => {
        // Runtime parse boundary: malformed payloads are ignored
        const parsed = PostSchema.safeParse(raw);
        if (parsed.success) dispatch({ type: 'remoteInserted', post: parsed.data });
      });
    }, 0);

    // Clean teardown: no pending connect, no leaked listeners or sockets
    return () => {
      window.clearTimeout(timer);
      if (pusher) {
        pusher.channel('posts')?.unbind_all();
        pusher.unsubscribe('posts');
        pusher.connection.unbind_all();
        pusher.disconnect();
      }
      setLive(false);
    };
  }, []);

  return { items: state.items, loaded: state.loaded, live, loadError, dispatch };
}