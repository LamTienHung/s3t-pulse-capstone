// Wire format for dossiers, shared by REST responses and the change stream
export interface StoredDossier {
  _id: { toString(): string };
  ownerUid: string;
  ownerName: string;
  title: string;
  summary: string;
  status: 'draft' | 'open' | 'closed';
  evidencePostIds: Array<{ toString(): string }>;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DossierEvent {
  _id: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  summary: string;
  status: 'draft' | 'open' | 'closed';
  evidencePostIds: string[];
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export function toDossierEvent(doc: StoredDossier): DossierEvent {
  return {
    _id: doc._id.toString(),
    ownerUid: doc.ownerUid,
    ownerName: doc.ownerName,
    title: doc.title,
    summary: doc.summary,
    status: doc.status,
    evidencePostIds: doc.evidencePostIds.map((id) => id.toString()),
    revision: doc.revision,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}