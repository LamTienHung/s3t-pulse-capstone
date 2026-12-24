// Wire format for reels, shared by REST responses and the change stream (same idea as postEvent.ts)
export interface StoredReel {
  _id: { toString(): string };
  authorUid: string;
  username: string;
  caption: string;
  videoUrl: string;
  posterUrl: string;
  durationSec: number;
  width: number;
  height: number;
  createdAt: Date;
  clientRequestId?: string | null;
}

export interface ReelEvent {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  videoUrl: string;
  posterUrl: string;
  durationSec: number;
  width: number;
  height: number;
  createdAt: string;
  clientRequestId?: string;
}

export function toReelEvent(doc: StoredReel): ReelEvent {
  return {
    _id: doc._id.toString(),
    authorUid: doc.authorUid,
    username: doc.username,
    caption: doc.caption,
    videoUrl: doc.videoUrl,
    posterUrl: doc.posterUrl,
    durationSec: doc.durationSec,
    width: doc.width,
    height: doc.height,
    createdAt: doc.createdAt.toISOString(),
    ...(doc.clientRequestId ? { clientRequestId: doc.clientRequestId } : {}),
  };
}