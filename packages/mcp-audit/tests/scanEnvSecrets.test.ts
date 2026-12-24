import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { scanEnvSecrets } from '../src/server/tools/scanEnvSecrets';

const SANDBOX = '.tmp-tests/scan';
const write = async (rel: string, text: string) => {
  await mkdir(path.dirname(path.join(SANDBOX, rel)), { recursive: true });
  await writeFile(path.join(SANDBOX, rel), text, 'utf8');
};
// Token-shaped strings are assembled at runtime so no real-looking secret is ever committed
const join = (...parts: string[]) => parts.join('');

beforeAll(async () => {
  await rm(SANDBOX, { recursive: true, force: true });
  await write('app/.env', 'VITE_STRIPE_SECRET=demo-client-secret-123456\nMONGO_PASSWORD=server-side-value-123\n');
  await write('app/.env.example', 'API_TOKEN=\nDB_PASSWORD=<your-password>\nSERVICE_TOKEN=filled-in-real-value-99\n');
  await write(
    'app/src/keys.ts',
    [
      `const GOOGLE = '${join('AI', 'za', 'B'.repeat(35))}';`,
      `const GH = '${join('gh', 'p_', 'a'.repeat(36))}';`,
      `const JWT = '${join('ey', 'JhbGciOiJIUzI1NiJ9', '.', 'eyJzdWIiOiJkZW1vIn0', '.', 'c2lnbmF0dXJlLXRlc3Q')}';`,
      "export const SAFE = process.env.SAFE_TOKEN; // reference",
      "export const API = 'https://old-demo.herokuapp.com/v1';",
    ].join('\n'),
  );
  await write('clean/src/ok.ts', 'export const url = import.meta.env.VITE_API_URL;\n');
  await write('ignored/.gitignore', '.env\n');
  await write('ignored/.env', 'MONGO_PASSWORD=server-side-value-123\n');
  // Test doubles and documented public client keys (the capstone's own configs look like this)
  await write(
    'doubles/vitest.config.ts',
    "export const env = { CLOUDINARY_API_SECRET: 'fake-cloudinary-secret', PUSHER_SECRET: 'fake-pusher-secret', CLOUDINARY_API_KEY: '000000000000000', VITE_FIREBASE_API_KEY: 'e2e-fake-api-key' };\n",
  );
  await write('doubles/.gitignore', '.env\n');
  await write('doubles/.env', `VITE_FIREBASE_API_KEY=${join('AI', 'za', 'C'.repeat(35))}\n`);
  await write('doubles/.env.example', 'VITE_FIREBASE_API_KEY=\nFIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"\n');
});

afterAll(async () => {
  await rm(SANDBOX, { recursive: true, force: true });
});

describe('scan_env_secrets', () => {
  it('finds every planted issue kind, each value masked', async () => {
    const report = await scanEnvSecrets(`${SANDBOX}/app`);
    const kinds = report.findings.map((f) => f.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        'env-not-gitignored',
        'client-exposed-secret',
        'example-has-value',
        'provider-token',
        'dead-heroku-url',
      ]),
    );
    expect(report.findings.filter((f) => f.kind === 'provider-token').map((f) => f.detail.split(':')[0])).toEqual([
      'Google API key',
      'GitHub token',
      'JWT',
    ]);
    // Masking: no finding ever contains a full planted value
    const text = JSON.stringify(report);
    expect(text).not.toContain('demo-client-secret-123456');
    expect(text).not.toContain('a'.repeat(36));
  });

  it('treats server secrets inside a gitignored .env as normal, and placeholders as fine', async () => {
    const report = await scanEnvSecrets(`${SANDBOX}/ignored`);
    expect(report.clean).toBe(true);
    const example = await scanEnvSecrets(`${SANDBOX}/app`);
    const exampleFindings = example.findings.filter((f) => f.file.endsWith('.env.example'));
    expect(exampleFindings).toHaveLength(1); // only SERVICE_TOKEN, not "" or <your-password>
  });

  it('test doubles (fake-, e2e-, 000…), a key skeleton in .env.example and the public Firebase web key are not leaks', async () => {
    const report = await scanEnvSecrets(`${SANDBOX}/doubles`);
    expect(report.findings).toEqual([]);
  });

  it('a .env ignored only by a .gitignore ABOVE the scanned folder is still gitignored', async () => {
    await write('mono/.gitignore', '.env\n');
    await write('mono/apps/api/.env', 'MONGO_PASSWORD=server-side-value-123\n');
    // scanning mono/apps: the .gitignore lives one level up, inside the project root
    const report = await scanEnvSecrets(`${SANDBOX}/mono/apps`);
    expect(report.findings.filter((f) => f.kind === 'env-not-gitignored')).toEqual([]);
  });

  it('a private key in a gitignored server .env is where it belongs; in source or in a VITE_ variable it is a leak', async () => {
    const pem = join('-----BEGIN ', 'PRIVATE KEY-----');
    await write('pem/.gitignore', '.env\n');
    await write('pem/.env', `FIREBASE_PRIVATE_KEY="${pem}\\nabc"\nVITE_BAD="${pem}\\nabc"\n`);
    await write('pem/src/key.ts', `const k = '${pem}';\n`);
    const report = await scanEnvSecrets(`${SANDBOX}/pem`);
    const tokens = report.findings.filter((f) => f.kind === 'provider-token');
    expect(tokens.map((f) => `${path.basename(f.file)}:${f.line}`).sort()).toEqual(['.env:2', 'key.ts:1']);
  });

  it('a TypeScript type whose name contains "Secret" is not a hard-coded secret', async () => {
    await write('types/src/report.ts', 'export type SecretReport = z.infer<typeof SecretReportSchema>;\n');
    expect((await scanEnvSecrets(`${SANDBOX}/types`)).findings).toEqual([]);
  });

  it('process.env / import.meta.env references are not leaks', async () => {
    const report = await scanEnvSecrets(`${SANDBOX}/clean`);
    expect(report).toMatchObject({ clean: true, findingCount: 0 });
  });

  it('refuses paths outside the project root', async () => {
    await expect(scanEnvSecrets('../EX1')).rejects.toThrow('outside the project root');
  });
});