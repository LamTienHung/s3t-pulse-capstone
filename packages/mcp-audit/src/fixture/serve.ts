import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

// Tiny static server for the broken audit target. Files are read on every request,
// so an approved patch is visible on the very next audit (self-healing loop).
export function startFixtureServer(rootDir: string, port: number): Promise<Server> {
  const rootAbs = path.resolve(rootDir);

  const server = createServer((req, res) => {
    void (async () => {
      const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
      const fileAbs = path.resolve(rootAbs, `.${urlPath.endsWith('/') ? `${urlPath}index.html` : urlPath}`);
      // Path traversal guard: never serve anything outside the fixture folder
      if (path.relative(rootAbs, fileAbs).startsWith('..')) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      try {
        const body = await readFile(fileAbs);
        res.writeHead(200, {
          'Content-Type': TYPES[path.extname(fileAbs)] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(body);
      } catch {
        res.writeHead(404).end('Not found');
      }
    })();
  });

  return new Promise((resolve) => {
    // Loopback only: the broken page is never reachable from the network
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}