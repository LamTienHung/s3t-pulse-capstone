// `npm run guard`: the -20 point rules as a CI gate. Reuses the MCP tool's own secret scanner,
// so what the agent reports and what blocks a merge can never disagree.
import { scanEnvSecrets } from '../server/tools/scanEnvSecrets';
import { readTextSafe, resolveInsideRoot, walkFiles } from '../shared/walk';
import { findForbidden } from './forbidden';

// packages/mcp-audit/{fixtures,tests} hold planted fake leaks on purpose, so only its src is scanned
const DIRS = ['apps', 'tests', 'scripts', '.github', 'packages/mcp-audit/src'];
const CODE = ['.ts', '.tsx', '.js', '.mjs'];
// These two files ARE the detection rules, so their regexes match themselves
const RULE_FILES = ['packages/mcp-audit/src/guard/forbidden.ts', 'packages/mcp-audit/src/server/tools/scanEnvSecrets.ts'];
const problems: string[] = [];

for (const dir of DIRS) {
  const report = await scanEnvSecrets(dir);
  if (report.truncated) problems.push(`${dir}: too many files, the scan is incomplete`);
  for (const f of report.findings.filter((x) => !RULE_FILES.includes(x.file))) problems.push(`${f.file}:${f.line} [${f.kind}] ${f.detail}`);

  const { files } = await walkFiles(resolveInsideRoot(dir), CODE);
  for (const file of files) {
    if (RULE_FILES.includes(file.relPath)) continue;
    for (const hit of findForbidden((await readTextSafe(file.absPath)) ?? '')) {
      problems.push(`${file.relPath}:${hit.line} [forbidden] ${hit.rule}`);
    }
  }
  console.log(`scanned ${dir}: ${report.filesScanned} files`);
}

if (problems.length > 0) {
  console.error(`\nGuard failed, ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
} else {
  console.log('Guard passed: no secrets, dead Heroku URLs or forbidden patterns.');
}
