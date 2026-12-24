import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMCPClient } from '@ai-sdk/mcp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHttpServer } from '../src/server/http';

let server: Server;
let base: string;

// 2025-era initialize handshake: enough to prove the endpoint answers or rejects
const INIT = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } },
};
const post = (headers: Record<string, string>) =>
  fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify(INIT),
  });

beforeAll(async () => {
  server = await startHttpServer(0); // random free port
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('Streamable HTTP transport security', () => {
  it('listens on 127.0.0.1 only', () => {
    expect((server.address() as AddressInfo).address).toBe('127.0.0.1');
  });

  it('rejects a foreign browser Origin with 403', async () => {
    const res = await post({ Origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  it('rejects the opaque "null" Origin with 403', async () => {
    const res = await post({ Origin: 'null' });
    expect(res.status).toBe(403);
  });

  it('accepts Origin http://127.0.0.1 and clients without an Origin header', async () => {
    expect((await post({ Origin: 'http://127.0.0.1:5173' })).status).toBe(200);
    expect((await post({})).status).toBe(200);
  });

  it('unknown paths answer 404', async () => {
    const res = await fetch(`${base}/other`);
    expect(res.status).toBe(404);
  });

  it('an MCP client lists the 3 contract tools (+ read_source, list_source_files) with correct annotations', async () => {
    const client = await createMCPClient({ transport: { type: 'http', url: `${base}/mcp` } });
    try {
      const { tools } = await client.listTools();
      const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
      expect(Object.keys(byName).sort()).toEqual(['audit_wcag_route', 'list_source_files', 'propose_a11y_patch', 'read_source', 'scan_env_secrets']);
      expect(byName.scan_env_secrets?.annotations?.readOnlyHint).toBe(true);
      expect(byName.audit_wcag_route?.annotations?.readOnlyHint).toBe(true);
      expect(byName.propose_a11y_patch?.annotations?.readOnlyHint).toBe(false);
      expect(byName.list_source_files?.annotations?.readOnlyHint).toBe(true);
      expect(byName.audit_wcag_route?.outputSchema).toBeDefined();
    } finally {
      await client.close();
    }
  });
});