import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { log } from '../../shared/log';
import { resolveInsideRoot, walkFiles } from '../../shared/walk';

const SOURCE_EXTENSIONS = ['.tsx', '.jsx', '.ts', '.js', '.html', '.css'];
const MAX_LISTED = 200;

export const FileListSchema = z.object({
  dir: z.string(),
  files: z.array(z.string()), // paths relative to the repo root, ready for read_source
  truncated: z.boolean(),
});

type FileList = z.infer<typeof FileListSchema>;

// Pure listing logic (exported for unit tests). Never lists .env files: they are not source.
export async function listSourceFiles(dir: string): Promise<FileList> {
  const abs = resolveInsideRoot(dir); // throws on path traversal
  const { files, truncated } = await walkFiles(abs, SOURCE_EXTENSIONS);
  const paths = files.map((f) => f.relPath).filter((p) => !p.split('/').some((part) => part.startsWith('.env')));
  return { dir, files: paths.slice(0, MAX_LISTED), truncated: truncated || paths.length > MAX_LISTED };
}

// Supporting read-only tool: in a React app the agent must FIND the component that renders a violation
// before it can quote it; without a listing it would guess file names (hallucinated paths, EX2 F-15).
export function registerListSourceFiles(server: McpServer): void {
  server.registerTool(
    'list_source_files',
    {
      title: 'List source files',
      description:
        'Read-only: lists markup / component / style files (.tsx .jsx .ts .js .html .css) under a folder of the repo, ' +
        'so you can pick the file to open with read_source. Skips node_modules, dist and .env files.',
      inputSchema: z.object({
        dir: z.string().describe('Folder relative to the repo root, e.g. apps/web/src/features'),
      }),
      outputSchema: FileListSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log.info(`list_source_files: ${dir}`);
      try {
        const list = await listSourceFiles(dir);
        return { content: [{ type: 'text' as const, text: list.files.join('\n') || '(no source files)' }], structuredContent: list };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        log.error('list_source_files failed', { message });
        return { isError: true, content: [{ type: 'text' as const, text: message }] };
      }
    },
  );
}