import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { resolveInsideRoot } from './walk';

export const MAX_SNIPPET = 2000;
// Default patch scope: the capstone web app's source (paths are relative to the repo root)
export const DEFAULT_AUDIT_DIR = 'apps/web/src';
// Accessibility fixes touch markup, components and styles only (never .env, configs or lockfiles)
const PATCHABLE = /\.(html|css|tsx|jsx|ts|js)$/;

// Folder the agent may modify, read at call time so dotenv has already loaded
export const auditRootAbs = () => resolveInsideRoot(process.env.AUDIT_DIR ?? DEFAULT_AUDIT_DIR);

export interface PatchPlan {
  file: string;
  abs: string;
  original: string;
  updated: string;
  diff: string; // real unified diff (---/+++/@@ hunks)
}

export type PatchCheck = { ok: true; plan: PatchPlan } | { ok: false; error: string };

// Read-only: validates a proposed patch and builds its unified diff without touching the disk.
// Used by the MCP tool (before writing) and by the runner (to show the developer the exact diff).
export async function planPatch(file: string, find: string, replace: string): Promise<PatchCheck> {
  // Guard 1: inside the project root (no path traversal)
  let abs: string;
  try {
    abs = resolveInsideRoot(file);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }

  // Guard 2: inside AUDIT_DIR only (never the agent's own code or another project)
  const rel = path.relative(auditRootAbs(), abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, error: `Refused: ${file} is outside AUDIT_DIR` };
  }

  // Guard 3: markup / component / style files only
  if (!PATCHABLE.test(abs)) {
    return { ok: false, error: 'Refused: only .html/.css/.tsx/.jsx/.ts/.js files can be patched' };
  }

  let original: string;
  try {
    original = await readFile(abs, 'utf8');
  } catch {
    return { ok: false, error: `File not found: ${file}` };
  }

  // Windows files use CRLF; match the model's LF snippet against the real line endings
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const findEol = find.replace(/\r?\n/g, eol);
  const replaceEol = replace.replace(/\r?\n/g, eol);

  // Guard 4: the snippet must be unambiguous
  const matches = original.split(findEol).length - 1;
  if (matches !== 1) {
    return { ok: false, error: `"find" must match exactly once in ${file} (matched ${matches} times)` };
  }

  // Function replacer avoids special "$&" patterns in the replacement text
  const updated = original.replace(findEol, () => replaceEol);
  const diff = createTwoFilesPatch(`a/${file}`, `b/${file}`, original, updated, '', '', { context: 2 });
  return { ok: true, plan: { file, abs, original, updated, diff } };
}

// Write lock: tool calls of one agent step run concurrently, so two patches on the same file
// could read the same original and overwrite each other (lost update, F-17). Chain them instead.
let writeQueue: Promise<unknown> = Promise.resolve();
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => undefined);
  return run;
}

export type ApplyResult = { applied: true; file: string; diff: string } | { applied: false; error: string };

// MUTATING: re-plans inside the lock (latest file content) and writes the patched file
export function applyPatch(file: string, find: string, replace: string): Promise<ApplyResult> {
  return serialized(async () => {
    const check = await planPatch(file, find, replace);
    if (!check.ok) return { applied: false, error: check.error };
    await writeFile(check.plan.abs, check.plan.updated, 'utf8');
    return { applied: true, file, diff: check.plan.diff };
  });
}