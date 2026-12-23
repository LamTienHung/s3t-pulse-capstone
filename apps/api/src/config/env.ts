import 'dotenv/config';
import { z } from 'zod';

// Server-side env contract: the process refuses to start on a bad config
const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8080),
  CORS_ORIGINS: z
    .string()
    .min(1)
    .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),

  MONGODB_URI: z.string().startsWith('mongodb', 'MONGODB_URI must be a MongoDB connection string'),
  // Same Atlas cluster as Lab 6, separate database for the capstone
  MONGODB_DB: z.string().min(1).default('s3t-pulse'),

  FIREBASE_PROJECT_ID: z.string().min(1),
  FIREBASE_CLIENT_EMAIL: z.email(),
  // .env stores the key with literal "\n"; convert them back to real newlines
  FIREBASE_PRIVATE_KEY: z
    .string()
    .min(1)
    .transform((k) => k.replace(/\\n/g, '\n')),

  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),

  // Pusher server credentials: the secret never leaves this process
  PUSHER_APP_ID: z.string().min(1),
  PUSHER_KEY: z.string().min(1),
  PUSHER_SECRET: z.string().min(1),
  PUSHER_CLUSTER: z.string().min(1),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Log only the variable names, never their values
  const fields = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
  console.error('[env] Invalid server configuration:\n  ' + fields.join('\n  '));
  process.exit(1);
}

export const env = parsed.data;