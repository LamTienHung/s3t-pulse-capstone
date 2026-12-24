import { Schema, model } from 'mongoose';

// Reel = short video clip. Metadata only: the video file lives in Cloudinary.
const ReelSchema = new Schema(
  {
    authorUid: { type: String, required: true, index: true },
    username: { type: String, required: true, trim: true, maxlength: 60 },
    caption: { type: String, required: true, trim: true, maxlength: 300 },
    publicId: { type: String, required: true, unique: true }, // one reel per uploaded video
    videoUrl: { type: String, required: true },
    posterUrl: { type: String, required: true },
    durationSec: { type: Number, required: true, min: 0 },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    clientRequestId: { type: String },
  },
  { timestamps: true, versionKey: false },
);

ReelSchema.index({ createdAt: -1 }); // newest first
// Same idempotency rule as posts: one reel per (author, clientRequestId)
ReelSchema.index(
  { authorUid: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } },
);

export const Reel = model('Reel', ReelSchema);