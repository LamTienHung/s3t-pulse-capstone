import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { log } from '../../shared/log';
import { applyPatch, MAX_SNIPPET } from '../../shared/patch';

export const PatchResultSchema = z.object({
  applied: z.boolean(),
  file: z.string(),
  reason: z.string(),
  diff: z.string(), // unified diff of the change that was written
});

// MUTATING tool. The MCP annotation says so, and the agent wires it to
// toolApproval: { propose_a11y_patch: 'user-approval' }, so it only runs after a human "yes".
export function registerProposeA11yPatch(server: McpServer): void {
  server.registerTool(
    'propose_a11y_patch',
    {
      title: 'Propose & apply accessibility patch',
      description:
        'MUTATING: replaces ONE exact snippet in a markup/component/style file inside AUDIT_DIR to fix a WCAG finding ' +
        'and returns the unified diff. "find" must be copied verbatim from read_source and match exactly once. ' +
        'Requires explicit human approval before it runs.',
      inputSchema: z.object({
        file: z.string().describe('Path relative to the repo root, e.g. apps/web/src/app/Shell.tsx'),
        find: z.string().min(1).max(MAX_SNIPPET).describe('Exact existing text; must occur exactly once'),
        replace: z.string().max(MAX_SNIPPET).describe('Replacement text'),
        reason: z.string().min(1).max(300).describe('Which WCAG violation (rule id) this patch fixes'),
      }),
      outputSchema: PatchResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async ({ file, find, replace, reason }) => {
      const result = await applyPatch(file, find, replace);
      if (!result.applied) {
        log.warn(`propose_a11y_patch REJECTED ${file}: ${result.error}`);
        return { isError: true, content: [{ type: 'text' as const, text: `Patch not applied: ${result.error}` }] };
      }
      log.info(`propose_a11y_patch APPLIED ${file} (${reason})`);
      const output = { applied: true, file, reason, diff: result.diff };
      return {
        content: [{ type: 'text' as const, text: `Applied to ${file} (${reason})\n${result.diff}` }],
        structuredContent: output,
      };
    },
  );
}