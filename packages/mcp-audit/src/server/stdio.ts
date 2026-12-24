import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { log } from '../shared/log';
import { PROJECT_ROOT } from '../shared/walk';
import { createServer } from './createServer';

// stdio transport: stdout carries ONLY JSON-RPC frames; every diagnostic goes to stderr via `log`.
const handle = serveStdio(createServer);
log.info(`s3t-mcp-audit ready on stdio (root: ${PROJECT_ROOT})`);

process.on('uncaughtException', (err) => log.error('uncaughtException', { message: err.message }));
process.on('unhandledRejection', (reason) => log.error('unhandledRejection', { reason: String(reason) }));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    log.info(`${signal} received, closing server`);
    void Promise.resolve(handle.close()).finally(() => process.exit(0));
  });
}