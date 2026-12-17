// The public MCP endpoint, driven over real Streamable HTTP JSON-RPC.
import { describe, it, expect, beforeEach, vi } from 'vitest';

const URL_ = 'https://app.hrinno.hu/api/mcp';

async function load() {
  vi.resetModules();
  const rl = await import('../../lib/mcp/rateLimit');
  rl.resetRateLimit();
  return import('../../src/app/api/mcp/route');
}

let id = 0;
function rpc(method: string, params: Record<string, unknown> = {}, ip = '203.0.113.1') {
  return new Request(URL_, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'x-forwarded-for': ip,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
  });
}

const INIT = { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } };

async function call(route: Awaited<ReturnType<typeof load>>, name: string, args: Record<string, unknown>) {
  const res = await route.POST(rpc('tools/call', { name, arguments: args }));
  expect(res.status).toBe(200);
  const body = await res.json();
  return body as { result?: { content: Array<{ text: string }>; isError?: boolean }; error?: { message: string } };
}
const parsed = (r: { result?: { content: Array<{ text: string }> } }) => JSON.parse(r.result!.content[0].text);

describe('/api/mcp', () => {
  let route: Awaited<ReturnType<typeof load>>;
  beforeEach(async () => {
    route = await load();
  });

  it('initializes and announces the HRInno server with instructions', async () => {
    const res = await route.POST(rpc('initialize', INIT));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.serverInfo.name).toBe('hrinno');
    expect(body.result.instructions).toMatch(/never invent prices/i);
  });

  it('lists exactly three read-only tools, each with a title and description', async () => {
    const body = await (await route.POST(rpc('tools/list'))).json();
    const tools = body.result.tools as Array<{ name: string; title?: string; description?: string; annotations?: Record<string, unknown> }>;
    expect(tools.map((t) => t.name).sort()).toEqual(['get_plans', 'get_quote', 'start_free_signup']);
    for (const t of tools) {
      expect(t.title, t.name).toBeTruthy();
      expect(t.description!.length, t.name).toBeGreaterThan(40);
      expect(t.annotations?.readOnlyHint, t.name).toBe(true);
      expect(t.annotations?.destructiveHint, t.name).toBe(false);
    }
  });

  it('get_plans returns Free, Core and Growth with HUF prices', async () => {
    const data = parsed(await call(route, 'get_plans', {}));
    expect(data.currency).toBe('HUF');
    expect(data.plans.map((p: { name: string }) => p.name)).toEqual(['Free', 'Core', 'Growth']);
    const core = data.plans.find((p: { id: string }) => p.id === 'core');
    expect(core.price).toMatchObject({ baseFeeMonthlyHuf: 25000, perEmployeeMonthlyHuf: 1000 });
    expect(core.employees).toEqual({ min: null, max: 30 });
  });

  it('get_quote prices a company', async () => {
    const q = parsed(await call(route, 'get_quote', { employees: 31, billing_period: 'year', needed_features: ['absences'] }));
    expect(q).toMatchObject({ ok: true, plan: 'growth', priceHuf: 645150 });
  });

  it('get_quote explains when no plan fits', async () => {
    const q = parsed(await call(route, 'get_quote', { employees: 10, billing_period: 'month', needed_features: ['performance'] }));
    expect(q.ok).toBe(false);
    expect(q.reason).toMatch(/31/);
    expect(q.contact.email).toBe('info@hrinno.hu');
  });

  it('get_quote rejects an invalid billing period or feature', async () => {
    const r1 = await call(route, 'get_quote', { employees: 10, billing_period: 'week' });
    const r2 = await call(route, 'get_quote', { employees: 10, billing_period: 'month', needed_features: ['payroll'] });
    for (const r of [r1, r2]) {
      expect(r.result?.isError ?? !!r.error).toBe(true);
      expect(JSON.stringify(r)).not.toMatch(/priceHuf/);
    }
  });

  it('start_free_signup returns a pre-filled link on the same host and creates nothing', async () => {
    const data = parsed(await call(route, 'start_free_signup', { company_name: 'Acme Kft.', first_name: 'Ada' }));
    expect(data.accountCreated).toBe(false);
    const u = new URL(data.signupUrl);
    expect(u.origin).toBe('https://app.hrinno.hu');
    expect(u.pathname).toBe('/signup');
    expect(u.searchParams.get('company')).toBe('Acme Kft.');
  });

  it('start_free_signup refuses an email address', async () => {
    const r = await call(route, 'start_free_signup', { company_name: 'Acme', first_name: 'ada@acme.test' });
    expect(r.result?.isError).toBe(true);
  });

  it('rate-limits a single client and tells it when to retry', async () => {
    const ip = '198.51.100.7';
    let last: Response | undefined;
    for (let i = 0; i < 61; i++) last = await route.POST(rpc('tools/list', {}, ip));
    expect(last!.status).toBe(429);
    expect(Number(last!.headers.get('Retry-After'))).toBeGreaterThan(0);
    // Another client is unaffected.
    expect((await route.POST(rpc('tools/list', {}, '198.51.100.8'))).status).toBe(200);
  });
});
