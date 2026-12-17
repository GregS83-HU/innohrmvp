// Single source of truth in code for the public price list and plan
// contents shown to people and to AI assistants: the /pricing page, the MCP
// server (/api/mcp) and its quotes all read from here.
//
// What actually gets charged is the Stripe Prices referenced by the
// `forfait` table (created by scripts/stripe-setup-pricing.mjs from the
// same numbers), and what a company can actually use is decided live from
// the `forfait` table by lib/entitlements.ts. test/unit/pricing.test.ts
// checks this file against the setup script so the two can't drift
// silently.
import { ANNUAL_DISCOUNT } from './onboarding';

export type PlanId = 'free' | 'core' | 'growth';
export type BillingPeriod = 'month' | 'year';

// Customer-facing capabilities an assistant can ask about. Kept coarse on
// purpose: these are what a buyer asks for ("we need absence tracking"),
// not internal feature keys.
export const FEATURE_IDS = [
  'recruitment',
  'ai_cv_scoring',
  'advanced_reporting',
  'time_attendance',
  'absences',
  'medical_certificates',
  'performance',
  'wellbeing_chatbot',
  'support_tickets',
] as const;
export type FeatureId = (typeof FEATURE_IDS)[number];

export const FEATURE_LABELS: Record<FeatureId, string> = {
  recruitment: 'Recruitment: job postings, applicant pipeline and AI interviews',
  ai_cv_scoring: 'AI CV scoring against each job description',
  advanced_reporting: 'Advanced recruitment reporting',
  time_attendance: 'Time & attendance',
  absences: 'Absence management',
  medical_certificates: 'Medical certificate records',
  performance: 'Performance management (goals and weekly check-ins)',
  wellbeing_chatbot: 'AI employee wellbeing chatbot',
  support_tickets: 'Support tickets',
};

export type PlanDefinition = {
  id: PlanId;
  name: 'Free' | 'Core' | 'Growth';
  /** Monthly base fee in HUF, null for Free. */
  baseFeeHuf: number | null;
  /** Monthly fee per active employee in HUF, null for Free. */
  perSeatFeeHuf: number | null;
  /** Smallest headcount allowed to subscribe, null = no floor. */
  minEmployees: number | null;
  /** Largest headcount allowed, null = no cap. */
  maxEmployees: number | null;
  /** Open job positions at the same time. */
  maxOpenPositions: number;
  /** Medical certificate records per calendar month. */
  medicalCertificatesPerMonth: number;
  /** AI credits included. */
  aiCredits: number;
  features: readonly FeatureId[];
};

// Free's medical certificate allowance exists in its plan row, but the
// module is only unlocked after the first paid subscription payment (see
// ONBOARDING_GATED_FEATURES in ./entitlements), so it is not listed as a
// Free feature: an assistant must never promise it on Free.
export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    baseFeeHuf: null,
    perSeatFeeHuf: null,
    minEmployees: null,
    maxEmployees: null,
    maxOpenPositions: 2,
    medicalCertificatesPerMonth: 5,
    aiCredits: 50,
    features: ['recruitment', 'ai_cv_scoring'],
  },
  core: {
    id: 'core',
    name: 'Core',
    baseFeeHuf: 25000,
    perSeatFeeHuf: 1000,
    minEmployees: null,
    maxEmployees: 30,
    maxOpenPositions: 5,
    medicalCertificatesPerMonth: 10,
    aiCredits: 100,
    features: ['recruitment', 'ai_cv_scoring', 'time_attendance', 'absences', 'medical_certificates', 'support_tickets'],
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    baseFeeHuf: 40000,
    perSeatFeeHuf: 750,
    minEmployees: 31,
    maxEmployees: null,
    maxOpenPositions: 10,
    medicalCertificatesPerMonth: 20,
    aiCredits: 250,
    features: [
      'recruitment',
      'ai_cv_scoring',
      'advanced_reporting',
      'time_attendance',
      'absences',
      'medical_certificates',
      'performance',
      'wellbeing_chatbot',
      'support_tickets',
    ],
  },
};

export const PLAN_ORDER: readonly PlanId[] = ['free', 'core', 'growth'];

/** Largest headcount a quote will accept; bigger requests go to a human. */
export const MAX_QUOTE_EMPLOYEES = 10000;

export const CONTACT = {
  email: 'info@hrinno.hu',
  website: 'https://www.hrinno.hu',
} as const;

/**
 * Price in HUF for one billing period. Annual is computed per component the
 * same way scripts/stripe-setup-pricing.mjs creates the annual Stripe
 * Prices (each component x12, 15% off, rounded), so the quote equals what
 * Stripe would invoice.
 */
export function planPriceHuf(plan: PlanDefinition, employees: number, period: BillingPeriod): number {
  if (plan.baseFeeHuf === null || plan.perSeatFeeHuf === null) return 0;
  const seats = Math.max(employees, 1);
  if (period === 'month') return plan.baseFeeHuf + plan.perSeatFeeHuf * seats;
  const annual = (monthly: number) => Math.round(monthly * 12 * (1 - ANNUAL_DISCOUNT));
  return annual(plan.baseFeeHuf) + annual(plan.perSeatFeeHuf) * seats;
}

export function headcountFits(plan: PlanDefinition, employees: number): boolean {
  if (plan.minEmployees !== null && employees < plan.minEmployees) return false;
  if (plan.maxEmployees !== null && employees > plan.maxEmployees) return false;
  return true;
}

export type QuoteInput = {
  employees: number;
  billingPeriod: BillingPeriod;
  neededFeatures?: readonly FeatureId[];
};

export type Quote =
  | {
      ok: true;
      plan: PlanId;
      planName: string;
      employees: number;
      billingPeriod: BillingPeriod;
      /** Amount charged per billing period (per month, or per year). */
      priceHuf: number;
      /** What this works out to per month (annual price / 12 when annual). */
      perMonthHuf: number;
      /**
       * Both billing options for the same plan and headcount, already
       * computed, so an assistant never has to do the maths. null on Free.
       */
      billingOptions: {
        monthly: { perMonthHuf: number; perYearHuf: number };
        annual: { perYearHuf: number; perMonthHuf: number };
        annualSavingsPerYearHuf: number;
      } | null;
      formula: string;
      included: FeatureId[];
      notIncluded: FeatureId[];
      limits: { maxOpenPositions: number; medicalCertificatesPerMonth: number; aiCredits: number };
      notes: string[];
    }
  | { ok: false; reason: string; contact: typeof CONTACT };

function formulaFor(plan: PlanDefinition, period: BillingPeriod): string {
  if (plan.baseFeeHuf === null || plan.perSeatFeeHuf === null) return 'Free, no card required.';
  const monthly = `${plan.baseFeeHuf.toLocaleString('en-US')} HUF + ${plan.perSeatFeeHuf.toLocaleString('en-US')} HUF per employee per month`;
  return period === 'month' ? monthly : `(${monthly}) x 12, minus ${Math.round(ANNUAL_DISCOUNT * 100)}% for annual billing`;
}

/**
 * Cheapest plan that covers the headcount and every needed feature. Pure:
 * no database, no Stripe. Prices only ever come from PLANS.
 */
export function quote(input: QuoteInput): Quote {
  const { employees, billingPeriod } = input;
  const needed = Array.from(new Set(input.neededFeatures ?? []));

  if (!Number.isInteger(employees) || employees < 1) {
    return { ok: false, reason: 'Employee count must be a whole number of at least 1.', contact: CONTACT };
  }
  if (employees > MAX_QUOTE_EMPLOYEES) {
    return { ok: false, reason: `For more than ${MAX_QUOTE_EMPLOYEES} employees, please contact us for a tailored offer.`, contact: CONTACT };
  }
  if (billingPeriod !== 'month' && billingPeriod !== 'year') {
    return { ok: false, reason: 'Billing period must be "month" or "year".', contact: CONTACT };
  }
  const unknown = needed.filter((f) => !(FEATURE_IDS as readonly string[]).includes(f));
  if (unknown.length) {
    return { ok: false, reason: `Unknown feature(s): ${unknown.join(', ')}. Valid features: ${FEATURE_IDS.join(', ')}.`, contact: CONTACT };
  }

  const candidates = PLAN_ORDER.map((id) => PLANS[id]).filter(
    (p) => headcountFits(p, employees) && needed.every((f) => p.features.includes(f))
  );

  if (!candidates.length) {
    const featurePlans = PLAN_ORDER.map((id) => PLANS[id]).filter((p) => needed.every((f) => p.features.includes(f)));
    const reasons = featurePlans.map((p) => {
      if (p.minEmployees !== null && employees < p.minEmployees) return `${p.name} has every requested feature but starts at ${p.minEmployees} employees.`;
      if (p.maxEmployees !== null && employees > p.maxEmployees) return `${p.name} has every requested feature but is limited to ${p.maxEmployees} employees.`;
      return `${p.name} does not fit.`;
    });
    return {
      ok: false,
      reason: `No self-serve plan fits ${employees} employees with these features. ${reasons.join(' ')} Please contact HRInno to discuss an option.`.trim(),
      contact: CONTACT,
    };
  }

  // Cheapest for this exact headcount and period; ties go to the plan with
  // more features (later in PLAN_ORDER).
  const best = candidates.reduce((a, b) =>
    planPriceHuf(b, employees, billingPeriod) <= planPriceHuf(a, employees, billingPeriod) ? b : a
  );

  const monthly = planPriceHuf(best, employees, 'month');
  const annual = planPriceHuf(best, employees, 'year');

  const notes: string[] = [];
  if (best.id === 'free') {
    notes.push('Free has no time limit and needs no card. Upgrade to Core or Growth at any time from inside the app.');
  } else {
    notes.push('The per-employee fee follows the number of active employees in the account, so the bill adjusts as the team changes.');
    notes.push('Paid modules unlock as soon as the first subscription payment succeeds. Payment happens inside HRInno, never through the assistant.');
  }

  return {
    ok: true,
    plan: best.id,
    planName: best.name,
    employees,
    billingPeriod,
    priceHuf: planPriceHuf(best, employees, billingPeriod),
    perMonthHuf: billingPeriod === 'month' ? monthly : Math.round(annual / 12),
    billingOptions:
      best.baseFeeHuf === null
        ? null
        : {
            monthly: { perMonthHuf: monthly, perYearHuf: monthly * 12 },
            annual: { perYearHuf: annual, perMonthHuf: Math.round(annual / 12) },
            annualSavingsPerYearHuf: monthly * 12 - annual,
          },
    formula: formulaFor(best, billingPeriod),
    included: [...best.features],
    notIncluded: FEATURE_IDS.filter((f) => !best.features.includes(f)),
    limits: {
      maxOpenPositions: best.maxOpenPositions,
      medicalCertificatesPerMonth: best.medicalCertificatesPerMonth,
      aiCredits: best.aiCredits,
    },
    notes,
  };
}
