import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import type { LanguageModelV4GenerateResult } from '@ai-sdk/provider';
import type { ModelMessage, ToolSet } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { patchOutcomes } from '../src/agent/outcomes';
import { createQaAgent, MAX_STEPS, PATCH_TOOL } from '../src/agent/qaAgent';
import { startHttpServer } from '../src/server/http';

// The agent talks to the REAL MCP server over Streamable HTTP; only the LLM is scripted.
const FILE = '.tmp-tests/agent/index.html';
const HTML = '<main>\n  <img src="a.svg" />\n</main>\n';
const PATCH = { file: FILE, find: '<img src="a.svg" />', replace: '<img src="a.svg" alt="Round 14 handcam" />', reason: 'image-alt' };

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};
const patchCall = (id: string): LanguageModelV4GenerateResult => ({
  content: [{ type: 'tool-call', toolCallId: id, toolName: PATCH_TOOL, input: JSON.stringify(PATCH) }],
  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
  usage,
  warnings: [],
});
const finalText: LanguageModelV4GenerateResult = {
  content: [{ type: 'text', text: 'Report: done.' }],
  finishReason: { unified: 'stop', raw: 'stop' },
  usage,
  warnings: [],
};

let server: Server;
let client: MCPClient;
let tools: ToolSet;

beforeAll(async () => {
  server = await startHttpServer(0);
  client = await createMCPClient({
    transport: { type: 'http', url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp` },
  });
  tools = await client.tools();
});
afterAll(async () => {
  await client.close();
  await new Promise((resolve) => server.close(resolve));
  await rm('.tmp-tests/agent', { recursive: true, force: true });
});
beforeEach(async () => {
  await mkdir('.tmp-tests/agent', { recursive: true });
  await writeFile(FILE, HTML, 'utf8');
});

// One agent run that stops at the approval request, then answers it
async function runWithAnswer(approved: boolean) {
  const model = new MockLanguageModelV4({ doGenerate: [patchCall('call-1'), finalText] });
  const agent = createQaAgent(tools, { model, auditDir: '.tmp-tests' });

  const first = await agent.generate({ prompt: 'Fix the image.' });
  const request = first.content.find((p) => p.type === 'tool-approval-request');
  const fileAfterFirst = await readFile(FILE, 'utf8');

  const messages: ModelMessage[] = [{ role: 'user', content: 'Fix the image.' }, ...first.responseMessages];
  if (request?.type === 'tool-approval-request') {
    messages.push({
      role: 'tool',
      content: [{ type: 'tool-approval-response', approvalId: request.approvalId, approved, reason: 'test' }],
    });
  }
  const second = await agent.generate({ messages });
  return { first, request, fileAfterFirst, second, model };
}

describe('QA agent governance', () => {
  it('is bounded: stopWhen isStepCount(15)', () => {
    expect(MAX_STEPS).toBe(15);
  });

  it(`${PATCH_TOOL} pauses for approval and writes nothing before a human answers`, async () => {
    const { request, fileAfterFirst, first } = await runWithAnswer(false);
    expect(request).toMatchObject({ type: 'tool-approval-request', toolCall: { toolName: PATCH_TOOL } });
    expect(first.steps).toHaveLength(1); // the loop stopped at the gate
    expect(fileAfterFirst).toBe(HTML);
  });

  it('a rejected patch is never executed and is reported as denied', async () => {
    const { second } = await runWithAnswer(false);
    expect(await readFile(FILE, 'utf8')).toBe(HTML);
    expect(patchOutcomes(second.responseMessages)).toEqual([
      { toolCallId: 'call-1', status: 'DENIED_BY_DEVELOPER', detail: 'test' },
    ]);
  });

  it('an approved patch the tool refuses is reported as rejected, not applied', async () => {
    await writeFile(FILE, '<main></main>\n', 'utf8'); // "find" no longer matches
    const { second } = await runWithAnswer(true);
    const [outcome] = patchOutcomes(second.responseMessages);
    expect(outcome?.status).toBe('REJECTED_BY_TOOL');
    expect(outcome?.detail).toContain('matched 0 times');
  });

  it('an approved patch runs on the MCP server and returns a unified diff', async () => {
    const { second } = await runWithAnswer(true);
    expect(await readFile(FILE, 'utf8')).toContain('alt="Round 14 handcam"');
    // Approved calls run at the start of the next generate(): their result is in responseMessages
    expect(patchOutcomes(second.responseMessages)).toEqual([{ toolCallId: 'call-1', status: 'APPLIED', detail: '' }]);
    const output = JSON.stringify(second.responseMessages);
    expect(output).toContain(`--- a/${FILE}`);
    expect(output).toContain('+  <img src=\\"a.svg\\" alt=\\"Round 14 handcam\\" />');
  });

  it('read-only tools are not gated', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: [
        {
          content: [{ type: 'tool-call', toolCallId: 'scan-1', toolName: 'scan_env_secrets', input: JSON.stringify({ dir: '.tmp-tests/agent' }) }],
          finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
          usage,
          warnings: [],
        },
        finalText,
      ],
    });
    const result = await createQaAgent(tools, { model }).generate({ prompt: 'Scan.' });
    expect(result.content.some((p) => p.type === 'tool-approval-request')).toBe(false);
    expect(result.steps.flatMap((s) => s.toolResults).map((r) => r.toolName)).toContain('scan_env_secrets');
  });
});