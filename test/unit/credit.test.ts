import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSupabaseMock, mockSupabaseJs } from '../helpers/supabaseMock';

// included_ai_credits per plan row, shaped like the live `forfait` table.
const PLAN_CREDITS: Record<string, number> = { Free: 50, Core: 100, Growth: 250 };

type Company = { forfait: string | null; used_ai_credits: number };

async function load(company: Company, opts: { freeRowMissing?: boolean } = {}) {
  vi.resetModules();
  const client = createSupabaseMock({
    tables: {
      company: (s) => {
        if (s.method === 'update') return { error: null };
        // The joined forfait comes back null when company.forfait is null.
        const joined = company.forfait ? { included_ai_credits: PLAN_CREDITS[company.forfait] } : null;
        return { data: { id: 'c1', used_ai_credits: company.used_ai_credits, forfait: joined } };
      },
      forfait: (s) => {
        const name = s.filters['forfait_name'] as string;
        if (opts.freeRowMissing && name === 'Free') return { data: null, error: null };
        return { data: name in PLAN_CREDITS ? { included_ai_credits: PLAN_CREDITS[name] } : null };
      },
    },
  });
  mockSupabaseJs(client);
  return { mod: await import('../../lib/credit'), client };
}

const updates = (client: ReturnType<typeof createSupabaseMock>) =>
  client.calls.filter((c) => c.table === 'company' && c.method === 'update');

describe('consumeCredit', () => {
  beforeEach(() => vi.resetModules());

  it('a company with no plan attached gets the Free allowance (50), not 0', async () => {
    const { mod, client } = await load({ forfait: null, used_ai_credits: 0 });
    expect(await mod.consumeCredit('c1')).toBe(true);
    expect(updates(client)[0].payload).toEqual({ used_ai_credits: 1 });
  });

  it('a company with no plan is refused once the 50 Free credits are used', async () => {
    const { mod, client } = await load({ forfait: null, used_ai_credits: 50 });
    expect(await mod.consumeCredit('c1')).toBe(false);
    expect(updates(client)).toHaveLength(0);
  });

  it('a company with no plan can use its 50th credit', async () => {
    const { mod } = await load({ forfait: null, used_ai_credits: 49 });
    expect(await mod.consumeCredit('c1')).toBe(true);
  });

  it('fails closed (0 credits) if the Free plan row cannot be found', async () => {
    const { mod } = await load({ forfait: null, used_ai_credits: 0 }, { freeRowMissing: true });
    expect(await mod.consumeCredit('c1')).toBe(false);
  });

  it('paid plans use their own allowance and never query the Free row', async () => {
    for (const [plan, limit] of [['Core', 100], ['Growth', 250]] as const) {
      const below = await load({ forfait: plan, used_ai_credits: limit - 1 });
      expect(await below.mod.consumeCredit('c1')).toBe(true);
      expect(below.client.calls.some((c) => c.table === 'forfait')).toBe(false);
      const atLimit = await load({ forfait: plan, used_ai_credits: limit });
      expect(await atLimit.mod.consumeCredit('c1')).toBe(false);
    }
  });
});

describe('getRemainingCredits', () => {
  it('reports the Free allowance for a company with no plan', async () => {
    const { mod } = await load({ forfait: null, used_ai_credits: 12 });
    expect(await mod.getRemainingCredits('c1')).toBe(38);
  });
});
