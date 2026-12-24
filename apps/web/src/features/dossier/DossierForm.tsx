import { useEffect, useId, useReducer, useState } from 'react';
import type { User } from 'firebase/auth';
import { HttpError } from '../../lib/http';
import type { Post } from '../../schemas/post';
import { nextStatuses, STATUS_LABELS, type Dossier, type DossierFields } from '../../schemas/dossier';
import { createDossier, getDossier, recentPosts, updateDossier } from './dossierApi';
import { changedFields, dossierFormReducer, initForm, type DossierFormState } from './dossierFormMachine';

interface DossierFormProps {
  user: User;
  dossier: Dossier | null; // null = create a new dossier
  remote: Dossier | null; // latest copy pushed live by the server (edit mode)
  onSaved: (dossier: Dossier) => void;
}

// Create / edit form driven by dossierFormReducer (Lab 4 state machine). Inputs are controlled so the
// machine always knows what is dirty; the network call runs from the submit handler, never from an
// effect (StrictMode runs effects twice in dev, which would save twice).
export function DossierForm({ user, dossier, remote, onSaved }: DossierFormProps) {
  const [state, dispatch] = useReducer(dossierFormReducer, dossier, initForm);
  const [posts, setPosts] = useState<Post[]>([]);
  const ids = { title: useId(), summary: useId(), status: useId(), heading: useId() };
  const creating = state.revision === null;
  const locked = state.phase !== 'editing';

  // Evidence to choose from: the 20 most recent posts
  useEffect(() => {
    const controller = new AbortController();
    recentPosts(controller.signal).then(setPosts, () => undefined); // optional list: the form still works without it
    return () => controller.abort();
  }, []);

  // Live changes from other tabs / people go through the machine (clean → take them, dirty → warn)
  useEffect(() => {
    if (remote) dispatch({ type: 'remoteChanged', dossier: remote });
  }, [remote]);

  async function save(next: DossierFormState) {
    try {
      const token = await user.getIdToken();
      const saved =
        next.revision === null || !dossier
          ? await createDossier(token, next.values)
          : await updateDossier(token, dossier._id, next.revision, changedFields(next));
      dispatch({ type: 'saved', dossier: saved, at: Date.now() });
      onSaved(saved);
    } catch (err) {
      if (err instanceof HttpError && err.status === 409 && dossier) {
        const latest = await getDossier(dossier._id).catch(() => null);
        dispatch({ type: 'conflict', latest });
        return;
      }
      dispatch({ type: 'failed', message: err instanceof Error ? err.message : 'Could not save the dossier' });
    }
  }

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = dossierFormReducer(state, { type: 'submit' }); // same pure transition the reducer runs
    dispatch({ type: 'submit' });
    if (next.phase === 'saving') void save(next);
  };

  const edit = <K extends keyof DossierFields>(field: K, value: DossierFields[K]) => dispatch({ type: 'edit', field, value });

  const toggleEvidence = (postId: string, checked: boolean) => {
    const current = state.values.evidencePostIds;
    edit('evidencePostIds', checked ? [...current, postId] : current.filter((id) => id !== postId));
  };

  // Status choices: a new dossier starts as draft or open; an existing one only moves forward
  const statuses = creating ? (['draft', 'open'] as const) : nextStatuses(state.base.status);
  // Evidence list = recent posts + any already linked post that is no longer among the recent ones
  const linkedOnly = state.values.evidencePostIds.filter((id) => !posts.some((p) => p._id === id));

  return (
    <form className="post-form dossier-form" onSubmit={onSubmit} aria-labelledby={ids.heading} aria-busy={state.phase === 'saving'} noValidate>
      <h2 id={ids.heading}>{creating ? 'New dossier' : 'Edit dossier'}</h2>

      {state.phase === 'conflict' && (
        <div className="notice notice--warning" role="alert">
          <p>Someone saved this dossier while you were editing. Your changes were not saved.</p>
          {state.stale && (
            <button type="button" onClick={() => state.stale && dispatch({ type: 'reload', dossier: state.stale })}>
              Load latest version
            </button>
          )}
        </div>
      )}
      {state.phase === 'editing' && state.stale && (
        <div className="notice" role="status">
          <p>A newer version of this dossier was saved elsewhere. Your unsaved edits are kept.</p>
          <button type="button" onClick={() => state.stale && dispatch({ type: 'reload', dossier: state.stale })}>
            Load latest version
          </button>
        </div>
      )}

      <div className="field">
        <label htmlFor={ids.title}>Title</label>
        <input
          id={ids.title}
          value={state.values.title}
          maxLength={120}
          readOnly={locked}
          aria-invalid={Boolean(state.errors.title)}
          aria-describedby={state.errors.title ? `${ids.title}-error` : undefined}
          onChange={(e) => edit('title', e.target.value)}
        />
        {state.errors.title && (
          <p id={`${ids.title}-error`} className="error">
            {state.errors.title}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor={ids.summary}>Summary</label>
        <textarea
          id={ids.summary}
          rows={4}
          value={state.values.summary}
          maxLength={2000}
          readOnly={locked}
          aria-invalid={Boolean(state.errors.summary)}
          aria-describedby={state.errors.summary ? `${ids.summary}-error` : undefined}
          onChange={(e) => edit('summary', e.target.value)}
        />
        {state.errors.summary && (
          <p id={`${ids.summary}-error`} className="error">
            {state.errors.summary}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor={ids.status}>Status</label>
        <select
          id={ids.status}
          value={state.values.status}
          disabled={locked}
          onChange={(e) => edit('status', e.target.value as DossierFields['status'])}
        >
          {statuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="evidence-picker" disabled={locked}>
        <legend>Evidence posts ({state.values.evidencePostIds.length} selected)</legend>
        {posts.length === 0 && linkedOnly.length === 0 && <p className="hint">No evidence posts yet.</p>}
        <ul>
          {posts.map((post) => (
            <li key={post._id}>
              <label>
                <input
                  type="checkbox"
                  checked={state.values.evidencePostIds.includes(post._id)}
                  onChange={(e) => toggleEvidence(post._id, e.target.checked)}
                />
                {post.caption} <span className="muted">by {post.username}</span>
              </label>
            </li>
          ))}
          {linkedOnly.map((id) => (
            <li key={id}>
              <label>
                <input type="checkbox" checked onChange={(e) => toggleEvidence(id, e.target.checked)} />
                Older evidence post <span className="muted">({id.slice(-6)})</span>
              </label>
            </li>
          ))}
        </ul>
        {state.errors.evidencePostIds && <p className="error">{state.errors.evidencePostIds}</p>}
      </fieldset>

      <p className="live-status" role="status">
        {state.phase === 'saving' ? 'Saving…' : state.savedAt ? 'Saved.' : ''}
      </p>
      {state.formError && (
        <p role="alert" className="error">
          {state.formError}
        </p>
      )}

      <div className="actions">
        <button type="submit" disabled={locked}>
          {creating ? 'Create dossier' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}