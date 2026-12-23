import { readFileSync } from 'node:fs';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { Season } from '../src/models/Season';
import { SeasonSchema } from '../src/schemas/season';

// The Mongoose model is replaced so the real route runs without a database
vi.mock('../src/models/Season', () => ({ Season: { findOne: vi.fn() } }));

const app = createApp();
const seasonFile: unknown = JSON.parse(readFileSync('data/season-2026.json', 'utf8'));

function mockStored(doc: unknown) {
  vi.mocked(Season.findOne).mockReturnValue({ lean: vi.fn().mockResolvedValue(doc) } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('season data file', () => {
  it('the seed file passes the season contract', () => {
    expect(SeasonSchema.safeParse(seasonFile).success).toBe(true);
  });
});

describe('GET /api/v2/streak/seasons/:slug', () => {
  it('stored season → 200, same data, no-cache', async () => {
    mockStored({ payload: seasonFile });
    const res = await request(app).get('/api/v2/streak/seasons/s3t-league-2026');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body.focusTeamId).toBe('man-dan');
    expect(res.body.matches).toHaveLength(56);
    expect(Season.findOne).toHaveBeenCalledWith({ slug: 's3t-league-2026' });
  });

  it('unknown season → 404', async () => {
    mockStored(null);
    const res = await request(app).get('/api/v2/streak/seasons/no-such-season');
    expect(res.status).toBe(404);
  });

  it('bad slug → 400 before any database call', async () => {
    const res = await request(app).get('/api/v2/streak/seasons/Bad_Slug!');
    expect(res.status).toBe(400);
    expect(Season.findOne).not.toHaveBeenCalled();
  });

  it('a stored season that breaks the contract → 500, never served', async () => {
    mockStored({ payload: { league: 'broken' } });
    const res = await request(app).get('/api/v2/streak/seasons/s3t-league-2026');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Stored season is invalid' });
  });
});