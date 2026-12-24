import { describe, expect, it } from 'vitest';
import {
  changedFields,
  dossierFormReducer,
  initForm,
  isDirty,
  type DossierFormEvent,
  type DossierFormState,
} from '../../src/features/dossier/dossierFormMachine';
import { canMoveStatus, nextStatuses, type Dossier } from '../../src/schemas/dossier';

const dossier = (overrides: Partial<Dossier> = {}): Dossier => ({
  _id: '6660bb00b3c4d5e6f7a8b9c2',
  ownerUid: 'u1',
  ownerName: 'Tester',
  title: 'Stadium gate 3 incident',
  summary: 'Handcam footage and witness posts from gate 3.',
  status: 'draft',
  evidencePostIds: ['665f1c2ab3c4d5e6f7a8b9c0'],
  revision: 3,
  createdAt: '2026-12-20T08:00:00.000Z',
  updatedAt: '2026-12-24T08:00:00.000Z',
  ...overrides,
});

const run = (state: DossierFormState, ...events: DossierFormEvent[]) => events.reduce(dossierFormReducer, state);

describe('status rule shared with the api', () => {
  it('one way only: draft → open → closed', () => {
    expect(nextStatuses('open')).toEqual(['open', 'closed']);
    expect(canMoveStatus('closed', 'open')).toBe(false);
  });
});

describe('dossierFormReducer', () => {
  it('create: invalid submit stays in editing with field errors; editing a field clears its error', () => {
    const bad = run(initForm(null), { type: 'edit', field: 'title', value: 'abc' }, { type: 'submit' });
    expect(bad.phase).toBe('editing');
    expect(bad.errors.title).toMatch(/at least 5/);
    expect(bad.errors.summary).toMatch(/at least 20/);
    const fixing = dossierFormReducer(bad, { type: 'edit', field: 'title', value: 'A proper title' });
    expect(fixing.errors.title).toBeUndefined();
    expect(fixing.errors.summary).toBeDefined();
  });

  it('valid submit → saving; a second submit while saving is ignored (no double save)', () => {
    const start = initForm(null);
    const saving = run(
      start,
      { type: 'edit', field: 'title', value: 'Stadium gate 3 incident' },
      { type: 'edit', field: 'summary', value: 'Handcam footage and witness posts from gate 3.' },
      { type: 'submit' },
    );
    expect(saving.phase).toBe('saving');
    expect(dossierFormReducer(saving, { type: 'submit' })).toBe(saving);
    expect(dossierFormReducer(saving, { type: 'edit', field: 'title', value: 'changed while saving' })).toBe(saving);
  });

  it('edit: only changed fields are sent; nothing changed → "Nothing to save yet."', () => {
    const edited = run(initForm(dossier()), { type: 'edit', field: 'status', value: 'open' });
    expect(changedFields(edited)).toEqual({ status: 'open' });
    const untouched = dossierFormReducer(initForm(dossier()), { type: 'submit' });
    expect(untouched.phase).toBe('editing');
    expect(untouched.formError).toBe('Nothing to save yet.');
  });

  it('saved → clean form on the new revision; failed → back to editing with the message', () => {
    const saving = run(initForm(dossier()), { type: 'edit', field: 'status', value: 'open' }, { type: 'submit' });
    const saved = dossierFormReducer(saving, { type: 'saved', dossier: dossier({ status: 'open', revision: 4 }), at: 1 });
    expect(saved).toMatchObject({ phase: 'editing', revision: 4, savedAt: 1 });
    expect(isDirty(saved)).toBe(false);

    const failed = dossierFormReducer(saving, { type: 'failed', message: 'Network error' });
    expect(failed).toMatchObject({ phase: 'editing', formError: 'Network error' });
    expect(failed.values.status).toBe('open'); // the user's edit is kept
  });

  it('409 → conflict, keeps the user values; reload → editing on the server copy', () => {
    const saving = run(initForm(dossier()), { type: 'edit', field: 'title', value: 'My newer title' }, { type: 'submit' });
    const latest = dossier({ title: 'Their newer title', revision: 4 });
    const conflict = dossierFormReducer(saving, { type: 'conflict', latest });
    expect(conflict.phase).toBe('conflict');
    expect(conflict.values.title).toBe('My newer title');
    const reloaded = dossierFormReducer(conflict, { type: 'reload', dossier: latest });
    expect(reloaded).toMatchObject({ phase: 'editing', revision: 4, stale: null });
    expect(reloaded.values.title).toBe('Their newer title');
  });

  it('live change, clean form: the newer server copy is taken silently', () => {
    const next = dossierFormReducer(initForm(dossier()), { type: 'remoteChanged', dossier: dossier({ title: 'Renamed elsewhere', revision: 4 }) });
    expect(next.values.title).toBe('Renamed elsewhere');
    expect(next.revision).toBe(4);
    expect(next.stale).toBeNull();
  });

  it('live change, dirty form: nothing is overwritten, a stale warning is raised', () => {
    const dirty = dossierFormReducer(initForm(dossier()), { type: 'edit', field: 'summary', value: 'My unsaved summary text here.' });
    const next = dossierFormReducer(dirty, { type: 'remoteChanged', dossier: dossier({ revision: 4 }) });
    expect(next.values.summary).toBe('My unsaved summary text here.');
    expect(next.stale?.revision).toBe(4);
  });

  it('live echo of an old or equal revision is ignored', () => {
    const start = initForm(dossier());
    expect(dossierFormReducer(start, { type: 'remoteChanged', dossier: dossier({ revision: 3 }) })).toBe(start);
  });
});