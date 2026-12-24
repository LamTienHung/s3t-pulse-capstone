import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { broadcast } from '../src/lib/realtime';
import { Dossier } from '../src/models/Dossier';
import { Post } from '../src/models/Post';
import { canMoveStatus } from '../src/schemas/dossier';
import { VALID_TOKEN } from './setup';

vi.mock('../src/models/Dossier', () => ({
  Dossier: { find: vi.fn(), findById: vi.fn(), create: vi.fn(), findOneAndUpdate: vi.fn(), deleteOne: vi.fn() },
}));
vi.mock('../src/models/Post', () => ({ Post: { countDocuments: vi.fn() } }));

const app = createApp();
const auth = { Authorization: `Bearer ${VALID_TOKEN}` };
const ID = '6660bb00b3c4d5e6f7a8b9c2';
const POST_ID = '665f1c2ab3c4d5e6f7a8b9c0';
const TITLE = 'Stadium gate 3 incident';
const SUMMARY = 'Handcam footage and witness posts from the 14 December match at gate 3.';

function stored(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => ID },
    ownerUid: 'test-uid',
    ownerName: 'Tester',
    title: TITLE,
    summary: SUMMARY,
    status: 'draft',
    evidencePostIds: [{ toString: () => POST_ID }],
    revision: 3,
    createdAt: new Date('2026-12-20T08:00:00.000Z'),
    updatedAt: new Date('2026-12-24T08:00:00.000Z'),
    ...overrides,
  };
}

const lean = (value: unknown) => ({ lean: vi.fn().mockResolvedValue(value) }) as never;
const mockFindById = (doc: unknown) => vi.mocked(Dossier.findById).mockReturnValue(lean(doc));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(Post.countDocuments).mockResolvedValue(1 as never);
});

describe('canMoveStatus (draft → open → closed, one way)', () => {
  it('allows forward moves and staying put, never going back', () => {
    expect(canMoveStatus('draft', 'open')).toBe(true);
    expect(canMoveStatus('draft', 'closed')).toBe(true);
    expect(canMoveStatus('open', 'closed')).toBe(true);
    expect(canMoveStatus('open', 'open')).toBe(true);
    expect(canMoveStatus('open', 'draft')).toBe(false);
    expect(canMoveStatus('closed', 'open')).toBe(false);
    expect(canMoveStatus('closed', 'draft')).toBe(false);
  });
});

describe('GET /api/v2/dossiers', () => {
  it('lists by status, most recently changed first, in the wire format', async () => {
    const limit = vi.fn(() => lean([stored({ status: 'open' })]));
    const sort = vi.fn(() => ({ limit }));
    vi.mocked(Dossier.find).mockReturnValue({ sort } as never);

    const res = await request(app).get('/api/v2/dossiers?status=open');
    expect(res.status).toBe(200);
    expect(Dossier.find).toHaveBeenCalledWith({ status: 'open' });
    expect(sort).toHaveBeenCalledWith({ updatedAt: -1 });
    expect(res.body[0]).toMatchObject({ _id: ID, status: 'open', evidencePostIds: [POST_ID], revision: 3 });
  });

  it('unknown status filter → 400', async () => {
    const res = await request(app).get('/api/v2/dossiers?status=deleted');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v2/dossiers/:id', () => {
  it('found → 200; missing → 404; malformed id → 400 without a database call', async () => {
    mockFindById(stored());
    expect((await request(app).get(`/api/v2/dossiers/${ID}`)).status).toBe(200);

    mockFindById(null);
    expect((await request(app).get(`/api/v2/dossiers/${ID}`)).status).toBe(404);

    vi.mocked(Dossier.findById).mockClear();
    expect((await request(app).get('/api/v2/dossiers/not-an-id')).status).toBe(400);
    expect(Dossier.findById).not.toHaveBeenCalled();
  });
});

describe('POST /api/v2/dossiers', () => {
  it('missing token → 401', async () => {
    const res = await request(app).post('/api/v2/dossiers').send({ title: TITLE, summary: SUMMARY });
    expect(res.status).toBe(401);
  });

  it('valid draft → 201, owner from the token, never broadcast by the route', async () => {
    vi.mocked(Dossier.create).mockResolvedValue(stored({ revision: 0 }) as never);
    const res = await request(app)
      .post('/api/v2/dossiers')
      .set(auth)
      .send({ title: TITLE, summary: SUMMARY, evidencePostIds: [POST_ID] });
    expect(res.status).toBe(201);
    expect(Dossier.create).toHaveBeenCalledWith(
      expect.objectContaining({ ownerUid: 'test-uid', ownerName: 'Tester', status: 'draft', evidencePostIds: [POST_ID] }),
    );
    expect(broadcast).not.toHaveBeenCalled();
  });

  it('spoofed owner, closed status, short title or duplicate evidence → 400', async () => {
    const bodies = [
      { title: TITLE, summary: SUMMARY, ownerUid: 'someone-else' },
      { title: TITLE, summary: SUMMARY, status: 'closed' },
      { title: 'x', summary: SUMMARY },
      { title: TITLE, summary: SUMMARY, evidencePostIds: [POST_ID, POST_ID] },
    ];
    for (const body of bodies) {
      const res = await request(app).post('/api/v2/dossiers').set(auth).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(Dossier.create).not.toHaveBeenCalled();
  });

  it('evidence post that does not exist → 400', async () => {
    vi.mocked(Post.countDocuments).mockResolvedValue(0 as never);
    const res = await request(app)
      .post('/api/v2/dossiers')
      .set(auth)
      .send({ title: TITLE, summary: SUMMARY, evidencePostIds: [POST_ID] });
    expect(res.status).toBe(400);
    expect(Dossier.create).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/v2/dossiers/:id', () => {
  const patch = (body: Record<string, unknown>) => request(app).patch(`/api/v2/dossiers/${ID}`).set(auth).send(body);

  it('owner with the current revision → 200, revision checked and bumped atomically', async () => {
    mockFindById(stored());
    vi.mocked(Dossier.findOneAndUpdate).mockReturnValue(lean(stored({ status: 'open', revision: 4 })));

    const res = await patch({ revision: 3, status: 'open' });
    expect(res.status).toBe(200);
    expect(Dossier.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: ID, ownerUid: 'test-uid', revision: 3 },
      { $set: { status: 'open' }, $inc: { revision: 1 } },
      expect.objectContaining({ new: true }),
    );
    expect(res.body).toMatchObject({ status: 'open', revision: 4 });
  });

  it('stale revision (someone saved first) → 409, nothing overwritten', async () => {
    mockFindById(stored({ revision: 4 }));
    vi.mocked(Dossier.findOneAndUpdate).mockReturnValue(lean(null));
    const res = await patch({ revision: 3, title: 'Stadium gate 3 incident (updated)' });
    expect(res.status).toBe(409);
  });

  it('not the owner → 403; missing → 404', async () => {
    mockFindById(stored({ ownerUid: 'someone-else' }));
    expect((await patch({ revision: 3, title: 'A new valid title' })).status).toBe(403);
    mockFindById(null);
    expect((await patch({ revision: 3, title: 'A new valid title' })).status).toBe(404);
    expect(Dossier.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('illegal status move (closed → open) → 400', async () => {
    mockFindById(stored({ status: 'closed' }));
    const res = await patch({ revision: 3, status: 'open' });
    expect(res.status).toBe(400);
    expect(Dossier.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('only a revision, nothing to change → 400', async () => {
    const res = await patch({ revision: 3 });
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/v2/dossiers/:id', () => {
  const del = () => request(app).delete(`/api/v2/dossiers/${ID}`).set(auth);

  it('owner deletes a draft → 204', async () => {
    mockFindById(stored());
    vi.mocked(Dossier.deleteOne).mockResolvedValue({ deletedCount: 1 } as never);
    const res = await del();
    expect(res.status).toBe(204);
    expect(Dossier.deleteOne).toHaveBeenCalledWith({ _id: ID, ownerUid: 'test-uid' });
  });

  it('open dossier → 400; not the owner → 403', async () => {
    mockFindById(stored({ status: 'open' }));
    expect((await del()).status).toBe(400);
    mockFindById(stored({ ownerUid: 'someone-else' }));
    expect((await del()).status).toBe(403);
    expect(Dossier.deleteOne).not.toHaveBeenCalled();
  });
});