import { describe, it, expect, vi, beforeEach } from 'vitest';

const ROUTE_PATH = '../../../src/app/api/stripe/create-portal-session/route';

const ADMIN_USER_ID = 'admin-uuid';
const CALLER_COMPANY_ID = 100;
const VICTIM_COMPANY_ID = 999;

let portalCreateMock: ReturnType<typeof vi.fn>;
let companyLookupTarget: number | undefined;

// Set to true to make the caller's company the public demo company.
let demoCompany = false;

async function loadRoute() {
  vi.resetModules();
  vi.doMock('../../../lib/demoCompany', () => ({ DEMO_COMPANY_SLUG: 'demo', isDemoCompany: async () => demoCompany }));
  companyLookupTarget = undefined;
  portalCreateMock = vi.fn(async () => ({ id: 'ps_123', url: 'https://billing.stripe.com/session/xyz' }));
  vi.doMock('stripe', () => ({
    default: class {
      billingPortal = { sessions: { create: portalCreateMock } };
    },
  }));

  const fakeSupabase = {
    auth: {
      getUser: async (token: string) =>
        token === 'admin-token' ? { data: { user: { id: ADMIN_USER_ID } }, error: null } : { data: { user: null }, error: new Error('invalid') },
    },
    from: (table: string) => {
      if (table === 'users') return { select: () => ({ eq: () => ({ single: async () => ({ data: { is_admin: true, is_super_admin: false }, error: null }) }) }) };
      if (table === 'company_to_users')
        return { select: () => ({ eq: () => ({ single: async () => ({ data: { company_id: CALLER_COMPANY_ID }, error: null }) }) }) };
      if (table === 'company') {
        return {
          select: () => ({
            eq: (_c: string, id: number) => {
              companyLookupTarget = id;
              return { single: async () => ({ data: { stripe_customer_id: 'cus_abc' }, error: null }) };
            },
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  vi.doMock('@supabase/supabase-js', () => ({ createClient: () => fakeSupabase }));
  return import(ROUTE_PATH);
}

function req(token?: string, body: unknown = { company_id: VICTIM_COMPANY_ID, return_url: 'https://app.example.com' }) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (token) headers.set('authorization', `Bearer ${token}`);
  return new Request('http://localhost/api/stripe/create-portal-session', { method: 'POST', headers, body: JSON.stringify(body) });
}

describe('POST /api/stripe/create-portal-session', () => {
  beforeEach(() => vi.resetModules());

  it('rejects with 401 when no auth header is present (previously: anyone could get a billing-portal link for any company)', async () => {
    const { POST } = await loadRoute();
    const res = await POST(req());
    expect(res.status).toBe(401);
    expect(portalCreateMock).not.toHaveBeenCalled();
  });

  it("ignores an attacker-supplied company_id and only ever acts on the caller's own company", async () => {
    const { POST } = await loadRoute();
    await POST(req('admin-token', { company_id: VICTIM_COMPANY_ID, return_url: 'https://x' }));
    expect(companyLookupTarget).toBe(CALLER_COMPANY_ID);
  });

  it('creates a portal session for the caller\'s own company when they are an admin', async () => {
    const { POST } = await loadRoute();
    const res = await POST(req('admin-token'));
    expect(res.status).toBe(200);
    expect(portalCreateMock).toHaveBeenCalledWith(expect.objectContaining({ customer: 'cus_abc' }));
  });
  it('refuses with 403 for the public demo company, which anyone can sign in to', async () => {
    const { POST } = await loadRoute();
    demoCompany = true;
    try {
      const res = await POST(req('admin-token'));
      expect(res.status).toBe(403);
      expect(portalCreateMock).not.toHaveBeenCalled();
    } finally {
      demoCompany = false;
    }
  });
});
