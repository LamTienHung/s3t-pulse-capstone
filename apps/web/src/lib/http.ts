import { z } from 'zod';

// Fail loudly at startup when the api URL is missing or malformed
const parsedUrl = z.url().safeParse(import.meta.env.VITE_API_URL);
if (!parsedUrl.success) {
  throw new Error('VITE_API_URL is missing or invalid. Copy .env.example to .env and fill it in.');
}
const API_URL = parsedUrl.data.replace(/\/$/, '');

// HTTP failure that keeps the status code (401, 400…) for the UI
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  token?: string; // Firebase ID token → Authorization: Bearer
  json?: unknown; // JSON body (media never goes through this helper)
  signal?: AbortSignal;
  cache?: RequestCache; // e.g. 'no-cache' for data that is polled
}

// Reads the { error } message the api returns on 4xx/5xx, if any
async function readError(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // body was not JSON
  }
  return `Request failed (HTTP ${res.status})`;
}

// One fetch wrapper for the whole app: res.ok checked, body parsed by Zod at the boundary
export async function apiFetch<T>(path: string, schema: z.ZodType<T>, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.json !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.json === undefined ? undefined : JSON.stringify(options.json),
    signal: options.signal,
    cache: options.cache,
  });

  if (!res.ok) throw new HttpError(await readError(res), res.status);
  // 204 No Content (e.g. DELETE): there is no body to parse
  return schema.parse(res.status === 204 ? undefined : await res.json());
}