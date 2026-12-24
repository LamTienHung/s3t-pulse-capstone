import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { broadcast } from '../src/lib/realtime';
import { Dossier } from '../src/models/Dossier';
import { Petition } from '../src/models/Petition';
import { PetitionSignature } from '../src/models/PetitionSignature';
import { realtimePipes } from '../src/lib/realtimePipes';
import { VALID_TOKEN } from './setup';

vi.mock('../src/models/Dossier', () => ({ Dossier: { findById: vi.fn(), watch: vi.fn() } }));
vi.mock('../src/models/Petition', () => ({ Petition: { findOne: vi.fn(), findOneAndUpdate: vi.fn(), watch: vi.fn() } }));
vi.mock('../src/models/PetitionSignature', () => ({ PetitionSignature: { create: vi.fn(), exists: vi.fn() } }));

const app = createApp();
const auth = { Authorization: `Bearer ${VALID_TOKEN}` };
const ID = '6660bb00b3c4d5e6f7a8b9c2';
const SIGN = `/api/v2/petitions/${ID}/signatures`;

const lean = (value: unknown) => ({ lean: vi.fn().mockResolvedValue(value) }) as never;
const dossier = (status: string) => ({ _id: { toString: () => ID }, status });
const counter = (n: number) => ({ dossierId: { toString: () => ID }, signatureCount: n });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/v2/petitions/:dossierId', () => {
  it('returns the counter, 0 before the first signature; malformed id → 400', async () => {
    vi.mocked(Petition.findOne).mockReturnValueOnce(lean(counter(7))).mockReturnValueOnce(lean(null));
    expect((await request(app).get(`/api/v2/petitions/${ID}`)).body).toEqual({ dossierId: ID, signatureCount: 7 });
    expect((await request(app).get(`/api/v2/petitions/${ID}`)).body.signatureCount).toBe(0);
    expect((await request(app).get('/api/v2/petitions/nope')).status).toBe(400);
  });

  it('/me needs a token and tells whether this user signed', async () => {
    expect((await request(app).get(`/api/v2/petitions/${ID}/me`)).status).toBe(401);
    vi.mocked(PetitionSignature.exists).mockResolvedValue({ _id: 'x' } as never);
    const res = await request(app).get(`/api/v2/petitions/${ID}/me`).set(auth);
    expect(res.body).toEqual({ dossierId: ID, signed: true });
    expect(PetitionSignature.exists).toHaveBeenCalledWith({ dossierId: ID, uid: 'test-uid' });
  });
});

describe('POST /api/v2/petitions/:dossierId/signatures', () => {
  it('no token → 401, nothing written', async () => {
    const res = await request(app).post(SIGN);
    expect(res.status).toBe(401);
    expect(PetitionSignature.create).not.toHaveBeenCalled();
  });

  it('unknown dossier → 404; draft or closed dossier → 400; nothing counted', async () => {
    vi.mocked(Dossier.findById).mockReturnValueOnce(lean(null));
    expect((await request(app).post(SIGN).set(auth)).status).toBe(404);
    for (const status of ['draft', 'closed']) {
      vi.mocked(Dossier.findById).mockReturnValueOnce(lean(dossier(status)));
      expect((await request(app).post(SIGN).set(auth)).status).toBe(400);
    }
    expect(Petition.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('first signature → 201: signer from the token, atomic $inc with upsert, no broadcast from the route', async () => {
    vi.mocked(Dossier.findById).mockReturnValue(lean(dossier('open')));
    vi.mocked(PetitionSignature.create).mockResolvedValue({} as never);
    vi.mocked(Petition.findOneAndUpdate).mockReturnValue(lean(counter(1)));

    const res = await request(app).post(SIGN).set(auth).send({ uid: 'someone-else' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ dossierId: ID, signatureCount: 1, signed: true });
    expect(PetitionSignature.create).toHaveBeenCalledWith({ dossierId: ID, uid: 'test-uid', name: 'Tester' });
    expect(Petition.findOneAndUpdate).toHaveBeenCalledWith(
      { dossierId: ID },
      { $inc: { signatureCount: 1 } },
      expect.objectContaining({ new: true, upsert: true }),
    );
    expect(broadcast).not.toHaveBeenCalled(); // the petitions change stream publishes the new total
  });

  it('signing twice (E11000) → 200 with the current total, the counter is NOT incremented', async () => {
    vi.mocked(Dossier.findById).mockReturnValue(lean(dossier('open')));
    vi.mocked(PetitionSignature.create).mockRejectedValue(Object.assign(new Error('E11000 duplicate key'), { code: 11000 }));
    vi.mocked(Petition.findOne).mockReturnValue(lean(counter(5)));

    const res = await request(app).post(SIGN).set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ dossierId: ID, signatureCount: 5, signed: true });
    expect(Petition.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('any other database error → 500, the counter is NOT incremented', async () => {
    vi.mocked(Dossier.findById).mockReturnValue(lean(dossier('open')));
    vi.mocked(PetitionSignature.create).mockRejectedValue(new Error('connection reset'));
    const res = await request(app).post(SIGN).set(auth);
    expect(res.status).toBe(500);
    expect(Petition.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('petitions change stream pipe', () => {
  it('publishes the new total on petitions/counted for inserts and $inc updates', () => {
    const pipe = realtimePipes.find((p) => p.name === 'petitions');
    expect(pipe).toMatchObject({ channel: 'petitions', event: 'counted', operations: ['insert', 'update', 'replace'] });
    expect(pipe?.toPayload(counter(12))).toEqual({ dossierId: ID, signatureCount: 12 });
  });
});