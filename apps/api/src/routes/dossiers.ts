import { Router, type Request, type Response } from 'express';
import { verifyFirebaseToken } from '../middleware/auth';
import { toDossierEvent, type StoredDossier } from '../lib/dossierEvent';
import { httpError } from '../lib/httpError';
import { Dossier } from '../models/Dossier';
import { Post } from '../models/Post';
import {
  canMoveStatus,
  CreateDossierSchema,
  DossierIdSchema,
  ListDossiersQuerySchema,
  UpdateDossierSchema,
} from '../schemas/dossier';

export const dossiersRouter = Router();

// Every referenced evidence post must exist (no dangling ids in a legal dossier)
async function assertEvidenceExists(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const found = await Post.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) throw httpError(400, 'Some evidence posts do not exist');
}

// GET /api/v2/dossiers?status=open — public list, most recently changed first
dossiersRouter.get('/', async (req: Request, res: Response) => {
  const { status, limit } = ListDossiersQuerySchema.parse(req.query);
  const filter = status ? { status } : {};
  const dossiers = await Dossier.find(filter).sort({ updatedAt: -1 }).limit(limit).lean<StoredDossier[]>();
  res.json(dossiers.map(toDossierEvent));
});

// GET /api/v2/dossiers/:id — public detail
dossiersRouter.get('/:id', async (req: Request, res: Response) => {
  const id = DossierIdSchema.parse(req.params.id); // malformed id → 400
  const dossier = await Dossier.findById(id).lean<StoredDossier>();
  if (!dossier) throw httpError(404, 'Dossier not found');
  res.json(toDossierEvent(dossier));
});

// POST /api/v2/dossiers — create (signed-in users)
dossiersRouter.post('/', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw httpError(401, 'Unauthorized');
  const input = CreateDossierSchema.parse(req.body);
  await assertEvidenceExists(input.evidencePostIds);

  const created = await Dossier.create({
    ...input,
    ownerUid: req.user.uid,
    ownerName: req.user.name ?? req.user.email ?? 'anonymous',
  });
  res.status(201).json(toDossierEvent(created as unknown as StoredDossier));
});

// PATCH /api/v2/dossiers/:id — owner only, with optimistic concurrency on `revision`
dossiersRouter.patch('/:id', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw httpError(401, 'Unauthorized');
  const id = DossierIdSchema.parse(req.params.id);
  const { revision, ...changes } = UpdateDossierSchema.parse(req.body);

  const current = await Dossier.findById(id).lean<StoredDossier>();
  if (!current) throw httpError(404, 'Dossier not found');
  if (current.ownerUid !== req.user.uid) throw httpError(403, 'Only the owner can edit this dossier');
  if (changes.status && !canMoveStatus(current.status, changes.status)) {
    throw httpError(400, `A ${current.status} dossier cannot become ${changes.status}`);
  }
  if (changes.evidencePostIds) await assertEvidenceExists(changes.evidencePostIds);

  // The filter on revision makes "check then write" one atomic step: if anyone saved in between,
  // nothing matches and the stale edit is refused instead of silently overwriting theirs.
  const updated = await Dossier.findOneAndUpdate(
    { _id: id, ownerUid: req.user.uid, revision },
    { $set: changes, $inc: { revision: 1 } },
    { new: true, runValidators: true },
  ).lean<StoredDossier>();
  if (!updated) throw httpError(409, 'This dossier was changed by someone else. Reload it and try again.');

  res.json(toDossierEvent(updated));
});

// DELETE /api/v2/dossiers/:id — owner only, drafts only (open / closed dossiers are part of the record)
dossiersRouter.delete('/:id', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw httpError(401, 'Unauthorized');
  const id = DossierIdSchema.parse(req.params.id);

  const current = await Dossier.findById(id).lean<StoredDossier>();
  if (!current) throw httpError(404, 'Dossier not found');
  if (current.ownerUid !== req.user.uid) throw httpError(403, 'Only the owner can delete this dossier');
  if (current.status !== 'draft') throw httpError(400, 'Only draft dossiers can be deleted');

  await Dossier.deleteOne({ _id: id, ownerUid: req.user.uid });
  res.status(204).end();
});