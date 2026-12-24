import { z } from 'zod';
import { apiFetch } from '../../lib/http';
import { PostListSchema, type Post } from '../../schemas/post';
import { DossierListSchema, DossierSchema, type Dossier, type DossierFields, type DossierStatus } from '../../schemas/dossier';

// Thin typed client for /api/v2/dossiers: every response is parsed with Zod before the UI sees it
export function listDossiers(status: DossierStatus | 'all', signal?: AbortSignal): Promise<Dossier[]> {
  const query = status === 'all' ? '' : `?status=${status}`;
  return apiFetch(`/api/v2/dossiers${query}`, DossierListSchema, { signal });
}

export function getDossier(id: string, signal?: AbortSignal): Promise<Dossier> {
  return apiFetch(`/api/v2/dossiers/${encodeURIComponent(id)}`, DossierSchema, { signal });
}

export function createDossier(token: string, fields: DossierFields): Promise<Dossier> {
  return apiFetch('/api/v2/dossiers', DossierSchema, { method: 'POST', token, json: fields });
}

// Sends only what changed, plus the revision the form started from (409 if someone saved first)
export function updateDossier(token: string, id: string, revision: number, changes: Partial<DossierFields>): Promise<Dossier> {
  return apiFetch(`/api/v2/dossiers/${encodeURIComponent(id)}`, DossierSchema, {
    method: 'PATCH',
    token,
    json: { revision, ...changes },
  });
}

export function deleteDossier(token: string, id: string): Promise<undefined> {
  return apiFetch(`/api/v2/dossiers/${encodeURIComponent(id)}`, z.undefined(), { method: 'DELETE', token });
}

// Evidence: recent posts to pick from, or exactly the posts a dossier links to
export function recentPosts(signal?: AbortSignal): Promise<Post[]> {
  return apiFetch('/api/v2/posts?limit=20', PostListSchema, { signal });
}

export function postsByIds(ids: string[], signal?: AbortSignal): Promise<Post[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return apiFetch(`/api/v2/posts?ids=${ids.join(',')}&limit=20`, PostListSchema, { signal });
}