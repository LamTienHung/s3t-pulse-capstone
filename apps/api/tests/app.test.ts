import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { Post } from '../src/models/Post';
import { broadcast } from '../src/lib/realtime';
import { VALID_TOKEN } from './setup';

// The Mongoose model is replaced so the real routes run without a database
vi.mock('../src/models/Post', () => ({
  Post: { find: vi.fn(), findOne: vi.fn(), create: vi.fn() },
}));

const app = createApp();
const auth = { Authorization: `Bearer ${VALID_TOKEN}` };
const CDN = 'https://res.cloudinary.com/lab6-test-cloud/image/upload/v1/s3t-pulse/posts/test-uid/a.jpg';
const REQUEST_ID = '5b0c6f8e-2a3d-4c1e-9f7a-1b2c3d4e5f60';

// A stored document as Mongo would return it
function storedPost(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => '665f1c2ab3c4d5e6f7a8b9c0' },
    authorUid: 'test-uid',
    username: 'Tester',
    caption: 'Round 14 handcam',
    mediaUrl: CDN,
    createdAt: new Date('2026-12-16T08:00:00.000Z'),
    ...overrides,
  };
}

// Mongoose query chains: find().sort().limit().lean() and findOne().lean()
function mockFind(docs: unknown[]) {
  const lean = vi.fn().mockResolvedValue(docs);
  const limit = vi.fn(() => ({ lean }));
  const sort = vi.fn(() => ({ limit }));
  vi.mocked(Post.find).mockReturnValue({ sort } as never);
  return { sort, limit };
}
function mockFindOne(doc: unknown) {
  vi.mocked(Post.findOne).mockReturnValue({ lean: vi.fn().mockResolvedValue(doc) } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('health & hardening', () => {
  it('GET /api/v2/health → 200, framework header hidden', async () => {
    const res = await request(app).get('/api/v2/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('unknown route → 404 JSON', async () => {
    const res = await request(app).get('/api/v2/nope');
    expect(res.status).toBe(404);
  });
});

describe('POST /api/v2/media/sign', () => {
  it('missing Bearer token → 401', async () => {
    const res = await request(app).post('/api/v2/media/sign').send({ mimeType: 'image/png', size: 10 });
    expect(res.status).toBe(401);
  });

  it('invalid token → 401', async () => {
    const res = await request(app)
      .post('/api/v2/media/sign')
      .set({ Authorization: 'Bearer forged' })
      .send({ mimeType: 'image/png', size: 10 });
    expect(res.status).toBe(401);
  });

  it('gif or > 5MB → 400', async () => {
    const gif = await request(app).post('/api/v2/media/sign').set(auth).send({ mimeType: 'image/gif', size: 10 });
    const big = await request(app)
      .post('/api/v2/media/sign')
      .set(auth)
      .send({ mimeType: 'image/jpeg', size: 6 * 1024 * 1024 });
    expect(gif.status).toBe(400);
    expect(big.status).toBe(400);
  });

  it('valid request → signed fields scoped to the user folder, no secret leaked', async () => {
    const res = await request(app).post('/api/v2/media/sign').set(auth).send({ mimeType: 'image/webp', size: 2048 });
    expect(res.status).toBe(200);
    expect(res.body.uploadUrl).toBe('https://api.cloudinary.com/v1_1/lab6-test-cloud/image/upload');
    expect(res.body.fields.folder).toBe('s3t-pulse/posts/test-uid');
    expect(res.body.fields.signature).toMatch(/^[a-f0-9]{40}$/);
    expect(JSON.stringify(res.body)).not.toContain('fake-secret-for-tests');
  });
});

describe('GET /api/v2/posts', () => {
  it('returns the wire format (string _id, ISO date), newest first', async () => {
    const { sort, limit } = mockFind([storedPost()]);
    const res = await request(app).get('/api/v2/posts');
    expect(res.status).toBe(200);
    expect(Post.find).toHaveBeenCalledWith({});
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(limit).toHaveBeenCalledWith(20);
    expect(res.body[0]).toEqual({
      _id: '665f1c2ab3c4d5e6f7a8b9c0',
      authorUid: 'test-uid',
      username: 'Tester',
      caption: 'Round 14 handcam',
      mediaUrl: CDN,
      createdAt: '2026-12-16T08:00:00.000Z',
    });
  });

  it('?ids= returns only those posts; malformed ids → 400', async () => {
    mockFind([storedPost()]);
    const res = await request(app).get('/api/v2/posts?ids=665f1c2ab3c4d5e6f7a8b9c0,665f1c2ab3c4d5e6f7a8b9c1');
    expect(res.status).toBe(200);
    expect(Post.find).toHaveBeenCalledWith({ _id: { $in: ['665f1c2ab3c4d5e6f7a8b9c0', '665f1c2ab3c4d5e6f7a8b9c1'] } });

    const bad = await request(app).get('/api/v2/posts?ids=not-an-id');
    expect(bad.status).toBe(400);
  });

  it('limit above 50 → 400', async () => {
    const res = await request(app).get('/api/v2/posts?limit=500');
    expect(res.status).toBe(400);
  });
});

describe('POST /api/v2/posts', () => {
  it('missing token → 401, nothing written', async () => {
    const res = await request(app).post('/api/v2/posts').send({ caption: 'x', mediaUrl: CDN });
    expect(res.status).toBe(401);
    expect(Post.create).not.toHaveBeenCalled();
  });

  it('foreign media URL or spoofed authorUid → 400', async () => {
    const foreign = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: 'x', mediaUrl: 'https://evil.example/a.jpg' });
    const spoofed = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: 'x', mediaUrl: CDN, authorUid: 'someone-else' });
    expect(foreign.status).toBe(400);
    expect(spoofed.status).toBe(400);
  });

  it('new post → 201, identity from token; the route itself never broadcasts', async () => {
    mockFindOne(null);
    vi.mocked(Post.create).mockResolvedValue(storedPost({ clientRequestId: REQUEST_ID }) as never);

    const res = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: 'Round 14 handcam', mediaUrl: CDN, clientRequestId: REQUEST_ID });

    expect(res.status).toBe(201);
    expect(res.body.clientRequestId).toBe(REQUEST_ID);
    expect(Post.create).toHaveBeenCalledWith(
      expect.objectContaining({ authorUid: 'test-uid', username: 'Tester', clientRequestId: REQUEST_ID }),
    );
    expect(broadcast).not.toHaveBeenCalled(); // the change stream publishes the insert
  });

  it('retry with the same clientRequestId → 200 existing post, no insert, no second event', async () => {
    mockFindOne(storedPost({ clientRequestId: REQUEST_ID }));

    const res = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: 'Round 14 handcam', mediaUrl: CDN, clientRequestId: REQUEST_ID });

    expect(res.status).toBe(200);
    expect(res.body._id).toBe('665f1c2ab3c4d5e6f7a8b9c0');
    expect(Post.create).not.toHaveBeenCalled();
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('concurrent duplicate (E11000) → 200 with the winning post', async () => {
    const winner = storedPost({ clientRequestId: REQUEST_ID });
    vi.mocked(Post.findOne)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as never)
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(winner) } as never);
    vi.mocked(Post.create).mockRejectedValue(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));

    const res = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: 'Round 14 handcam', mediaUrl: CDN, clientRequestId: REQUEST_ID });

    expect(res.status).toBe(200);
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('non-UUID clientRequestId → 400', async () => {
    const res = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: 'x', mediaUrl: CDN, clientRequestId: 'abc' });
    expect(res.status).toBe(400);
  });
});