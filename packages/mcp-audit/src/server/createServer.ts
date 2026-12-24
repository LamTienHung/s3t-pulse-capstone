import { McpServer } from '@modelcontextprotocol/server';
import { registerScanEnvSecrets } from './tools/scanEnvSecrets';
import { registerAuditWcagRoute } from './tools/auditWcagRoute';
import { registerProposeA11yPatch } from './tools/proposeA11yPatch';
import { registerReadSource } from './tools/readSource';
import { registerListSourceFiles } from './tools/listSourceFiles';

// One factory for both transports (stdio and Streamable HTTP), so the tool set can never drift.
export function createServer(): McpServer {
  const server = new McpServer({ name: 's3t-mcp-audit', version: '1.0.0' });
  registerScanEnvSecrets(server); // Tool 1, read-only
  registerAuditWcagRoute(server); // Tool 2, read-only
  registerProposeA11yPatch(server); // Tool 3, MUTATING (human approval)
  registerReadSource(server); // supporting read-only tool: agents quote real code instead of guessing (EX2 F-15)
  registerListSourceFiles(server); // supporting read-only tool: find the component file in a React app
  return server;
}