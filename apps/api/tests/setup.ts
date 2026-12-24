import { vi } from 'vitest';

// Test doubles: no network, no real service account, no real Pusher app.
// "valid-test-token" behaves like a verified ID token; anything else is rejected (→ 401).
export const VALID_TOKEN = 'valid-test-token';

vi.mock('../src/lib/firebaseAdmin', () => ({
  adminAuth: {
    verifyIdToken: vi.fn(async (token: string) => {
      if (token === VALID_TOKEN) {
        return { uid: 'test-uid', email: 'tester@lab6.test', name: 'Tester' };
      }
      throw new Error('Firebase ID token has invalid signature');
    }),
  },
}));

// Pusher is replaced by a spy: routes must never broadcast themselves (the change stream does)
vi.mock('../src/lib/realtime', () => ({
  POSTS_CHANNEL: 'posts',
  POST_INSERTED_EVENT: 'inserted',
  REELS_CHANNEL: 'reels',
  REEL_INSERTED_EVENT: 'inserted',
  DOSSIERS_CHANNEL: 'dossiers',
  DOSSIER_CHANGED_EVENT: 'changed',
  PETITIONS_CHANNEL: 'petitions',
  PETITION_COUNTED_EVENT: 'counted',
  broadcast: vi.fn(async () => true),
}));