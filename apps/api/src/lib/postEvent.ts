// One wire format for posts, shared by REST responses and the real-time pipeline:
// string _id, ISO date, no Mongo internals. The web client parses exactly this shape.

// A stored post as read from Mongo (lean document, hydrated document or change-stream fullDocument)
export interface StoredPost {
  _id: { toString(): string };
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date;
  clientRequestId?: string | null;
}

export interface PostEvent {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: string;
  clientRequestId?: string;
}

export function toPostEvent(doc: StoredPost): PostEvent {
  return {
    _id: doc._id.toString(),
    authorUid: doc.authorUid,
    username: doc.username,
    caption: doc.caption,
    mediaUrl: doc.mediaUrl,
    createdAt: doc.createdAt.toISOString(),
    ...(doc.clientRequestId ? { clientRequestId: doc.clientRequestId } : {}),
  };
}