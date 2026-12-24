import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { broadcast } from '../src/lib/realtime';
import { getUploadedVideo } from '../src/lib/storage';
import { Reel } from '../src/models/Reel';
import { VALID_TOKEN } from './setup';

// Real signing code, fake Cloudinary Admin API lookup
vi.mock('../src/lib/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/storage')>();
  return { ...actual, getUploadedVideo: vi.fn() };
});
vi.mock('../src/models/Reel', () => ({
  Reel: { find: vi.fn(), findOne: vi.fn(), create: vi.fn() },
}));

const app = createApp();
const auth = { Authorization: `Bearer ${VALID_TOKEN}` };
const PUBLIC_ID = 's3t-pulse/reels/test-uid/0f8b6c1e-2a3d-4c1e-9f7a-1b2c3d4e5f60';
const REQUEST_ID = '5b0c6f8e-2a3d-4c1e-9f7a-1b2c3d4e5f60';
const VIDEO_URL = `https://res.cloudinary.com/lab6-test-cloud/video/upload/v1/${PUBLIC_ID}.mp4`;

function cloudVideo(overrides: Record<string, unknown> = {}) {
  return {
    public_id: PUBLIC_ID,
    resource_type: 'video' as const,
    secure_url: VIDEO_URL,
    duration: 14.27,
    width: 720,
    height: 1280,
    bytes: 4_200_000,
    poster_url: 'https://res.cloudinary.com/lab6-test-cloud/video/upload/so_0/poster.jpg',
    ...overrides,
  };
}

function storedReel(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => '6660aa00b3c4d5e6f7a8b9c1' },
    authorUid: 'test-uid',
    username: 'Tester',
    caption: 'Handcam POV, round 14',
    videoUrl: VIDEO_URL,
    posterUrl: 'https://res.cloudinary.com/lab6-test-cloud/video/upload/so_0/poster.jpg',
    durationSec: 14.3,
    width: 720,
    height: 1280,
    createdAt: new Date('2026-12-24T03:00:00.000Z'),
    ...overrides,
  };
}

function mockFindOne(doc: unknown) {
  vi.mocked(Reel.findOne).mockReturnValue({ lean: vi.fn().mockResolvedValue(doc) } as never);
}

const send = (body: Record<string, unknown>) => request(app).post('/api/v2/reels').set(auth).send(body);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/v2/media/sign-video', () => {
  it('missing token → 401', async () => {
    const res = await request(app).post('/api/v2/media/sign-video').send({ mimeType: 'video/mp4', size: 10 });
    expect(res.status).toBe(401);
  });

  it('image type or > 50 MB → 400', async () => {
    const image = await request(app).post('/api/v2/media/sign-video').set(auth).send({ mimeType: 'image/png', size: 10 });
    const big = await request(app)
      .post('/api/v2/media/sign-video')
      .set(auth)
      .send({ mimeType: 'video/mp4', size: 51 * 1024 * 1024 });
    expect(image.status).toBe(400);
    expect(big.status).toBe(400);
  });

  it('valid request → signed video upload into the user reel folder', async () => {
    const res = await request(app).post('/api/v2/media/sign-video').set(auth).send({ mimeType: 'video/mp4', size: 4_000_000 });
    expect(res.status).toBe(200);
    expect(res.body.uploadUrl).toBe('https://api.cloudinary.com/v1_1/lab6-test-cloud/video/upload');
    expect(res.body.fields.folder).toBe('s3t-pulse/reels/test-uid');
    expect(res.body.fields.allowed_formats).toBe('mp4,webm,mov');
    expect(res.body.fields.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(JSON.stringify(res.body)).not.toContain('fake-secret-for-tests');
  });
});

describe('POST /api/v2/reels', () => {
  it('missing token → 401', async () => {
    const res = await request(app).post('/api/v2/reels').send({ publicId: PUBLIC_ID, caption: 'x' });
    expect(res.status).toBe(401);
  });

  it('video from another user folder → 400, Cloudinary never asked', async () => {
    const res = await send({ publicId: 's3t-pulse/reels/someone-else/0f8b6c1e-2a3d-4c1e-9f7a-1b2c3d4e5f60', caption: 'x' });
    expect(res.status).toBe(400);
    expect(getUploadedVideo).not.toHaveBeenCalled();
  });

  it('client-supplied url / duration are rejected (strict body)', async () => {
    const res = await send({ publicId: PUBLIC_ID, caption: 'x', videoUrl: 'https://evil.example/a.mp4', durationSec: 5 });
    expect(res.status).toBe(400);
  });

  it('upload not found on Cloudinary → 400', async () => {
    mockFindOne(null);
    vi.mocked(getUploadedVideo).mockResolvedValue(null);
    const res = await send({ publicId: PUBLIC_ID, caption: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not found/i);
  });

  it('clip longer than 60 s (as measured by Cloudinary) → 400, nothing stored', async () => {
    mockFindOne(null);
    vi.mocked(getUploadedVideo).mockResolvedValue(cloudVideo({ duration: 61.2 }));
    const res = await send({ publicId: PUBLIC_ID, caption: 'x' });
    expect(res.status).toBe(400);
    expect(Reel.create).not.toHaveBeenCalled();
  });

  it('valid reel → 201 with Cloudinary facts; the route itself never broadcasts', async () => {
    mockFindOne(null);
    vi.mocked(getUploadedVideo).mockResolvedValue(cloudVideo());
    vi.mocked(Reel.create).mockResolvedValue(storedReel({ clientRequestId: REQUEST_ID }) as never);

    const res = await send({ publicId: PUBLIC_ID, caption: 'Handcam POV, round 14', clientRequestId: REQUEST_ID });

    expect(res.status).toBe(201);
    expect(Reel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        authorUid: 'test-uid',
        publicId: PUBLIC_ID,
        videoUrl: VIDEO_URL,
        durationSec: 14.3,
        width: 720,
        height: 1280,
      }),
    );
    expect(res.body).toMatchObject({ _id: '6660aa00b3c4d5e6f7a8b9c1', durationSec: 14.3, createdAt: '2026-12-24T03:00:00.000Z' });
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('retry with the same clientRequestId → 200 existing reel, Cloudinary not asked again', async () => {
    mockFindOne(storedReel({ clientRequestId: REQUEST_ID }));
    const res = await send({ publicId: PUBLIC_ID, caption: 'x', clientRequestId: REQUEST_ID });
    expect(res.status).toBe(200);
    expect(getUploadedVideo).not.toHaveBeenCalled();
    expect(Reel.create).not.toHaveBeenCalled();
  });
});

describe('GET /api/v2/reels', () => {
  it('newest first, wire format, limit above 30 → 400', async () => {
    const lean = vi.fn().mockResolvedValue([storedReel()]);
    const limit = vi.fn(() => ({ lean }));
    const sort = vi.fn(() => ({ limit }));
    vi.mocked(Reel.find).mockReturnValue({ sort } as never);

    const res = await request(app).get('/api/v2/reels');
    expect(res.status).toBe(200);
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(limit).toHaveBeenCalledWith(12);
    expect(res.body[0]._id).toBe('6660aa00b3c4d5e6f7a8b9c1');

    const tooMany = await request(app).get('/api/v2/reels?limit=100');
    expect(tooMany.status).toBe(400);
  });
});