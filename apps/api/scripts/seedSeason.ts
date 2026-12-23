// Seeds (or updates) one league season from a JSON file into the "seasons" collection.
// Usage: npm run seed:season            → data/season-2026.json as "s3t-league-2026"
//        npm run seed:season -- <file> <slug>
import { readFileSync } from 'node:fs';
import { env } from '../src/config/env';
import { connectDB, disconnectDB } from '../src/lib/db';
import { Season } from '../src/models/Season';
import { SeasonSchema, SeasonSlugSchema } from '../src/schemas/season';

const file = process.argv[2] ?? 'data/season-2026.json';
const slug = SeasonSlugSchema.parse(process.argv[3] ?? 's3t-league-2026');

// Validate before touching the database: a broken file never reaches Mongo
const season = SeasonSchema.parse(JSON.parse(readFileSync(file, 'utf8')));

await connectDB();
const result = await Season.updateOne({ slug }, { $set: { payload: season } }, { upsert: true });
console.log(
  `[seed] ${slug} → ${env.MONGODB_DB}.seasons ` +
    `(${result.upsertedCount ? 'inserted' : 'updated'}: ${season.teams.length} teams, ${season.matches.length} matches, ${season.reactions.length} reactions)`,
);
await disconnectDB();