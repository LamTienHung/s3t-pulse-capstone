import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Safety bounds for any scan triggered by an agent
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-lighthouse', 'build', 'coverage']);
export const MAX_FILES = 500;
export const MAX_FILE_BYTES = 512 * 1024; // 512 KB per file

// This package (packages/mcp-audit) and the monorepo root, from this file's location (src/shared/walk.ts),
// so the server behaves the same whatever folder it was started from.
export const PACKAGE_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

// Every tool is sandboxed to the capstone repo root. Tests point MCP_PROJECT_ROOT at a sandbox instead.
export const PROJECT_ROOT = path.resolve(process.env.MCP_PROJECT_ROOT ?? REPO_ROOT);

// Resolve a user/agent-supplied path and refuse anything outside PROJECT_ROOT (path traversal guard)
export function resolveInsideRoot(dir: string): string {
  const abs = path.resolve(PROJECT_ROOT, dir);
  const rel = path.relative(PROJECT_ROOT, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path "${dir}" is outside the project root`);
  }
  return abs;
}

export interface WalkedFile {
  absPath: string;
  relPath: string; // forward slashes, relative to PROJECT_ROOT
}

// Recursive file listing with skip-list, extension filter and a hard file cap.
// Symlinks are not followed (Dirent.isDirectory() is false for them).
export async function walkFiles(
  rootAbs: string,
  extensions: string[] | null,
): Promise<{ files: WalkedFile[]; truncated: boolean }> {
  const files: WalkedFile[] = [];
  let truncated = false;

  async function visit(dirAbs: string): Promise<void> {
    const entries = await readdir(dirAbs, { withFileTypes: true });
    for (const entry of entries) {
      if (files.length >= MAX_FILES) {
        truncated = true;
        return;
      }
      const abs = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await visit(abs);
      } else if (entry.isFile()) {
        if (extensions && !extensions.some((ext) => entry.name.endsWith(ext))) continue;
        files.push({ absPath: abs, relPath: path.relative(PROJECT_ROOT, abs).split(path.sep).join('/') });
      }
    }
  }

  await visit(rootAbs);
  return { files, truncated };
}

// Read a text file only if it is small enough; returns null for oversized files
export async function readTextSafe(absPath: string): Promise<string | null> {
  const info = await stat(absPath);
  if (info.size > MAX_FILE_BYTES) return null;
  return readFile(absPath, 'utf8');
}