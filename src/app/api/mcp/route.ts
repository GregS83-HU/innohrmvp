// Public, unauthenticated MCP endpoint (Streamable HTTP) for AI assistants.
// Connect it as a custom connector at https://<host>/api/mcp.
//
// Stateless: every request gets a fresh server and transport, so nothing is
// shared between callers and it runs on any serverless instance. All tools
// are read-only and touch no customer data - see lib/mcp/server.ts.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createHrinnoMcpServer } from '../../../../lib/mcp/server';
import { checkRateLimit, clientIp } from '../../../../lib/mcp/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 64 * 1024;

async function handle(req: Request): Promise<Response> {
  const retryAfter = checkRateLimit(clientIp(req.headers));
  if (retryAfter !== null) {
    return new Response(
      JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Too many requests. Please slow down.' }, id: null }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfter) } }
    );
  }

  const server = createHrinnoMcpServer({ origin: new URL(req.url).origin });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: MAX_BODY_BYTES,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // JSON responses are fully built by now; release the per-request pair.
    void transport.close();
    void server.close();
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
