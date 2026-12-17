// HRInno's public MCP server: lets an AI assistant (Claude, ChatGPT, any
// MCP client) explain the plans, quote a price and hand a person a
// pre-filled Free signup link.
//
// Every tool is read-only and pure: no database, no Stripe, no email, no
// customer, employee or candidate data. It only reads the public price list
// in src/config/pricing.ts. test/guards/mcp-no-data-access.test.ts enforces
// that this file and its helpers never import a data client.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  CONTACT,
  FEATURE_IDS,
  FEATURE_LABELS,
  PLANS,
  PLAN_ORDER,
  planPriceHuf,
  quote,
} from '../../src/config/pricing';
import { ANNUAL_DISCOUNT } from '../../src/config/onboarding';
import { buildFreeSignupUrl } from './signupLink';

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const INSTRUCTIONS = `HRInno is an HR platform for small and mid-sized companies in Hungary: AI-assisted recruitment plus time & attendance, absences, medical certificates, performance management and an AI wellbeing chatbot. Prices are in HUF.

Use get_plans to explain what each plan includes, get_quote to price a specific company, and start_free_signup to give the person a link to open a Free account.
Rules: never invent prices or features - only use what these tools return. Never ask the person for a password; they choose it themselves on HRInno's page. Do not claim an account was created: the person creates it by submitting the signup form. Paid plans are bought later from inside the HRInno app, not through you.`;

function json(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

export function plansPayload() {
  return {
    currency: 'HUF',
    annualDiscountPercent: Math.round(ANNUAL_DISCOUNT * 100),
    plans: PLAN_ORDER.map((id) => {
      const p = PLANS[id];
      return {
        id: p.id,
        name: p.name,
        price:
          p.baseFeeHuf === null
            ? { monthlyHuf: 0, description: 'Free, no card required, no time limit.' }
            : {
                baseFeeMonthlyHuf: p.baseFeeHuf,
                perEmployeeMonthlyHuf: p.perSeatFeeHuf,
                formula: `${p.baseFeeHuf} + ${p.perSeatFeeHuf} x employees per month; annual = monthly x 12 minus ${Math.round(ANNUAL_DISCOUNT * 100)}%`,
                exampleMonthlyHufAt: Object.fromEntries(
                  [p.minEmployees ?? 10, p.maxEmployees ?? 50].map((n) => [n, planPriceHuf(p, n, 'month')])
                ),
              },
        employees: { min: p.minEmployees, max: p.maxEmployees },
        limits: {
          maxOpenJobPositions: p.maxOpenPositions,
          medicalCertificatesPerMonth: p.id === 'free' ? 0 : p.medicalCertificatesPerMonth,
          aiCredits: p.aiCredits,
        },
        features: p.features.map((f) => ({ id: f, label: FEATURE_LABELS[f] })),
      };
    }),
    notes: [
      'Core is for companies with up to 30 employees; Growth is for 31 or more.',
      'Paid modules (time & attendance, absences, medical certificates, performance, wellbeing chatbot) unlock once the first subscription payment succeeds inside the app.',
      'Downgrading never deletes existing data.',
      'An optional paid assisted onboarding call is available; setup is otherwise fully self-serve.',
    ],
    contact: CONTACT,
  };
}

export function createHrinnoMcpServer(opts: { origin: string }): McpServer {
  const server = new McpServer(
    { name: 'hrinno', title: 'HRInno', version: '1.0.0' },
    { instructions: INSTRUCTIONS }
  );

  server.registerTool(
    'get_plans',
    {
      title: 'List HRInno plans',
      description:
        'Returns every HRInno plan (Free, Core, Growth) with its price formula in HUF, the employee range it is valid for, usage limits and included features. Call this before describing or comparing plans.',
      annotations: { title: 'List HRInno plans', ...READ_ONLY },
    },
    async () => json(plansPayload())
  );

  server.registerTool(
    'get_quote',
    {
      title: 'Quote an HRInno plan',
      description:
        'Finds the cheapest HRInno plan that covers a company\'s headcount and the features it needs, and returns the exact price in HUF for the chosen billing period plus what is and is not included. If no self-serve plan fits, explains why and gives the contact details. Never estimate a price yourself; use this.',
      inputSchema: {
        employees: z.number().describe('Number of employees who will use HRInno (whole number, at least 1).'),
        billing_period: z.enum(['month', 'year']).describe('"month" for monthly billing, "year" for annual billing (15% off).'),
        needed_features: z
          .array(z.enum(FEATURE_IDS))
          .optional()
          .describe(`Features the company needs. Any of: ${FEATURE_IDS.join(', ')}. Leave empty if unsure.`),
      },
      annotations: { title: 'Quote an HRInno plan', ...READ_ONLY },
    },
    async ({ employees, billing_period, needed_features }) => {
      // A "no plan fits" answer is a valid result for the assistant to
      // relay, not a tool failure, so it is returned as normal content.
      return json(quote({ employees, billingPeriod: billing_period, neededFeatures: needed_features }));
    }
  );

  server.registerTool(
    'start_free_signup',
    {
      title: 'Get a Free signup link',
      description:
        'Returns a link to HRInno\'s signup page, pre-filled with the company name and (optionally) the person\'s first name, to open a Free account. It creates nothing: the person opens the link, enters their work email, chooses their own password and submits the form. Do not pass email addresses or passwords.',
      inputSchema: {
        company_name: z.string().describe('The company\'s name, 2 to 120 characters.'),
        first_name: z.string().optional().describe('The person\'s first name, optional.'),
      },
      annotations: { title: 'Get a Free signup link', ...READ_ONLY },
    },
    async ({ company_name, first_name }) => {
      const result = buildFreeSignupUrl(opts.origin, { companyName: company_name, firstName: first_name });
      if (!result.ok) return { ...json({ ok: false, error: result.error }), isError: true };
      return json({
        ok: true,
        signupUrl: result.url,
        plan: 'Free',
        whatHappensNext: [
          'Give this link to the person and ask them to open it.',
          'They check the pre-filled details, add their last name and work email, and choose a password on HRInno\'s page.',
          'After submitting, they are signed in and can post jobs right away. Paid modules can be added later from inside the app.',
        ],
        accountCreated: false,
      });
    }
  );

  return server;
}
