// Quote logic behind the MCP get_quote tool, plus a check that the shared
// price list (src/config/pricing.ts) still matches the numbers the Stripe
// setup script creates real Prices from.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANS, quote, planPriceHuf, FEATURE_IDS, type FeatureId } from '../../src/config/pricing';

const ok = (employees: number, period: 'month' | 'year', features: FeatureId[] = []) => {
  const q = quote({ employees, billingPeriod: period, neededFeatures: features });
  if (!q.ok) throw new Error(`expected a quote, got: ${q.reason}`);
  return q;
};

describe('quote(): plan choice and price by headcount', () => {
  // Needing a paid module (absences) forces a paid plan, so the headcount
  // boundaries between Core and Growth are what decide the plan.
  const cases: Array<[number, 'core' | 'growth', number, number]> = [
    // employees, plan, monthly HUF, annual HUF
    [14, 'core', 39000, 397800],
    [15, 'core', 40000, 408000],
    [30, 'core', 55000, 561000],
    [31, 'growth', 63250, 645150],
    [100, 'growth', 115000, 1173000],
    [101, 'growth', 115750, 1180650],
  ];

  for (const [n, plan, monthly, annual] of cases) {
    it(`${n} employees, monthly -> ${plan} ${monthly} HUF`, () => {
      const q = ok(n, 'month', ['absences']);
      expect(q.plan).toBe(plan);
      expect(q.priceHuf).toBe(monthly);
      expect(q.perMonthHuf).toBe(monthly);
    });
    it(`${n} employees, annual -> ${plan} ${annual} HUF (15% off x12)`, () => {
      const q = ok(n, 'year', ['absences']);
      expect(q.plan).toBe(plan);
      expect(q.priceHuf).toBe(annual);
      expect(q.priceHuf).toBe(Math.round(monthly * 12 * 0.85));
      expect(q.perMonthHuf).toBe(Math.round(annual / 12));
      expect(q.billingOptions).toEqual({
        monthly: { perMonthHuf: monthly, perYearHuf: monthly * 12 },
        annual: { perYearHuf: annual, perMonthHuf: Math.round(annual / 12) },
        annualSavingsPerYearHuf: monthly * 12 - annual,
      });
    });
  }

  it('20 employees on Core annual: 459,000/year = 38,250/month, saves 81,000', () => {
    const q = ok(20, 'year', ['absences']);
    expect(q).toMatchObject({ plan: 'core', priceHuf: 459000, perMonthHuf: 38250 });
    expect(q.billingOptions?.monthly.perMonthHuf).toBe(45000);
    expect(q.billingOptions?.annualSavingsPerYearHuf).toBe(81000);
  });

  it('no paid feature needed -> Free at 0 HUF for any headcount', () => {
    for (const n of [14, 15, 30, 31, 100, 101]) {
      for (const p of ['month', 'year'] as const) {
        const q = ok(n, p, ['recruitment']);
        expect(q.plan).toBe('free');
        expect(q.priceHuf).toBe(0);
        expect(q.perMonthHuf).toBe(0);
        expect(q.billingOptions).toBeNull();
      }
    }
  });

  it('Free never promises paid modules', () => {
    const q = ok(10, 'month');
    expect(q.included).not.toContain('medical_certificates');
    expect(q.included).not.toContain('time_attendance');
    expect(q.notIncluded).toContain('performance');
  });

  it('Growth-only feature below 31 employees -> no plan, explains why, gives contact', () => {
    const q = quote({ employees: 20, billingPeriod: 'month', neededFeatures: ['performance'] });
    expect(q.ok).toBe(false);
    if (q.ok) return;
    expect(q.reason).toMatch(/Growth.*31 employees/);
    expect(q.contact.email).toBe('info@hrinno.hu');
  });

  it('Growth-only feature at 31+ -> Growth', () => {
    expect(ok(31, 'month', ['wellbeing_chatbot', 'performance']).plan).toBe('growth');
  });
});

describe('quote(): invalid input never yields a price', () => {
  const bad: Array<[string, Parameters<typeof quote>[0]]> = [
    ['zero employees', { employees: 0, billingPeriod: 'month' }],
    ['negative employees', { employees: -5, billingPeriod: 'month' }],
    ['fractional employees', { employees: 2.5, billingPeriod: 'month' }],
    ['NaN employees', { employees: Number.NaN, billingPeriod: 'month' }],
    ['huge headcount', { employees: 10001, billingPeriod: 'month' }],
    ['bad period', { employees: 10, billingPeriod: 'week' as 'month' }],
    ['unknown feature', { employees: 10, billingPeriod: 'month', neededFeatures: ['payroll' as FeatureId] }],
  ];
  for (const [name, input] of bad) {
    it(name, () => {
      const q = quote(input);
      expect(q.ok).toBe(false);
      expect(q).not.toHaveProperty('priceHuf');
    });
  }
});

describe('shared price list matches the Stripe setup script', () => {
  const script = readFileSync(join(__dirname, '../../scripts/stripe-setup-pricing.mjs'), 'utf8');
  const tier = (key: string) => {
    const m = script.match(new RegExp(`${key}:\\s*\\{[^}]*baseMonthlyHuf:\\s*(\\d+),[^}]*seatMonthlyHuf:\\s*(\\d+)`));
    if (!m) throw new Error(`tier ${key} not found in setup script`);
    return { base: Number(m[1]), seat: Number(m[2]) };
  };

  it('Core and Growth base and per-employee fees', () => {
    expect(tier('core')).toEqual({ base: PLANS.core.baseFeeHuf, seat: PLANS.core.perSeatFeeHuf });
    expect(tier('growth')).toEqual({ base: PLANS.growth.baseFeeHuf, seat: PLANS.growth.perSeatFeeHuf });
  });

  it('annual discount is 15% in both places', () => {
    expect(script).toMatch(/monthlyHuf \* 12 \* 0\.85/);
    expect(planPriceHuf(PLANS.core, 1, 'year')).toBe(Math.round(25000 * 10.2) + Math.round(1000 * 10.2));
  });

  it('Core stops at 30 and Growth starts at 31, with no gap or overlap', () => {
    expect(PLANS.core.maxEmployees).toBe(30);
    expect(PLANS.growth.minEmployees).toBe(31);
  });

  it('every plan only lists known features', () => {
    for (const p of Object.values(PLANS)) for (const f of p.features) expect(FEATURE_IDS).toContain(f);
  });
});
