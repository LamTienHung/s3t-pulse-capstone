import path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { log } from '../../shared/log';
import { readTextSafe, resolveInsideRoot } from '../../shared/walk';

const READABLE = /\.(tsx|jsx|ts|js|html|css|md)$/;
const MAX_LINES = 400;

export const SourceSchema = z.object({
  file: z.string(),
  totalLines: z.number().int(),
  startLine: z.number().int(),
  endLine: z.number().int(),
  content: z.string(), // numbered lines: "  12 | <code>"
});

type Source = z.infer<typeof SourceSchema>;

// Pure read logic (exported for unit tests)
export async function readSource(file: string, startLine = 1, endLine = MAX_LINES): Promise<Source> {
  const abs = resolveInsideRoot(file); // throws on path traversal
  const name = path.basename(abs);
  if (name.startsWith('.env')) throw new Error('Refused: .env files are never exposed to the agent');
  if (!READABLE.test(name)) throw new Error('Refused: only source files can be read');

  const text = await readTextSafe(abs);
  if (text === null) throw new Error('Refused: file is larger than the 512 KB limit');

  const lines = text.split(/\r?\n/);
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine, from + MAX_LINES - 1);
  const width = String(to).length;
  const content = lines
    .slice(from - 1, to)
    .map((l, i) => `${String(from + i).padStart(width, ' ')} | ${l}`)
    .join('\n');

  return { file, totalLines: lines.length, startLine: from, endLine: to, content };
}

// ---- MCP registration ----
export function registerReadSource(server: McpServer): void {
  server.registerTool(
    'read_source',
    {
      title: 'Read source file',
      description:
        'Read-only: returns the exact text of a source file with line numbers so patches can quote it verbatim. ' +
        'Never returns .env files. Use this before proposing any patch.',
      inputSchema: z.object({
        file: z.string().describe('Path relative to the repo root, e.g. apps/web/src/app/Shell.tsx'),
        startLine: z.number().int().min(1).optional(),
        endLine: z.number().int().min(1).optional(),
      }),
      outputSchema: SourceSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ file, startLine, endLine }) => {
      log.info(`read_source: ${file}`);
      try {
        const source = await readSource(file, startLine, endLine);
        return {
          content: [{ type: 'text' as const, text: source.content }],
          structuredContent: source,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        log.error('read_source failed', { message });
        return { isError: true, content: [{ type: 'text' as const, text: message }] };
      }
    },
  );
}