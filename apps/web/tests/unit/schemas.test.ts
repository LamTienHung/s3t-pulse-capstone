import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, PostInputSchema, PostSchema, SignResponseSchema } from '../../src/schemas/post';

// In-memory File of a given size and MIME type (Node 20+ global File)
const makeFile = (bytes: number, type: string) => new File([new Uint8Array(bytes)], 'evidence.jpg', { type });

describe('PostSchema (api + Pusher wire format)', () => {
  const wire = {
    _id: '665f1c2ab3c4d5e6f7a8b9c0',
    authorUid: 'u1',
    username: 'Tester',
    caption: 'Round 14',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/a.jpg',
    createdAt: '2026-12-16T08:00:00.000Z',
  };

  it('accepts the api format with and without clientRequestId', () => {
    expect(PostSchema.safeParse(wire).success).toBe(true);
    expect(PostSchema.safeParse({ ...wire, clientRequestId: '5b0c6f8e-2a3d-4c1e-9f7a-1b2c3d4e5f60' }).success).toBe(true);
  });

  it('rejects malformed Pusher payloads (bad id, bad date, non-UUID request id)', () => {
    expect(PostSchema.safeParse({ ...wire, _id: '' }).success).toBe(false);
    expect(PostSchema.safeParse({ ...wire, createdAt: '16/12/2026' }).success).toBe(false);
    expect(PostSchema.safeParse({ ...wire, clientRequestId: 'abc' }).success).toBe(false);
  });
});

describe('SignResponseSchema', () => {
  it('accepts the signed Cloudinary fields returned by /media/sign', () => {
    const res = {
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      fields: {
        api_key: '123',
        timestamp: 1_765_000_000,
        folder: 'lab6/hw1/u1',
        public_id: '0b9e1f9c-7d1e-4d6a-9b8e-2a7c1d3e4f50',
        allowed_formats: 'jpg,png,webp',
        signature: 'a'.repeat(40),
      },
      expiresIn: 3600,
    };
    expect(SignResponseSchema.safeParse(res).success).toBe(true);
    expect(SignResponseSchema.safeParse({ ...res, fields: { ...res.fields, signature: undefined } }).success).toBe(false);
  });
});

describe('PostInputSchema (client-side upload gate)', () => {
  it('accepts a trimmed caption and a small JPEG', () => {
    const r = PostInputSchema.safeParse({ caption: '  Round 14  ', image: makeFile(1024, 'image/jpeg') });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.caption).toBe('Round 14');
  });

  it('accepts exactly 5MB and rejects one byte more', () => {
    expect(PostInputSchema.safeParse({ caption: 'x', image: makeFile(MAX_IMAGE_BYTES, 'image/png') }).success).toBe(true);
    expect(PostInputSchema.safeParse({ caption: 'x', image: makeFile(MAX_IMAGE_BYTES + 1, 'image/png') }).success).toBe(
      false,
    );
  });

  it('rejects GIF, empty file and blank caption', () => {
    expect(PostInputSchema.safeParse({ caption: 'x', image: makeFile(10, 'image/gif') }).success).toBe(false);
    expect(PostInputSchema.safeParse({ caption: 'x', image: makeFile(0, 'image/jpeg') }).success).toBe(false);
    expect(PostInputSchema.safeParse({ caption: '   ', image: makeFile(10, 'image/jpeg') }).success).toBe(false);
  });
});