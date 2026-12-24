// Serves the production build AND a mock api on one local port, so Lighthouse audits pages
// that show real content (cards, table, reels) instead of "api unreachable" error states.
// Used only by `npm run lighthouse`; never deployed.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

export const DOSSIER_ID = '6660bb00b3c4d5e6f7a8b9c1';
const POST_ID = '665f1c2ab3c4d5e6f7a8b9c0';

const webRoot = resolve(import.meta.dirname, '..');
const season = JSON.parse(await readFile(resolve(webRoot, '../api/data/season-2026.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480"><rect width="100%" height="100%" fill="#456"/></svg>';

// Same wire format as apps/api; the web app still parses every response with its Zod schemas
function mockApi(path, origin) {
  const post = {
    _id: POST_ID,
    authorUid: 'uid-khoa',
    username: 'Khoa',
    caption: 'Gate 3 at 19:40',
    mediaUrl: `${origin}/mock/post.svg`,
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(), // recent, so the stories strip is shown too
  };
  const dossier = {
    _id: DOSSIER_ID,
    ownerUid: 'owner-1',
    ownerName: 'Mai',
    title: 'Gate 3 crowd crush',
    summary: 'Evidence and witness posts collected about gate 3.',
    status: 'open',
    evidencePostIds: [POST_ID],
    revision: 2,
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-24T08:00:00.000Z',
  };
  const reel = {
    _id: 'r1',
    authorUid: 'uid-lan',
    username: 'Lan',
    caption: 'Handcam POV, round 14',
    videoUrl: `${origin}/mock/reel.mp4`,
    posterUrl: `${origin}/mock/reel.svg`,
    durationSec: 14,
    width: 720,
    height: 1280,
    createdAt: '2026-12-24T03:00:00.000Z',
  };

  if (path === '/posts') return [post];
  if (path === '/reels') return [reel];
  if (path === '/dossiers') return [dossier];
  if (path === `/dossiers/${DOSSIER_ID}`) return dossier;
  if (path === `/petitions/${DOSSIER_ID}`) return { dossierId: DOSSIER_ID, signatureCount: 41 };
  if (path.startsWith('/streak/seasons/')) return season;
  return undefined;
}

export function startServer(port, outDir) {
  const origin = `http://127.0.0.1:${port}`;

  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url ?? '/', origin);

    if (pathname.startsWith('/api/v2')) {
      const body = mockApi(pathname.slice('/api/v2'.length), origin);
      res.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body ?? { error: 'Not mocked' }));
      return;
    }
    if (pathname.startsWith('/mock/')) {
      const isPicture = pathname.endsWith('.svg');
      res.writeHead(isPicture ? 200 : 204, isPicture ? { 'Content-Type': 'image/svg+xml' } : {});
      res.end(isPicture ? PICTURE : undefined);
      return;
    }

    const file = resolve(outDir, `.${pathname}`);
    const insideBuild = file.startsWith(outDir + sep);
    try {
      if (!insideBuild || !extname(file)) throw new Error('not a file');
      const content = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(content);
    } catch {
      // SPA fallback: React Router renders the route
      res.writeHead(200, { 'Content-Type': TYPES['.html'] });
      res.end(await readFile(resolve(outDir, 'index.html')));
    }
  });

  return new Promise((done) => server.listen(port, '127.0.0.1', () => done(server)));
}
