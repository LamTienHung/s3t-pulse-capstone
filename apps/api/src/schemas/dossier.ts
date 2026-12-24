import { z } from 'zod';

// A dossier moves one way: draft → open → closed (a draft may also be closed directly).
// The same rule is used by the api (on PATCH) and by the web form (to offer only legal moves).
export const DOSSIER_STATUSES = ['draft', 'open', 'closed'] as const;
export type DossierStatus = (typeof DOSSIER_STATUSES)[number];

const ALLOWED_MOVES: Record<DossierStatus, readonly DossierStatus[]> = {
  draft: ['draft', 'open', 'closed'],
  open: ['open', 'closed'],
  closed: ['closed'],
};

export function canMoveStatus(from: DossierStatus, to: DossierStatus): boolean {
  return ALLOWED_MOVES[from].includes(to);
}

const ObjectId = z.string().regex(/^[0-9a-f]{24}$/, 'must be a MongoDB id');
export const DossierIdSchema = ObjectId;

const Title = z.string().trim().min(5, 'Title must be at least 5 characters').max(120, 'Title must be at most 120 characters');
const Summary = z.string().trim().min(20, 'Summary must be at least 20 characters').max(2000, 'Summary must be at most 2000 characters');
const EvidenceIds = z.array(ObjectId).max(20, 'At most 20 evidence posts').refine((ids) => new Set(ids).size === ids.length, 'Evidence posts must be unique');

// POST /api/v2/dossiers body (owner comes from the verified token)
export const CreateDossierSchema = z.strictObject({
  title: Title,
  summary: Summary,
  status: z.enum(['draft', 'open']).default('draft'), // a dossier is never created closed
  evidencePostIds: EvidenceIds.default([]),
});

// PATCH /api/v2/dossiers/:id body: any subset of fields + the revision the client edited.
// A stale revision means someone else saved first → 409, nothing is overwritten.
export const UpdateDossierSchema = z
  .strictObject({
    revision: z.number().int().nonnegative(),
    title: Title.optional(),
    summary: Summary.optional(),
    status: z.enum(DOSSIER_STATUSES).optional(),
    evidencePostIds: EvidenceIds.optional(),
  })
  .refine((body) => Object.keys(body).length > 1, 'Nothing to update');

export const ListDossiersQuerySchema = z.object({
  status: z.enum(DOSSIER_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateDossierInput = z.infer<typeof CreateDossierSchema>;
export type UpdateDossierInput = z.infer<typeof UpdateDossierSchema>;