// `npm run agent:demo`: the same agent, pointed at the deliberately broken demo page instead of apps/web.
// Start the page first in another terminal: `npm run fixture`.
// These values are set before run.ts loads dotenv, so they take precedence over .env for the demo.
process.env.AUDIT_DIR = 'packages/mcp-audit/fixtures/site';
process.env.SCAN_DIR = 'packages/mcp-audit/fixtures/project';
process.env.AUDIT_URL = `http://127.0.0.1:${process.env.FIXTURE_PORT ?? 4321}/`;

await import('./run');

export {};