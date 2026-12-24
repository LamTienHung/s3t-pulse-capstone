// requestUserInteraction(): the page's own consent gate for agent actions that change data.
// The current WebMCP draft no longer gives tools a requestUserInteraction() from the browser (the
// `execute` callback only receives { signal }), so the page asks the person itself, in a native
// <dialog> (ConsentDialog.tsx). A mutating tool runs only after an explicit "Allow".

export interface ConsentRequest {
  id: number;
  title: string;
  message: string;
  confirmLabel: string;
}

type Pending = ConsentRequest & { resolve: (allowed: boolean) => void };

export interface ConsentGate {
  request: (req: Omit<ConsentRequest, 'id'>, signal?: AbortSignal) => Promise<boolean>;
  answer: (id: number, allowed: boolean) => void;
  current: () => ConsentRequest | null;
  subscribe: (listener: () => void) => () => void;
}

// One question at a time (a queue): two agent calls can never stack two dialogs
export function createConsentGate(): ConsentGate {
  let queue: Pending[] = [];
  let nextId = 1;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  function answer(id: number, allowed: boolean): void {
    const entry = queue.find((p) => p.id === id);
    if (!entry) return; // already answered or cancelled
    queue = queue.filter((p) => p.id !== id);
    entry.resolve(allowed);
    emit();
  }

  function request(req: Omit<ConsentRequest, 'id'>, signal?: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      if (signal?.aborted) {
        resolve(false);
        return;
      }
      const entry: Pending = { ...req, id: nextId++, resolve };
      queue = [...queue, entry];
      emit();
      // The agent cancelled the call: close the question as "not allowed"
      signal?.addEventListener('abort', () => answer(entry.id, false), { once: true });
    });
  }

  return {
    request,
    answer,
    current: () => queue[0] ?? null,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// The app-wide gate used by the WebMCP tools and rendered by <ConsentDialog />
export const consentGate = createConsentGate();

export function requestUserInteraction(req: Omit<ConsentRequest, 'id'>, signal?: AbortSignal): Promise<boolean> {
  return consentGate.request(req, signal);
}