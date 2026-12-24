import { Schema, model } from 'mongoose';

// Who signed which dossier. The unique (dossierId, uid) index is the real "one person, one
// signature" rule: two racing requests from the same user can never both insert.
const PetitionSignatureSchema = new Schema(
  {
    dossierId: { type: Schema.Types.ObjectId, ref: 'Dossier', required: true },
    uid: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

PetitionSignatureSchema.index({ dossierId: 1, uid: 1 }, { unique: true });

export const PetitionSignature = model('PetitionSignature', PetitionSignatureSchema);