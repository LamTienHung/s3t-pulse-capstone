// Wire format for a petition counter, shared by REST responses and the change stream
export interface StoredPetition {
  dossierId: { toString(): string };
  signatureCount: number;
}

export interface PetitionEvent {
  dossierId: string;
  signatureCount: number;
}

export function toPetitionEvent(doc: StoredPetition): PetitionEvent {
  return { dossierId: doc.dossierId.toString(), signatureCount: doc.signatureCount };
}