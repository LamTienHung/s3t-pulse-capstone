// Minimal types for the WebMCP imperative API (W3C Web Machine Learning CG draft, Chrome origin trial).
// The API moved from navigator.modelContext to document.modelContext (Chrome 150, old one removed in 152);
// registerTool() returns a Promise (151) and a tool is unregistered by aborting the signal passed to it (148).

export interface ToolAnnotations {
  readOnlyHint?: boolean; // the tool does not change anything
  untrustedContentHint?: boolean; // the result contains user-written text (possible prompt injection)
  consequentialHint?: boolean; // high-stakes action: agents should confirm with the user first
}

export interface ModelContextTool {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>; // JSON Schema
  annotations?: ToolAnnotations;
  execute: (input: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<unknown>;
}

export interface ModelContextLike {
  registerTool: (tool: ModelContextTool, options?: { signal?: AbortSignal }) => Promise<void> | void;
  waitForToolsUntil?: (promise: Promise<unknown>) => void;
}

type WithModelContext = { modelContext?: ModelContextLike };

// Feature detection: no WebMCP in this browser → the app simply registers nothing
export function getModelContext(): ModelContextLike | null {
  if (typeof document === 'undefined') return null;
  const doc = document as Document & WithModelContext;
  const nav = navigator as Navigator & WithModelContext;
  return doc.modelContext ?? nav.modelContext ?? null;
}