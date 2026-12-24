// MongoDB Change Streams → Pusher (Lab 5 / capstone slide 42).
// Routes only write to Mongo; this pipeline watches the collections and broadcasts every change.
// Whatever writes the document (the api, the seed script, Atlas UI), connected browsers see it once.
//
// Change streams need a replica set: MongoDB Atlas (even the free M0 tier) always is one.

export interface ChangeEventLike {
  _id: unknown; // resume token
  operationType: string;
  fullDocument?: unknown;
}

// The small part of the driver's ChangeStream this module uses (keeps it testable without Mongo)
export interface ChangeStreamLike {
  on(event: 'change', listener: (change: ChangeEventLike) => void): unknown;
  on(event: 'error', listener: (err: Error) => void): unknown;
  close(): Promise<void> | void;
}

export type WatchFn = (pipeline: Record<string, unknown>[], options: { fullDocument: 'updateLookup'; resumeAfter?: unknown }) => ChangeStreamLike;
export type PublishFn = (channel: string, event: string, payload: unknown) => Promise<boolean>;

export interface RealtimePipe {
  name: string; // for logs, e.g. "posts"
  watch: WatchFn;
  operations: ReadonlyArray<'insert' | 'update' | 'replace'>;
  channel: string;
  event: string;
  // Converts the full document into the public wire format (never sends raw Mongo documents)
  toPayload: (doc: unknown) => unknown;
}

export interface PipeOptions {
  publish: PublishFn;
  retryMs?: number;
  maxRetryMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

// Resume token too old for the oplog: the stream must restart from "now" instead
const CHANGE_STREAM_HISTORY_LOST = 286;

function errorCode(err: unknown): unknown {
  return typeof err === 'object' && err !== null && 'code' in err ? err.code : undefined;
}

// Starts one pipe and keeps it alive: on error it reopens the stream after a growing delay,
// resuming after the last delivered change so nothing is lost and nothing is sent twice.
// Returns a stop function for graceful shutdown.
export function startPipe(pipe: RealtimePipe, options: PipeOptions): () => Promise<void> {
  const { publish, retryMs = 1_000, maxRetryMs = 30_000 } = options;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));

  let stream: ChangeStreamLike | null = null;
  let resumeToken: unknown;
  let delay = retryMs;
  let timer: unknown = null;
  let stopped = false;

  const pipeline: Record<string, unknown>[] = [{ $match: { operationType: { $in: [...pipe.operations] } } }];

  const open = () => {
    timer = null;
    if (stopped) return;
    const current = pipe.watch(pipeline, {
      fullDocument: 'updateLookup', // updates arrive with the whole document, not just the diff
      ...(resumeToken === undefined ? {} : { resumeAfter: resumeToken }),
    });
    stream = current;

    current.on('change', (change) => {
      resumeToken = change._id;
      delay = retryMs; // healthy again: reset the back-off
      if (change.fullDocument === undefined || change.fullDocument === null) return; // deleted meanwhile
      void publish(pipe.channel, pipe.event, pipe.toPayload(change.fullDocument));
    });

    current.on('error', (err) => {
      if (stopped || stream !== current) return;
      console.error(`[changes] ${pipe.name} stream error, reopening in ${delay} ms:`, err.message);
      if (errorCode(err) === CHANGE_STREAM_HISTORY_LOST) resumeToken = undefined;
      stream = null;
      void current.close();
      timer = setTimer(open, delay);
      delay = Math.min(delay * 2, maxRetryMs);
    });
  };

  open();
  console.log(`[changes] watching ${pipe.name} → Pusher ${pipe.channel}/${pipe.event}`);

  return async () => {
    stopped = true;
    if (timer !== null) clearTimer(timer);
    await stream?.close();
  };
}

// Starts every pipe; returns one function that stops them all
export function startRealtime(pipes: RealtimePipe[], options: PipeOptions): () => Promise<void> {
  const stops = pipes.map((pipe) => startPipe(pipe, options));
  return async () => {
    await Promise.all(stops.map((stop) => stop()));
  };
}