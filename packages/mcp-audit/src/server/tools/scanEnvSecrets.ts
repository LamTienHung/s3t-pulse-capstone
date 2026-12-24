import path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import { log } from '../../shared/log';
import { PROJECT_ROOT, readTextSafe, resolveInsideRoot, walkFiles } from '../../shared/walk';

// ---- Output contract (advertised to the host as JSON Schema) ----
export const SECRET_KINDS = [
  'hardcoded-secret', // NAME_SECRET = "literal"
  'provider-token', // recognisable token format (JWT, Google, GitHub, AWS, OpenAI-style, private key)
  'client-exposed-secret', // secret-looking VITE_* variable: bundled into the browser
  'env-not-gitignored', // .env file not covered by a .gitignore inside the scanned folder
  'example-has-value', // .env.example carries a real-looking secret value
  'dead-heroku-url', // *.herokuapp.com endpoint (free dynos shut down in 2022)
] as const;

const FindingSchema = z.object({
  file: z.string(),
  line: z.number().int(), // 0 = whole-file finding
  kind: z.enum(SECRET_KINDS),
  detail: z.string(), // never contains a full secret value
});

export const SecretReportSchema = z.object({
  scannedDir: z.string(),
  filesScanned: z.number().int(),
  truncated: z.boolean(),
  clean: z.boolean(),
  findingCount: z.number().int(),
  findings: z.array(FindingSchema),
});

type Finding = z.infer<typeof FindingSchema>;
export type SecretReport = z.infer<typeof SecretReportSchema>;

// ---- Detection rules ----
const SCAN_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.yml', '.yaml', '.html'];
const SECRET_NAME = /(SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|APIKEY|PRIVATE_KEY|ACCESS_KEY|CLIENT_SECRET)/i;
// NAME containing a secret word, assigned a literal of 12+ chars (code or .env syntax)
const SECRET_ASSIGNMENT =
  /\b([A-Za-z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|APIKEY|PRIVATE_KEY|ACCESS_KEY)[A-Za-z0-9_]*)\s*[:=]\s*['"`]?([^\s'"`;,]{12,})/i;
// Recognisable token formats, independent of the variable name
const PROVIDER_TOKENS: { label: string; pattern: RegExp }[] = [
  { label: 'JWT', pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/ },
  { label: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: 'GitHub token', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { label: 'AWS access key id', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'OpenAI-style secret key', pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'PEM private key', pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];
const HEROKU_URL = /https?:\/\/[a-z0-9-]+\.herokuapp\.com[^\s'"`]*/i;
const ENV_IGNORE_PATTERNS = new Set(['.env', '.env*', '*.env', '.env.*', '**/.env', '.env.local']);

const isEnvFile = (name: string) => name.startsWith('.env') && name !== '.env.example';
const isExampleFile = (name: string) => name === '.env.example';
// Never echo a full secret back to the model
export const mask = (value: string) => `${value.slice(0, 4)}…(${value.length} chars)`;
// process.env.X / import.meta.env.X / template expressions are references, not leaks
const isReference = (value: string) =>
  /^(process\.env|import\.meta\.env|env\.)/.test(value) || value.includes('${') || value.includes('(');
// Placeholder values are fine: examples ("", <your-key>, changeme, xxx…) and obvious test doubles
// ("fake-…", "e2e-…", "dummy…", "valid-test-token", "000000…") used by unit / E2E configs
const isPlaceholder = (value: string) =>
  /^(<.*>|x+|changeme|your[-_].*|\*+)$/i.test(value) ||
  /^(fake|dummy|e2e|example|sample|placeholder|valid-test)[-_.a-z0-9]*$/i.test(value) ||
  /^0{8,}$/.test(value);
// Public client identifiers that are designed to ship in the browser bundle (not secrets):
// a Firebase web API key only identifies the project; access is enforced by Auth + security rules.
const PUBLIC_CLIENT_KEYS = new Set(['VITE_FIREBASE_API_KEY']);

// Is this .env file covered by a .gitignore between its folder and the project root?
// (Not just the scanned folder: a monorepo usually ignores .env once, at the repo root.)
async function isGitignored(fileAbs: string, rootAbs: string): Promise<boolean> {
  let dir = path.dirname(fileAbs);
  for (;;) {
    const content = await readTextSafe(path.join(dir, '.gitignore')).catch(() => null);
    if (content && content.split(/\r?\n/).some((l) => ENV_IGNORE_PATTERNS.has(l.trim()))) return true;
    if (dir === rootAbs) return false;
    const parent = path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
}

// Line-level rules shared by source files and env files
function scanLine(lineText: string, file: string, line: number, envLike: boolean, example: boolean): Finding[] {
  const found: Finding[] = [];

  // `type SecretReport = …` declares a type, it does not hold a value
  const assignment = /^\s*(?:export\s+)?type\s/.test(lineText) ? null : SECRET_ASSIGNMENT.exec(lineText);
  const name = assignment?.[1];
  const value = assignment?.[2];
  if (name && PUBLIC_CLIENT_KEYS.has(name)) {
    // designed to be public: nothing to report
  } else if (name && value && !isReference(value) && !isPlaceholder(value)) {
    if (envLike && name.startsWith('VITE_')) {
      found.push({ file, line, kind: 'client-exposed-secret', detail: `${name} is bundled into the browser (${mask(value)})` });
    } else if (example) {
      found.push({ file, line, kind: 'example-has-value', detail: `${name} = ${mask(value)} in .env.example` });
    } else if (!envLike) {
      // A real .env is where server secrets belong; in source code the same value is a leak
      found.push({ file, line, kind: 'hardcoded-secret', detail: `${name} = ${mask(value)}` });
    }
  } else if (
    envLike &&
    /^\s*VITE_[A-Za-z0-9_]+\s*=/.test(lineText) &&
    SECRET_NAME.test(lineText.split('=')[0] ?? '') &&
    !PUBLIC_CLIENT_KEYS.has(lineText.split('=')[0]?.trim() ?? '')
  ) {
    // VITE_*SECRET* with a short value is still a design error
    found.push({ file, line, kind: 'client-exposed-secret', detail: `${lineText.split('=')[0]?.trim()} is bundled into the browser` });
  }

  for (const { label, pattern } of PROVIDER_TOKENS) {
    // A key skeleton in an example ("-----BEGIN PRIVATE KEY-----\n...\n") shows the format, not a key
    if (example && lineText.includes('...')) continue;
    // A Firebase web key IS an "AIza…" Google key, and is public by design
    if (name && PUBLIC_CLIENT_KEYS.has(name)) continue;
    // Server-side keys belong in .env (an un-ignored .env is its own finding); VITE_* values reach the browser
    if (envLike && !example && !/^\s*VITE_/.test(lineText)) continue;
    const token = pattern.exec(lineText);
    if (token) found.push({ file, line, kind: 'provider-token', detail: `${label}: ${mask(token[0])}` });
  }

  const heroku = HEROKU_URL.exec(lineText);
  if (heroku) found.push({ file, line, kind: 'dead-heroku-url', detail: heroku[0] });

  return found;
}

// Pure scan logic (exported for unit tests)
export async function scanEnvSecrets(dir: string): Promise<SecretReport> {
  const rootAbs = resolveInsideRoot(dir); // throws on path traversal
  const { files, truncated } = await walkFiles(rootAbs, null);
  const findings: Finding[] = [];
  let filesScanned = 0;

  for (const file of files) {
    const name = path.basename(file.absPath);
    const envFile = isEnvFile(name);
    const example = isExampleFile(name);
    if (name === 'package-lock.json') continue;
    if (!envFile && !example && !SCAN_EXTENSIONS.some((ext) => name.endsWith(ext))) continue;

    const text = await readTextSafe(file.absPath);
    if (text === null) continue; // oversized file skipped
    filesScanned++;

    if (envFile && !(await isGitignored(file.absPath, PROJECT_ROOT))) {
      findings.push({
        file: file.relPath,
        line: 0,
        kind: 'env-not-gitignored',
        detail: `${name} is not covered by any .gitignore up to the repo root; it could be committed`,
      });
    }

    text.split(/\r?\n/).forEach((lineText, index) => {
      findings.push(...scanLine(lineText, file.relPath, index + 1, envFile || example, example));
    });
  }

  return {
    scannedDir: dir,
    filesScanned,
    truncated,
    clean: findings.length === 0,
    findingCount: findings.length,
    findings,
  };
}

// ---- MCP registration (v2 registerTool with input + output schemas) ----
export function registerScanEnvSecrets(server: McpServer): void {
  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Scan env & secrets',
      description:
        'Read-only scan of a project folder for hardcoded secrets, recognisable tokens (JWT, Google, GitHub, AWS, ' +
        'private keys), secrets exposed to the browser through VITE_* variables, .env files not covered by ' +
        '.gitignore, filled-in .env.example values and dead *.herokuapp.com URLs. Values are always masked.',
      inputSchema: z.object({
        dir: z.string().default('apps').describe('Folder to scan, relative to the repo root, e.g. apps'),
      }),
      outputSchema: SecretReportSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log.info(`scan_env_secrets: scanning "${dir}"`);
      try {
        const report = await scanEnvSecrets(dir);
        const summary = report.clean
          ? `Clean: no secret leaks found in "${dir}".`
          : `Found ${report.findingCount} secret issue(s) in "${dir}".`;
        return {
          // Findings are a recoverable tool error so the agent reacts to them
          isError: !report.clean,
          content: [{ type: 'text' as const, text: `${summary}\n${JSON.stringify(report, null, 2)}` }],
          structuredContent: report,
        };
      } catch (err) {
        // Expected failures (bad path) never crash the process
        const message = err instanceof Error ? err.message : String(err);
        log.error('scan_env_secrets failed', { message });
        return { isError: true, content: [{ type: 'text' as const, text: `Scan failed: ${message}` }] };
      }
    },
  );
}