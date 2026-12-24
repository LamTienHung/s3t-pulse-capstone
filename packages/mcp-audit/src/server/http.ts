import { createServer as createHttpServer, type Server } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { log } from '../shared/log';
import { createServer } from './createServer';

export const MCP_PATH = '/mcp';
// Loopback only: browsers on other sites must not reach the dev agent (DNS rebinding / CSRF)
const LOCAL_NAMES = ['127.0.0.1', 'localhost', '[::1]'];

// Streamable HTTP transport bound to 127.0.0.1, with Host + Origin validation (403 on failure)
export function startHttpServer(port: number): Promise<Server> {
  const handler = toNodeHandler(createMcpHandler(createServer), {
    onerror: (err) => log.error('mcp http handler failed', { message: err.message }),
  });
  const validHost = hostHeaderValidation(LOCAL_NAMES);
  const validOrigin = originValidation(LOCAL_NAMES);

  const server = createHttpServer((req, res) => {
    if (!validHost(req, res)) return; // already answered 403
    if (!validOrigin(req, res)) {
      log.warn(`Rejected Origin "${req.headers.origin ?? ''}"`);
      return; // already answered 403
    }
    if (new URL(req.url ?? '/', 'http://127.0.0.1').pathname !== MCP_PATH) {
      res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not found"}');
      return;
    }
    void handler(req, res);
  });

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}