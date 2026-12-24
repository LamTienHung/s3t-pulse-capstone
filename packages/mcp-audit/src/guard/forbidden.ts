// Patterns that AGENTS.md forbids and that no compiler or linter reports.
// Matched on code, not prose: a comment that merely names an old API is not a violation.
export const FORBIDDEN: { rule: string; pattern: RegExp }[] = [
  { rule: 'GridFS storage (media goes straight to Cloudinary)', pattern: /(?:from|require\(|import\()\s*['"](?:multer-)?gridfs-[a-z]+['"]/ },
  { rule: 'legacy ReactDOM.render', pattern: /\bReactDOM\.render\s*\(/ },
  { rule: 'Firebase v8 namespaced / compat SDK', pattern: /['"]firebase\/compat\/|\bfirebase\.(?:auth|initializeApp)\s*\(/ },
  { rule: 'Node form-data package', pattern: /(?:from|require\()\s*['"]form-data['"]/ },
  { rule: 'MCP SDK v1', pattern: /['"]@modelcontextprotocol\/sdk(?:\/[^'"]*)?['"]/ },
  { rule: 'legacy Mongoose connect flags', pattern: /\buse(?:NewUrlParser|UnifiedTopology)\s*:/ },
];

export function findForbidden(text: string): { rule: string; line: number }[] {
  return text.split(/\r?\n/).flatMap((lineText, i) => {
    if (/^\s*(?:\/\/|\*|\/\*)/.test(lineText)) return []; // whole-line comment
    return FORBIDDEN.filter(({ pattern }) => pattern.test(lineText)).map(({ rule }) => ({ rule, line: i + 1 }));
  });
}
