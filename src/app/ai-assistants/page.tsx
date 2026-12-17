// Public documentation for HRInno's AI-assistant connector (the MCP server
// at /api/mcp). This is the "documentation URL" given to AI connector
// directories. English only for now, like /signup.
import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT } from '../../config/pricing';

export const metadata: Metadata = {
  title: 'HRInno for AI assistants',
  description: 'Connect HRInno to Claude, ChatGPT or any MCP-compatible assistant to compare plans, get a price and open a Free account.',
};

const ENDPOINT = 'https://app.hrinno.hu/api/mcp';

const TOOLS = [
  {
    name: 'get_plans',
    title: 'List HRInno plans',
    text: 'Every plan (Free, Core, Growth) with its price formula in HUF, the employee range it is valid for, usage limits and included features.',
  },
  {
    name: 'get_quote',
    title: 'Quote an HRInno plan',
    text: 'The cheapest plan for a headcount, monthly or annual billing and the features a company needs, with the exact price per month and per year. If no self-serve plan fits, it explains why and gives contact details.',
  },
  {
    name: 'start_free_signup',
    title: 'Get a Free signup link',
    text: "A link to HRInno's signup page, pre-filled with the company name and first name. It creates nothing: the person enters their own email and password on HRInno's page.",
  },
];

const EXAMPLES = [
  'What does HRInno include, and how is it priced?',
  'How much would HRInno cost for 20 employees who need absence tracking, billed annually?',
  'Which HRInno plan do we need for 45 employees with performance reviews?',
  'Set up a Free HRInno account for Acme Kft.',
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-slate-900 mb-3">{title}</h2>
      <div className="text-slate-700 text-sm leading-relaxed space-y-3">{children}</div>
    </section>
  );
}

export default function AiAssistantsPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="max-w-3xl mx-auto bg-white rounded-xl border border-slate-100 p-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">HRInno for AI assistants</h1>
        <p className="text-slate-600 text-sm">
          Connect HRInno to Claude, ChatGPT or any assistant that supports the Model Context Protocol (MCP). Your
          assistant can then explain HRInno&apos;s plans, give you an exact price for your company and prepare a link to
          open a Free account.
        </p>

        <Section title="Connect">
          <p>
            Connector address: <code className="bg-slate-100 rounded px-1.5 py-0.5 text-slate-900">{ENDPOINT}</code>
            <br />
            No account, API key or sign-in is needed.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>Claude:</strong> Settings, Connectors, Add custom connector, then paste the address.
            </li>
            <li>
              <strong>ChatGPT:</strong> Settings, Apps &amp; Connectors, turn on Developer mode, create a connector and
              paste the address with no authentication.
            </li>
            <li>
              <strong>Other assistants:</strong> add a remote MCP server using Streamable HTTP and the address above.
            </li>
          </ul>
        </Section>

        <Section title="What it can do">
          <ul className="space-y-3">
            {TOOLS.map((t) => (
              <li key={t.name}>
                <span className="font-medium text-slate-900">{t.title}</span>{' '}
                <code className="text-xs text-slate-500">{t.name}</code>
                <br />
                {t.text}
              </li>
            ))}
          </ul>
          <p>All three are read-only. The connector cannot see, change or delete anything in any HRInno account.</p>
        </Section>

        <Section title="Things to ask">
          <ul className="list-disc pl-5 space-y-1">
            {EXAMPLES.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Section>

        <Section title="Your data">
          <p>
            The connector has no access to customer, employee or candidate data. It does not store what you ask. To
            prevent abuse, requests are counted per IP address for one minute, in memory only.
          </p>
          <p>
            A signup link contains the company name and first name you gave the assistant, so they appear in the
            link&apos;s address. Nothing is saved until you submit the signup form yourself. Your email address and
            password are never sent through the assistant. See the{' '}
            <Link href="/privacy" className="text-brand-600 underline">
              privacy notice
            </Link>
            .
          </p>
        </Section>

        <Section title="Limits">
          <ul className="list-disc pl-5 space-y-1">
            <li>Prices are in HUF. Paid plans are bought from inside the HRInno app, not through an assistant.</li>
            <li>The connector covers plans, prices and Free signup only. It does not access an existing account.</li>
            <li>Up to 60 requests per minute from one address.</li>
          </ul>
        </Section>

        <Section title="Support">
          <p>
            Questions or problems:{' '}
            <a href={`mailto:${CONTACT.email}`} className="text-brand-600 underline">
              {CONTACT.email}
            </a>
            . Plans and prices are also on the{' '}
            <Link href="/pricing" className="text-brand-600 underline">
              pricing page
            </Link>
            .
          </p>
        </Section>
      </div>
    </main>
  );
}
