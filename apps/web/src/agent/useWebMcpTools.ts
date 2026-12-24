import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useAuthState } from '../context/AuthContext';
import { requestUserInteraction } from './consent';
import { getModelContext } from './modelContext';
import { createTools } from './tools';

// Registers the S3T Pulse tools with the browser's agent (WebMCP) for as long as the app shell is
// mounted. Tools are registered once; they read the latest user / navigate through refs.
export function useWebMcpTools(): void {
  const navigate = useNavigate();
  const { user } = useAuthState();
  const latest = useRef({ navigate, user });
  useEffect(() => {
    latest.current = { navigate, user };
  }, [navigate, user]);

  useEffect(() => {
    const modelContext = getModelContext();
    if (!modelContext) return; // no WebMCP in this browser

    const controller = new AbortController(); // aborting = unregistering every tool (StrictMode-safe)
    const tools = createTools({
      navigate: (path) => void latest.current.navigate(path),
      getUser: () => latest.current.user,
      requestUserInteraction,
    });

    const registered = Promise.allSettled(
      tools.map((tool) => Promise.resolve(modelContext.registerTool(tool, { signal: controller.signal }))),
    ).then((results) => {
      results.forEach((r, i) => {
        if (r.status === 'rejected') console.warn(`[webmcp] could not register ${tools[i]?.name}:`, r.reason);
      });
    });
    modelContext.waitForToolsUntil?.(registered); // agents wait for the full list instead of a partial one

    return () => controller.abort();
  }, []);
}