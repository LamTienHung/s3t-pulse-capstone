import { Schema, model } from 'mongoose';
import { DOSSIER_STATUSES } from '../schemas/dossier';

// Track A: a legal / community evidence dossier that groups evidence posts around one incident.
const DossierSchema = new Schema(
  {
    ownerUid: { type: String, required: true, index: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    summary: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, required: true, enum: DOSSIER_STATUSES, default: 'draft' },
    evidencePostIds: { type: [Schema.Types.ObjectId], ref: 'Post', default: [] },
    // Optimistic concurrency: every save increments it; a PATCH must name the revision it edited
    revision: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

DossierSchema.index({ status: 1, updatedAt: -1 }); // list by status, most recently changed first

export const Dossier = model('Dossier', DossierSchema);