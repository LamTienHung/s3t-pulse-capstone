import { DossierFieldsSchema, type Dossier, type DossierFields } from '../../schemas/dossier';

// Lab 4 "synchronized form state machine" for creating and editing a dossier.
//
//   editing ──submit (valid)──▶ saving ──saved──▶ editing (clean, new revision)
//      ▲  └─submit (invalid)─▶ editing + field errors
//      │                       saving ──failed──▶ editing + form error
//      │                       saving ──conflict (409)──▶ conflict ──reload──▶ editing (server copy)
//      └── remoteChanged: clean form → silently takes the newer server copy;
//                         dirty form → "stale" warning, the user decides (reload or keep editing)
//
// Every transition is a pure function, so each arrow is a unit test.

export type FormPhase = 'editing' | 'saving' | 'conflict';
export type FieldErrors = Partial<Record<keyof DossierFields, string>>;

export interface DossierFormState {
  phase: FormPhase;
  values: DossierFields;
  base: DossierFields; // what the server had when editing started (dirty = values differ from base)
  revision: number | null; // null while creating
  errors: FieldErrors;
  formError: string | null;
  stale: Dossier | null; // newer server copy that arrived while the user had unsaved edits
  savedAt: number | null;
}

export type DossierFormEvent =
  | { type: 'edit'; field: keyof DossierFields; value: DossierFields[keyof DossierFields] }
  | { type: 'submit' }
  | { type: 'saved'; dossier: Dossier; at: number }
  | { type: 'failed'; message: string }
  | { type: 'conflict'; latest: Dossier | null }
  | { type: 'remoteChanged'; dossier: Dossier }
  | { type: 'reload'; dossier: Dossier };

export const EMPTY_FIELDS: DossierFields = { title: '', summary: '', status: 'draft', evidencePostIds: [] };

export function fieldsOf(d: Dossier): DossierFields {
  return { title: d.title, summary: d.summary, status: d.status, evidencePostIds: [...d.evidencePostIds] };
}

export function initForm(dossier: Dossier | null): DossierFormState {
  const values = dossier ? fieldsOf(dossier) : EMPTY_FIELDS;
  return {
    phase: 'editing',
    values,
    base: values,
    revision: dossier?.revision ?? null,
    errors: {},
    formError: null,
    stale: null,
    savedAt: null,
  };
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

// Fields that differ from the server copy (what a PATCH should send)
export function changedFields(state: DossierFormState): Partial<DossierFields> {
  const { values, base } = state;
  const out: Partial<DossierFields> = {};
  if (values.title.trim() !== base.title) out.title = values.title.trim();
  if (values.summary.trim() !== base.summary) out.summary = values.summary.trim();
  if (values.status !== base.status) out.status = values.status;
  if (!sameIds(values.evidencePostIds, base.evidencePostIds)) out.evidencePostIds = values.evidencePostIds;
  return out;
}

export function isDirty(state: DossierFormState): boolean {
  return Object.keys(changedFields(state)).length > 0;
}

function validate(values: DossierFields): FieldErrors {
  const parsed = DossierFieldsSchema.safeParse(values);
  if (parsed.success) return {};
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof DossierFields | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export function dossierFormReducer(state: DossierFormState, event: DossierFormEvent): DossierFormState {
  switch (event.type) {
    case 'edit': {
      if (state.phase !== 'editing') return state; // inputs are read-only while saving / in conflict
      const values = { ...state.values, [event.field]: event.value };
      const errors = { ...state.errors };
      delete errors[event.field]; // the user is fixing it
      return { ...state, values, errors, formError: null, savedAt: null };
    }

    case 'submit': {
      if (state.phase !== 'editing') return state; // double-click guard: one save at a time
      const errors = validate(state.values);
      if (Object.keys(errors).length > 0) return { ...state, errors };
      if (state.revision !== null && !isDirty(state)) return { ...state, formError: 'Nothing to save yet.' };
      return { ...state, phase: 'saving', errors: {}, formError: null };
    }

    case 'saved': {
      const fresh = initForm(event.dossier);
      return { ...fresh, savedAt: event.at };
    }

    case 'failed':
      if (state.phase !== 'saving') return state;
      return { ...state, phase: 'editing', formError: event.message };

    case 'conflict':
      return { ...state, phase: 'conflict', stale: event.latest ?? state.stale };

    case 'remoteChanged': {
      if (state.revision === null || event.dossier.revision <= state.revision) return state; // old or own echo
      if (state.phase === 'saving') return state; // our own save will answer (saved or conflict)
      if (!isDirty(state) && state.phase === 'editing') return initForm(event.dossier); // nothing to lose
      return { ...state, stale: event.dossier };
    }

    case 'reload':
      return initForm(event.dossier);
  }
}