import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import type { ModelMessage, ToolSet } from 'ai';
import { z } from 'zod';
import { planPatch } from '../shared/patch';
import { connectDevAgentServer, type TransportKind } from './mcpClient';
import { patchOutcomes } from './outcomes';
import { createQaAgent, MAX_STEPS, PATCH_TOOL } from './qaAgent';

// Each generate() call is capped at MAX_STEPS; a new round only starts after human approvals.
// 7 planted violations + a verification audit need up to ~9 rounds when the model patches one at a time.
const MAX_ROUNDS = 12;
const PatchInputSchema = z.object({ file: z.string(), find: z.string(), replace: z.string(), reason: z.string() });

// Model slips that a human should notice before approving (seen in real runs, F-34)
function warnings(find: string, replace: string): string[] {
  const out: string[] = [];
  if (replace.includes('\\n') && !find.includes('\\n')) {
    out.push('WARNING: "replace" contains a literal backslash-n; the page would show the characters \\n.');
  }
  if (/\\['"]/.test(find)) out.push('WARNING: "find" contains escaped quotes (\\\' or \\"); the file has plain quotes.');
  return out;
}

// Show the developer the REAL unified diff before asking (computed read-only from the current file).
// If the tool would refuse the patch, show the exact text the agent sent so the mistake is visible.
async function preview(input: unknown): Promise<string> {
  const parsed = PatchInputSchema.safeParse(input);
  if (!parsed.success) return '(invalid patch input)';
  const { file, find, replace, reason } = parsed.data;
  const check = await planPatch(file, find, replace);
  const lines = [`reason: ${reason}`, ...warnings(find, replace)];
  if (check.ok) {
    lines.push(check.plan.diff);
  } else {
    lines.push(`(this patch will be REJECTED by the tool: ${check.error})`);
    // JSON.stringify reveals invisible differences: \n, \t, trailing spaces, escaped quotes
    lines.push(`find sent by the agent:    ${JSON.stringify(find)}`);
    lines.push(`replace sent by the agent: ${JSON.stringify(replace)}`);
  }
  return lines.join('\n');
}

async function main(): Promise<void> {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new Error('GOOGLE_GENERATIVE_AI_API_KEY is missing in packages/mcp-audit/.env');
  }

  const kind: TransportKind = process.env.MCP_TRANSPORT === 'http' ? 'http' : 'stdio';
  console.log(`Connecting to s3t-mcp-audit over ${kind}…`);
  const client = await connectDevAgentServer(kind);
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  try {
    const tools: ToolSet = await client.tools();
    console.log(`Tools: ${Object.keys(tools).join(', ')} (${PATCH_TOOL} needs approval)`);
    console.log(`Step cap: ${MAX_STEPS} per round, ${MAX_ROUNDS} rounds max\n`);

    const agent = createQaAgent(tools);
    const messages: ModelMessage[] = [
      { role: 'user', content: 'Run the self-healing QA audit described in your instructions.' },
    ];

    let pending = 0; // approvals answered but not yet executed by the SDK
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      console.log(`=== Round ${round} ===`);
      const result = await agent.generate({ messages });

      // REAL outcome of patches approved in the previous round (they run first in this call)
      for (const outcome of patchOutcomes(result.responseMessages)) {
        console.log(`  [${PATCH_TOOL}] ${outcome.status} ${outcome.detail}`.trimEnd());
      }
      for (const step of result.steps) {
        for (const call of step.toolCalls) console.log(`  → tool: ${call.toolName}`);
      }
      if (result.text) console.log(`\n${result.text}\n`);
      messages.push(...result.responseMessages);

      const approvals: { type: 'tool-approval-response'; approvalId: string; approved: boolean; reason: string }[] = [];
      for (const part of result.content) {
        if (part.type !== 'tool-approval-request' || part.isAutomatic) continue;
        console.log(`\n--- Approval required: ${part.toolCall.toolName} ---`);
        console.log(await preview(part.toolCall.input));
        const answer = await rl.question('Apply this patch? (y/N) ');
        const approved = /^y(es)?$/i.test(answer.trim());

        // A rejection with a reason lets the agent correct itself instead of guessing again (EX2 F-18)
        let reason = 'Approved by developer';
        if (!approved) {
          const why = (await rl.question('Why? (optional, sent to the agent) ')).trim();
          reason = why ? `Rejected by developer: ${why}` : 'Rejected by developer';
        }
        approvals.push({ type: 'tool-approval-response', approvalId: part.approvalId, approved, reason });
      }

      pending = approvals.length;
      if (pending === 0) break; // nothing pending: the agent is done
      messages.push({ role: 'tool', content: approvals });
    }

    // Approved patches only run at the start of the NEXT generate() call: never drop them silently
    if (pending > 0) {
      console.log(`\nRound limit (${MAX_ROUNDS}) reached: ${pending} answered approval(s) were NOT executed. Re-run the agent.`);
    }
  } finally {
    rl.close();
    await client.close();
  }
}

main().catch((err: unknown) => {
  console.error('[agent] failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});