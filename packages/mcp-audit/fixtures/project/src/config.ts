// INTENTIONALLY BROKEN audit target for HW2 scan_env_secrets. All values are FAKE.
export const SESSION_TOKEN = 'demo-session-1f2e3d4c5b6a79881726354a'; // planted: hardcoded token
export const LEGACY_API = 'https://mandan-fc-legacy-demo.herokuapp.com/api'; // planted: dead Heroku URL
export const PUBLIC_JWT =
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJkZW1vLXVzZXIifQ.ZmFrZS1zaWduYXR1cmUtZm9yLWxhYjY'; // planted: unmasked JWT
export const SAFE_KEY = process.env.SAFE_KEY; // reference, not a leak
