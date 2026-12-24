// stdio MCP discipline: stdout carries ONLY JSON-RPC frames.
// Every diagnostic goes to stderr, otherwise the host fails to parse the stream.
type Level = 'INFO' | 'WARN' | 'ERROR';

function write(level: Level, message: string, extra?: unknown): void {
  const line = `[${new Date().toISOString()}] [${level}] ${message}`;
  if (extra === undefined) process.stderr.write(line + '\n');
  else process.stderr.write(`${line} ${JSON.stringify(extra)}\n`);
}

export const log = {
  info: (message: string, extra?: unknown) => write('INFO', message, extra),
  warn: (message: string, extra?: unknown) => write('WARN', message, extra),
  error: (message: string, extra?: unknown) => write('ERROR', message, extra),
};