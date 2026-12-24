import { Schema, model } from 'mongoose';

// One signature counter per dossier. Kept out of the Dossier document on purpose: signing must
// not bump the dossier's `revision`, or every signature would make the owner's edit form hit 409.
const PetitionSchema = new Schema(
  {
    dossierId: { type: Schema.Types.ObjectId, ref: 'Dossier', required: true, unique: true },
    signatureCount: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true, versionKey: false },
);

export const Petition = model('Petition', PetitionSchema);