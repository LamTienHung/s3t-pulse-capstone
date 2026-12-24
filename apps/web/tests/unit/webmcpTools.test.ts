import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from 'firebase/auth';
import { createConsentGate } from '../../src/agent/consent';
import type { ModelContextTool } from '../../src/agent/modelContext';
import { createTools, type ToolDeps } from '../../src/agent/tools';

// The api client modules are mocked: these tests run the real tool code (validation, consent, flow)
vi.mock('../../src/features/dossier/dossierApi', () => ({ listDossiers: vi.fn(), getDossier: vi.fn() }));
vi.mock('../../src/features/dossier/petitionApi', () => ({ getPetitionCount: vi.fn(), signPetition: vi.fn() }));
vi.mock('../../src/features/streak/loadSeason', () => ({ loadSeason: vi.fn() }));

const { getDossier } = await import('../../src/features/dossier/dossierApi');
const { getPetitionCount, signPetition } = await import('../../src/features/dossier/petitionApi');

const ID = '6660bb00b3c4d5e6f7a8b9c1';
const dossier = (status: 'draft' | 'open' | 'closed') => ({
  _id: ID,
  ownerUid: 'owner',
  ownerName: 'Mai',
  title: 'Gate 3 crowd crush',
  summary: 'Evidence collected at gate 3.',
  status,
  evidencePostIds: [],
  revision: 1,
  createdAt: '2026-12-20T08:00:00.000Z',
  updatedAt: '2026-12-24T08:00:00.000Z',
});
const fakeUser = { displayName: 'Hưng', email: 'h@example.test', getIdToken: vi.fn(async () => 'id-token') } as unknown as User;

let deps: ToolDeps;
let tools: Map<string, ModelContextTool>;
const tool = (name: string) => {
  const t = tools.get(name);
  if (!t) throw new Error(`missing tool ${name}`);
  return t;
};

beforeEach(() => {
  vi.clearAllMocks();
  deps = { navigate: vi.fn(), getUser: () => fakeUser, requestUserInteraction: vi.fn(async () => true) };
  tools = new Map(createTools(deps).map((t) => [t.name, t]));
});
afterEach(() => vi.restoreAllMocks());

describe('tool contract', () => {
  it('exposes 5 tools; only sign_petition is consequential; every input schema is a JSON Schema object', () => {
    expect([...tools.keys()]).toEqual(['list_dossiers', 'get_dossier', 'get_streak_summary', 'open_page', 'sign_petition']);
    expect(tool('sign_petition').annotations).toMatchObject({ readOnlyHint: false, consequentialHint: true });
    expect(tool('get_dossier').annotations).toMatchObject({ readOnlyHint: true, untrustedContentHint: true });
    for (const t of tools.values()) expect(t.inputSchema).toMatchObject({ type: 'object' });
  });
});

describe('input validation (the browser does not validate inputSchema)', () => {
  it('rejects malformed or extra arguments before any api call', async () => {
    await expect(tool('sign_petition').execute({ dossierId: '../../admin' })).rejects.toThrow(/Invalid input for sign_petition: dossierId/);
    await expect(tool('sign_petition').execute({ dossierId: ID, uid: 'someone-else' })).rejects.toThrow(/Invalid input/);
    await expect(tool('open_page').execute({ page: 'dossier' })).rejects.toThrow(/dossierId is required/);
    expect(getDossier).not.toHaveBeenCalled();
    expect(deps.navigate).not.toHaveBeenCalled();
  });

  it('open_page navigates only to known in-app paths', async () => {
    await expect(tool('open_page').execute({ page: 'streak' })).resolves.toEqual({ opened: '/streak' });
    await expect(tool('open_page').execute({ page: 'dossier', dossierId: ID })).resolves.toEqual({ opened: `/dossier/${ID}` });
    await expect(tool('open_page').execute({ page: 'https://evil.example' })).rejects.toThrow(/Invalid input/);
  });
});

describe('sign_petition consent gate', () => {
  it('signed out → refused before asking anything', async () => {
    deps.getUser = () => null;
    await expect(tool('sign_petition').execute({ dossierId: ID })).rejects.toThrow(/not signed in/);
    expect(deps.requestUserInteraction).not.toHaveBeenCalled();
  });

  it('closed dossier → refused without asking', async () => {
    vi.mocked(getDossier).mockResolvedValue(dossier('closed'));
    await expect(tool('sign_petition').execute({ dossierId: ID })).rejects.toThrow(/only open dossiers/);
    expect(deps.requestUserInteraction).not.toHaveBeenCalled();
  });

  it('user denies → nothing is written', async () => {
    vi.mocked(getDossier).mockResolvedValue(dossier('open'));
    deps.requestUserInteraction = vi.fn(async () => false);
    await expect(tool('sign_petition').execute({ dossierId: ID })).resolves.toEqual({ signed: false, reason: 'The user denied this request.' });
    expect(signPetition).not.toHaveBeenCalled();
  });

  it('user allows → signs with the user own token, names the dossier in the question', async () => {
    vi.mocked(getDossier).mockResolvedValue(dossier('open'));
    vi.mocked(signPetition).mockResolvedValue({ dossierId: ID, signatureCount: 42, signed: true });
    await expect(tool('sign_petition').execute({ dossierId: ID })).resolves.toEqual({ signed: true, signatureCount: 42 });
    expect(deps.requestUserInteraction).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('Gate 3 crowd crush') }), undefined);
    expect(signPetition).toHaveBeenCalledWith('id-token', ID);
  });

  it('get_dossier adds the live signature count', async () => {
    vi.mocked(getDossier).mockResolvedValue(dossier('open'));
    vi.mocked(getPetitionCount).mockResolvedValue({ dossierId: ID, signatureCount: 7 });
    await expect(tool('get_dossier').execute({ dossierId: ID })).resolves.toMatchObject({ signatureCount: 7, canBeSigned: true });
  });
});

describe('createConsentGate (requestUserInteraction)', () => {
  it('asks one question at a time, in order', async () => {
    const gate = createConsentGate();
    const first = gate.request({ title: 'A', message: 'a', confirmLabel: 'Allow' });
    const second = gate.request({ title: 'B', message: 'b', confirmLabel: 'Allow' });
    expect(gate.current()?.title).toBe('A');
    gate.answer(gate.current()?.id ?? 0, true);
    expect(gate.current()?.title).toBe('B');
    gate.answer(gate.current()?.id ?? 0, false);
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(false);
    expect(gate.current()).toBeNull();
  });

  it('an aborted agent call closes its question as "not allowed"', async () => {
    const gate = createConsentGate();
    const controller = new AbortController();
    const pending = gate.request({ title: 'A', message: 'a', confirmLabel: 'Allow' }, controller.signal);
    controller.abort();
    await expect(pending).resolves.toBe(false);
    expect(gate.current()).toBeNull();
  });
});