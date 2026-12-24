import 'dotenv/config';
import { log } from '../shared/log';
import { MCP_PATH, startHttpServer } from './http';

// `npm run server:http`: Streamable HTTP transport on 127.0.0.1 with Host + Origin validation
const port = Number(process.env.MCP_HTTP_PORT ?? 8787);
void startHttpServer(port).then(() => log.info(`mcp-dev-agent on http://127.0.0.1:${port}${MCP_PATH}`));