import { Schema, model } from 'mongoose';

// "Streak" collection: one document per league season, read by the Man Dan FC tracker.
// The season body is stored as-is and validated by SeasonSchema (Zod) on the way in and out,
// so Mongoose only owns the key and the timestamps.
const SeasonDocSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
    minimize: false, // keep empty arrays inside payload
  },
);

export const Season = model('Season', SeasonDocSchema, 'seasons');