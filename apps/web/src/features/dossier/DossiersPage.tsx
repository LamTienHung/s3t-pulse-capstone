import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuthActions, useAuthState } from '../../context/AuthContext';
import { useLiveChannel } from '../../hooks/useLiveChannel';
import { DOSSIER_STATUSES, DossierSchema, type Dossier, type DossierStatus } from '../../schemas/dossier';
import { listDossiers } from './dossierApi';
import { DossierForm } from './DossierForm';
import { StatusBadge } from './StatusBadge';
import './dossier.css';

type Filter = DossierStatus | 'all';

// Track A: list of evidence dossiers, filtered by status, updated live
export function DossiersPage() {
  const { user } = useAuthState();
  const { openAuth } = useAuthActions();
  const navigate = useNavigate();
  const filterId = useId();
  const [filter, setFilter] = useState<Filter>('all');
  const [dossiers, setDossiers] = useState<Dossier[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listDossiers(filter, controller.signal).then(
      (list) => {
        setDossiers(list);
        setError(null);
      },
      (err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load dossiers');
      },
    );
    return () => controller.abort(); // a newer filter replaces the older request (no out-of-order results)
  }, [filter]);

  // Live: a created / edited dossier replaces its card (or appears) when it matches the filter
  const onRemote = useCallback(
    (raw: unknown) => {
      const parsed = DossierSchema.safeParse(raw);
      if (!parsed.success) return;
      const d = parsed.data;
      setDossiers((list) => {
        if (!list) return list;
        const others = list.filter((x) => x._id !== d._id);
        return filter === 'all' || d.status === filter ? [d, ...others] : others;
      });
    },
    [filter],
  );
  const live = useLiveChannel('dossiers', 'changed', onRemote);

  return (
    <div className="dossiers-page">
      <h1>Evidence dossiers</h1>
      <p className="page-intro">Each dossier gathers verified evidence posts about one incident. Open dossiers collect signatures.</p>

      {user ? (
        <DossierForm user={user} dossier={null} remote={null} onSaved={(d) => void navigate(`/dossier/${d._id}`)} />
      ) : (
        <p className="hint">
          Sign in to open a dossier.{' '}
          <button type="button" onClick={() => openAuth('signin')}>
            Sign in
          </button>
        </p>
      )}

      <div className="dossier-toolbar">
        <label htmlFor={filterId}>Show</label>
        <select id={filterId} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">All dossiers</option>
          {DOSSIER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0]?.toUpperCase()}
              {s.slice(1)} only
            </option>
          ))}
        </select>
        <p className="live-status" aria-live="polite">
          {live ? '● Live updates on' : '○ Live updates off'}
        </p>
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {dossiers === null && !error && <p role="status">Loading dossiers…</p>}
      {dossiers?.length === 0 && <p className="hint">No dossiers here yet.</p>}

      {dossiers && dossiers.length > 0 && (
        <ul className="dossier-list" aria-label="Dossiers">
          {dossiers.map((d) => (
            <li key={d._id}>
              <article className="dossier-card">
                <h2>
                  <Link to={`/dossier/${d._id}`}>{d.title}</Link>
                </h2>
                <p className="dossier-card__meta">
                  <StatusBadge status={d.status} /> · {d.evidencePostIds.length} evidence · by {d.ownerName}
                </p>
                <p>{d.summary}</p>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}