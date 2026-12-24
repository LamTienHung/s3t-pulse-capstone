import { existsSync } from 'node:fs';
import path from 'node:path';
import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import { StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import { PACKAGE_ROOT } from '../shared/walk';

export type TransportKind = 'stdio' | 'http';

// stdio (default): spawn our server with the current Node binary + tsx (no npx/.cmd shims on Windows).
// http: connect to `npm run server:http` on 127.0.0.1 (Streamable HTTP, Origin-validated).
export async function connectDevAgentServer(kind: TransportKind): Promise<MCPClient> {
  if (kind === 'http') {
    const port = Number(process.env.MCP_HTTP_PORT ?? 8787);
    return createMCPClient({ transport: { type: 'http', url: `http://127.0.0.1:${port}/mcp` } });
  }

  const tsxCli = path.join(PACKAGE_ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (!existsSync(tsxCli)) throw new Error(`tsx not found: ${tsxCli} (run npm install in packages/mcp-audit)`);
  return createMCPClient({
    transport: new StdioMCPTransport({
      command: process.execPath,
      args: [tsxCli, 'src/server/stdio.ts'],
      cwd: PACKAGE_ROOT,
    }),
  });
}