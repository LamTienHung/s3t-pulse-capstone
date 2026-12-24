import 'dotenv/config';
import { log } from '../shared/log';
import { resolveInsideRoot } from '../shared/walk';
import { startFixtureServer } from './serve';

// `npm run fixture`: serves the deliberately broken demo page on 127.0.0.1 (patched files show up on reload)
export const DEMO_SITE_DIR = 'packages/mcp-audit/fixtures/site';
const port = Number(process.env.FIXTURE_PORT ?? 4321);
const root = process.env.FIXTURE_DIR ?? DEMO_SITE_DIR; // relative to the repo root
void startFixtureServer(resolveInsideRoot(root), port).then(() => log.info(`Fixture site "${root}" on http://127.0.0.1:${port}/`));