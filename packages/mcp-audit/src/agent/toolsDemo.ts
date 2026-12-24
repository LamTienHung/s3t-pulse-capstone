// `npm run demo:tools`: calls the MCP server over stdio exactly as an agent would, without any LLM key.
// Read-only: the mutating patch tool is listed but never called here.
// The broken demo page is started and stopped by this script.
import type { AddressInfo } from 'node:net';
import { startFixtureServer } from '../fixture/serve';
import { resolveInsideRoot } from '../shared/walk';
import { connectDevAgentServer } from './mcpClient';

interface ToolOutput {
  isError?: boolean;
  structuredContent?: Record<string, unknown>;
  content?: { text?: string }[];
}

const page = await startFixtureServer(resolveInsideRoot('packages/mcp-audit/fixtures/site'), 0); // 0 = any free port
const pageUrl = `http://127.0.0.1:${(page.address() as AddressInfo).port}/`;
const client = await connectDevAgentServer('stdio');
try {
  const { tools } = await client.listTools();
  console.log('tools/list');
  for (const t of tools) console.log(`  ${t.name.padEnd(20)} readOnlyHint=${String(t.annotations?.readOnlyHint)}`);

  const executable = await client.tools();
  const call = async (name: string, input: Record<string, unknown>): Promise<ToolOutput> => {
    const tool = executable[name];
    if (!tool) throw new Error(`tool ${name} is missing`);
    console.log(`\ntools/call ${name} ${JSON.stringify(input)}`);
    const output = (await tool.execute(input, { toolCallId: name, messages: [], context: undefined })) as ToolOutput;
    console.log(`  isError: ${String(output.isError ?? false)}`);
    return output;
  };

  const leaks = await call('scan_env_secrets', { dir: 'packages/mcp-audit/fixtures/project' });
  for (const f of (leaks.structuredContent?.findings ?? []) as { kind: string; file: string; line: number; detail: string }[]) {
    console.log(`  - ${f.kind}: ${f.detail}`);
  }

  const wcag = await call('audit_wcag_route', { url: pageUrl });
  for (const v of (wcag.structuredContent?.violations ?? []) as { rule: string; target: string }[]) {
    console.log(`  - ${v.rule} at ${v.target}`);
  }

  const real = await call('scan_env_secrets', { dir: 'apps' });
  console.log(`  ${real.content?.[0]?.text?.split('\n')[0] ?? ''}`);

  const escape = await call('read_source', { file: '../Lab6/AGENTS.md' });
  console.log(`  ${escape.content?.[0]?.text ?? ''}`);
} finally {
  await client.close();
  page.close();
}
