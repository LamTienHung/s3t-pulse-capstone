import { z } from 'zod';

// Same one-way status rule as apps/api/src/schemas/dossier.ts: draft → open → closed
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

// Statuses the form may offer for a dossier that is currently `from`
export function nextStatuses(from: DossierStatus): readonly DossierStatus[] {
  return ALLOWED_MOVES[from];
}

export const STATUS_LABELS: Record<DossierStatus, string> = {
  draft: 'Draft (work in progress, can still be deleted)',
  open: 'Open (public, collecting signatures)',
  closed: 'Closed (final, read-only)',
};

// Wire format: GET/POST/PATCH /api/v2/dossiers and the Pusher 'dossiers/changed' event
export const DossierSchema = z.object({
  _id: z.string().min(1),
  ownerUid: z.string().min(1),
  ownerName: z.string(),
  title: z.string(),
  summary: z.string(),
  status: z.enum(DOSSIER_STATUSES),
  evidencePostIds: z.array(z.string()),
  revision: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Dossier = z.infer<typeof DossierSchema>;
export const DossierListSchema = z.array(DossierSchema);

// Form fields, validated in the browser with the same limits as the api
export const DossierFieldsSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(120, 'Title must be at most 120 characters'),
  summary: z.string().trim().min(20, 'Summary must be at least 20 characters').max(2000, 'Summary must be at most 2000 characters'),
  status: z.enum(DOSSIER_STATUSES),
  evidencePostIds: z.array(z.string()).max(20, 'Choose at most 20 evidence posts'),
});
export type DossierFields = z.infer<typeof DossierFieldsSchema>;