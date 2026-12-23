import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { z } from 'zod';

// Validate env vars at startup so a missing key fails loudly, not silently
const EnvSchema = z.object({
  VITE_FIREBASE_API_KEY: z.string().min(1),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1),
  VITE_FIREBASE_APP_ID: z.string().min(1),
});

const parsedEnv = EnvSchema.safeParse(import.meta.env);
if (!parsedEnv.success) {
  throw new Error('Missing Firebase env vars. Copy .env.example to .env and fill it in.');
}
const env = parsedEnv.data;

// Firebase v10 modular SDK (tree-shakeable, no namespaced firebase.auth())
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});

export const auth = getAuth(app);