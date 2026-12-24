import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuthState } from '../../context/AuthContext';
import { useLiveChannel } from '../../hooks/useLiveChannel';
import { HttpError } from '../../lib/http';
import type { Post } from '../../schemas/post';
import { DossierSchema, type Dossier } from '../../schemas/dossier';
import { deleteDossier, getDossier, postsByIds } from './dossierApi';
import { DossierForm } from './DossierForm';
import { PetitionPanel } from './PetitionPanel';
import { StatusBadge } from './StatusBadge';
import './dossier.css';

type LoadState = { status: 'loading' } | { status: 'missing' } | { status: 'error'; message: string } | { status: 'ready'; dossier: Dossier };

// /dossier/:id — read-only for everyone, editable by its owner, updated live
export function DossierPage() {
  const { id = '' } = useParams();
  const { user } = useAuthState();
  const navigate = useNavigate();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [evidence, setEvidence] = useState<Post[]>([]);
  const [remote, setRemote] = useState<Dossier | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getDossier(id, controller.signal).then(
      (dossier) => setLoad({ status: 'ready', dossier }),
      (err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof HttpError && (err.status === 404 || err.status === 400)) setLoad({ status: 'missing' });
        else setLoad({ status: 'error', message: err instanceof Error ? err.message : 'Could not load the dossier' });
      },
    );
    return () => controller.abort();
  }, [id]);

  const dossier = load.status === 'ready' ? load.dossier : null;
  const evidenceKey = dossier?.evidencePostIds.join(',') ?? '';

  useEffect(() => {
    if (!evidenceKey) return;
    const controller = new AbortController();
    postsByIds(evidenceKey.split(','), controller.signal).then(setEvidence, () => undefined);
    return () => controller.abort();
  }, [evidenceKey]);

  const onRemote = useCallback(
    (raw: unknown) => {
      const parsed = DossierSchema.safeParse(raw);
      if (!parsed.success || parsed.data._id !== id) return;
      setRemote(parsed.data);
      setLoad((prev) =>
        prev.status === 'ready' && parsed.data.revision > prev.dossier.revision ? { status: 'ready', dossier: parsed.data } : prev,
      );
    },
    [id],
  );
  useLiveChannel('dossiers', 'changed', onRemote);

  const onDelete = async () => {
    if (!user || !dossier) return;
    try {
      await deleteDossier(await user.getIdToken(), dossier._id);
      void navigate('/dossiers');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete the dossier');
    }
  };

  if (load.status === 'loading') return <p role="status">Loading dossier…</p>;
  if (load.status === 'missing') {
    return (
      <>
        <h1>Dossier not found</h1>
        <p>
          It may have been deleted. <Link to="/dossiers">Back to all dossiers</Link>
        </p>
      </>
    );
  }
  if (load.status === 'error') {
    return (
      <>
        <h1>Dossier</h1>
        <p role="alert" className="error">
          {load.message}
        </p>
      </>
    );
  }

  const isOwner = user?.uid === load.dossier.ownerUid;
  const d = load.dossier;
  const visibleEvidence = evidence.filter((p) => d.evidencePostIds.includes(p._id));

  return (
    <div className="dossier-page">
      <p>
        <Link to="/dossiers">← All dossiers</Link>
      </p>
      <h1>{d.title}</h1>
      <p className="dossier-card__meta">
        <StatusBadge status={d.status} /> · opened by {d.ownerName} · updated{' '}
        <time dateTime={d.updatedAt}>{new Date(d.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</time>
      </p>
      <p className="dossier-summary">{d.summary}</p>

      <PetitionPanel dossierId={d._id} status={d.status} />

      <section aria-labelledby="evidence-heading">
        <h2 id="evidence-heading">Evidence ({d.evidencePostIds.length})</h2>
        {d.evidencePostIds.length === 0 ? (
          <p className="hint">No evidence linked yet.</p>
        ) : (
          <ul className="evidence-grid">
            {visibleEvidence.map((post) => (
              <li key={post._id}>
                <figure>
                  <img src={post.mediaUrl} alt={post.caption} loading="lazy" width={320} height={200} />
                  <figcaption>
                    {post.caption} <span className="muted">by {post.username}</span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isOwner && user && (
        <>
          <DossierForm key={d._id} user={user} dossier={d} remote={remote} onSaved={(saved) => setLoad({ status: 'ready', dossier: saved })} />
          {d.status === 'draft' && (
            <div className="danger-zone">
              {confirmDelete ? (
                <>
                  <p>Delete this draft for good? This cannot be undone.</p>
                  <button type="button" className="button-danger" onClick={() => void onDelete()}>
                    Yes, delete draft
                  </button>{' '}
                  <button type="button" onClick={() => setConfirmDelete(false)}>
                    Keep it
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)}>
                  Delete draft
                </button>
              )}
              {deleteError && (
                <p role="alert" className="error">
                  {deleteError}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}