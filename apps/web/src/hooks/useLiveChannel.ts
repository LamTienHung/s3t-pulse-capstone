import { useEffect, useRef, useState } from 'react';
import Pusher from 'pusher-js';

// Subscribes to one Pusher channel/event for the lifetime of the component and reports
// whether the socket is connected. Payloads are passed on raw: the caller parses them with Zod.
export function useLiveChannel(channelName: string, eventName: string, onEvent: (payload: unknown) => void): boolean {
  const [live, setLive] = useState(false);
  // Latest handler without re-subscribing when the caller re-renders
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const key = import.meta.env.VITE_PUSHER_KEY;
    const cluster = import.meta.env.VITE_PUSHER_CLUSTER;
    if (!key || !cluster) return; // real-time disabled when not configured

    let pusher: Pusher | null = null;
    // Connect on the next macrotask so StrictMode's mount → cleanup → mount never opens
    // and closes a socket that is still CONNECTING (Lab 6 HW1, F-29)
    const timer = window.setTimeout(() => {
      const client = new Pusher(key, { cluster });
      pusher = client;
      client.connection.bind('state_change', (states: { current: string }) => setLive(states.current === 'connected'));
      client.subscribe(channelName).bind(eventName, (payload: unknown) => handler.current(payload));
    }, 0);

    return () => {
      window.clearTimeout(timer);
      if (pusher) {
        pusher.channel(channelName)?.unbind_all();
        pusher.unsubscribe(channelName);
        pusher.connection.unbind_all();
        pusher.disconnect();
      }
      setLive(false);
    };
  }, [channelName, eventName]);

  return live;
}