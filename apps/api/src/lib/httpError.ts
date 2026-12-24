// Errors that carry the HTTP status the client should see (handled by middleware/error.ts)
export function httpError(status: number, message: string): Error {
  return Object.assign(new Error(message), { status });
}