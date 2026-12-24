import { Router, type Request, type Response } from 'express';
import { verifyFirebaseToken } from '../middleware/auth';
import { httpError } from '../lib/httpError';
import { toPetitionEvent, type StoredPetition } from '../lib/petitionEvent';
import type { StoredDossier } from '../lib/dossierEvent';
import { Dossier } from '../models/Dossier';
import { Petition } from '../models/Petition';
import { PetitionSignature } from '../models/PetitionSignature';
import { DossierIdSchema } from '../schemas/dossier';

export const petitionsRouter = Router();

// MongoDB duplicate-key error (the unique (dossierId, uid) index said "already signed")
function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

async function currentCount(dossierId: string): Promise<number> {
  const petition = await Petition.findOne({ dossierId }).lean<StoredPetition>();
  return petition?.signatureCount ?? 0;
}

// GET /api/v2/petitions/:dossierId — public counter (0 before the first signature)
petitionsRouter.get('/:dossierId', async (req: Request, res: Response) => {
  const dossierId = DossierIdSchema.parse(req.params.dossierId);
  res.json({ dossierId, signatureCount: await currentCount(dossierId) });
});

// GET /api/v2/petitions/:dossierId/me — has the signed-in user already signed?
petitionsRouter.get('/:dossierId/me', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw httpError(401, 'Unauthorized');
  const dossierId = DossierIdSchema.parse(req.params.dossierId);
  const signature = await PetitionSignature.exists({ dossierId, uid: req.user.uid });
  res.json({ dossierId, signed: signature !== null });
});

// POST /api/v2/petitions/:dossierId/signatures — sign an open dossier, once per user.
// 1) insert the signature (unique index = one per user, safe against double clicks and races)
// 2) only if that insert succeeded: atomic $inc on the counter (upsert creates it at 1)
// Two people signing at the same moment both land: $inc never loses an update, unlike read-then-save.
// The live update is sent by the change stream on `petitions`, not by this route.
petitionsRouter.post('/:dossierId/signatures', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw httpError(401, 'Unauthorized');
  const dossierId = DossierIdSchema.parse(req.params.dossierId);

  const dossier = await Dossier.findById(dossierId).lean<StoredDossier>();
  if (!dossier) throw httpError(404, 'Dossier not found');
  if (dossier.status !== 'open') throw httpError(400, 'Only open dossiers can be signed');

  try {
    await PetitionSignature.create({
      dossierId,
      uid: req.user.uid,
      name: req.user.name ?? req.user.email ?? 'anonymous',
    });
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    // Already signed: idempotent answer, the counter is not touched
    res.status(200).json({ dossierId, signatureCount: await currentCount(dossierId), signed: true });
    return;
  }

  const petition = await Petition.findOneAndUpdate(
    { dossierId },
    { $inc: { signatureCount: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean<StoredPetition>();
  if (!petition) throw httpError(500, 'Petition counter was not saved');

  res.status(201).json({ ...toPetitionEvent(petition), signed: true });
});