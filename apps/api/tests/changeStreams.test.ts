import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { startPipe, type ChangeEventLike, type ChangeStreamLike, type RealtimePipe } from '../src/lib/changeStreams';
import { toPostEvent } from '../src/lib/postEvent';

// A fake driver ChangeStream: tests push "change" and "error" events into it
class FakeStream extends EventEmitter implements ChangeStreamLike {
  closed = false;
  close() {
    this.closed = true;
  }
}

function setup() {
  const streams: FakeStream[] = [];
  const watch = vi.fn(() => {
    const s = new FakeStream();
    streams.push(s);
    return s;
  });
  const publish = vi.fn(async () => true);
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const pipe: RealtimePipe = {
    name: 'posts',
    watch,
    operations: ['insert'],
    channel: 'posts',
    event: 'inserted',
    toPayload: (doc) => ({ wire: doc }),
  };
  const stop = startPipe(pipe, {
    publish,
    retryMs: 1000,
    maxRetryMs: 4000,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: vi.fn(),
  });
  const change = (i: number, c: ChangeEventLike) => streams[i]?.emit('change', c);
  const fail = (i: number, err: Error) => streams[i]?.emit('error', err);
  return { streams, watch, publish, timers, stop, change, fail };
}

describe('startPipe (change stream → Pusher)', () => {
  it('opens one stream for the listed operations, with full documents and no resume token', () => {
    const { watch } = setup();
    expect(watch).toHaveBeenCalledOnce();
    expect(watch).toHaveBeenCalledWith([{ $match: { operationType: { $in: ['insert'] } } }], { fullDocument: 'updateLookup' });
  });

  it('every change is published once, converted to the wire format', () => {
    const { change, publish } = setup();
    change(0, { _id: 't1', operationType: 'insert', fullDocument: { caption: 'a' } });
    expect(publish).toHaveBeenCalledOnce();
    expect(publish).toHaveBeenCalledWith('posts', 'inserted', { wire: { caption: 'a' } });
  });

  it('a change without a document (deleted meanwhile) is skipped', () => {
    const { change, publish } = setup();
    change(0, { _id: 't1', operationType: 'update', fullDocument: null });
    expect(publish).not.toHaveBeenCalled();
  });

  it('on error: closes, reopens after a back-off and resumes after the last delivered change', () => {
    const { streams, watch, timers, change, fail } = setup();
    change(0, { _id: 'token-7', operationType: 'insert', fullDocument: {} });
    fail(0, new Error('connection reset'));

    expect(streams[0]?.closed).toBe(true);
    expect(timers.map((t) => t.ms)).toEqual([1000]);
    timers[0]?.fn();
    expect(watch).toHaveBeenLastCalledWith(expect.any(Array), { fullDocument: 'updateLookup', resumeAfter: 'token-7' });

    // Failing again doubles the delay, capped at maxRetryMs
    fail(1, new Error('again'));
    timers[1]?.fn();
    fail(2, new Error('again'));
    timers[2]?.fn();
    fail(3, new Error('again'));
    expect(timers.map((t) => t.ms)).toEqual([1000, 2000, 4000, 4000]);
  });

  it('a healthy change resets the back-off', () => {
    const { timers, change, fail } = setup();
    fail(0, new Error('x'));
    timers[0]?.fn();
    change(1, { _id: 't2', operationType: 'insert', fullDocument: {} });
    fail(1, new Error('y'));
    expect(timers.map((t) => t.ms)).toEqual([1000, 1000]);
  });

  it('resume token lost from the oplog (code 286) → restart from now, without resumeAfter', () => {
    const { watch, timers, change, fail } = setup();
    change(0, { _id: 'old-token', operationType: 'insert', fullDocument: {} });
    fail(0, Object.assign(new Error('history lost'), { code: 286 }));
    timers[0]?.fn();
    expect(watch).toHaveBeenLastCalledWith(expect.any(Array), { fullDocument: 'updateLookup' });
  });

  it('stop closes the stream, and later errors do not reopen it', async () => {
    const { streams, watch, timers, stop, fail } = setup();
    await stop();
    expect(streams[0]?.closed).toBe(true);
    fail(0, new Error('closed'));
    expect(timers).toHaveLength(0);
    expect(watch).toHaveBeenCalledOnce();
  });
});

describe('posts wire format used by the pipe', () => {
  it('string _id, ISO date, idempotency key kept, no Mongo internals', () => {
    const event = toPostEvent({
      _id: { toString: () => '665f1c2ab3c4d5e6f7a8b9c0' },
      authorUid: 'u1',
      username: 'Tester',
      caption: 'Round 14',
      mediaUrl: 'https://res.cloudinary.com/x/image/upload/a.jpg',
      createdAt: new Date('2026-12-16T08:00:00.000Z'),
      clientRequestId: 'req-1',
    });
    expect(event).toEqual({
      _id: '665f1c2ab3c4d5e6f7a8b9c0',
      authorUid: 'u1',
      username: 'Tester',
      caption: 'Round 14',
      mediaUrl: 'https://res.cloudinary.com/x/image/upload/a.jpg',
      createdAt: '2026-12-16T08:00:00.000Z',
      clientRequestId: 'req-1',
    });
  });
});
