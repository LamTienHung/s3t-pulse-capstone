import { describe, expect, it } from 'vitest';
import { FORBIDDEN, findForbidden } from '../src/guard/forbidden';

// One real violation per rule: proves that every rule is able to fire
const BAD = [
  "import Grid from 'gridfs-stream';",
  "ReactDOM.render(<App />, document.getElementById('root'));",
  "import 'firebase/compat/auth';",
  "import FormData from 'form-data';",
  "import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';",
  'mongoose.connect(uri, { useNewUrlParser: true });',
];

describe('forbidden patterns', () => {
  it.each(BAD)('flags %s', (code) => {
    expect(findForbidden(`const ok = 1;\n${code}`)).toEqual([expect.objectContaining({ line: 2 })]);
  });

  it('has one planted violation for every rule', () => {
    expect(new Set(BAD.flatMap((code) => findForbidden(code).map((f) => f.rule))).size).toBe(FORBIDDEN.length);
  });

  it('accepts the modern equivalents and comments that name the old API', () => {
    const good = [
      '// ReactDOM.render() was removed in React 19',
      "import { createRoot } from 'react-dom/client';",
      "import { getAuth } from 'firebase/auth';",
      'const body = new FormData();',
      "import { McpServer } from '@modelcontextprotocol/server';",
    ];
    expect(findForbidden(good.join('\n'))).toEqual([]);
  });
});
