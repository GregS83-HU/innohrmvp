# Listing HRInno's AI-assistant connector

Copy-ready answers for the connector directories. The connector is the
public MCP server at `https://app.hrinno.hu/api/mcp`: three read-only tools,
no sign-in, no access to account data.

Requirements checked on 2026-12-17 against:
- Anthropic: https://claude.com/docs/connectors/building/submission and
  https://claude.com/docs/connectors/building/review-criteria
- OpenAI: https://developers.openai.com/apps-sdk/deploy/submission and
  https://developers.openai.com/apps-sdk/app-submission-guidelines

---

## 1. Claude Connectors Directory

**Who submits:** you, from a paid Claude account (Pro, Max, Ultra, Team or
Enterprise; on Team or Enterprise, an Owner). The listing belongs to the
organization you submit from.

**Where:** https://claude.ai/directory/manage → Submit new → MCP connector.

### Portal answers

| Field | Value |
|---|---|
| Server URL | `https://app.hrinno.hu/api/mcp` |
| Server name (≤100) | HRInno |
| One-liner (≤200) | Compare HRInno's HR software plans, get an exact price for your company in HUF, and get a link to open a Free account. |
| Categories | Business / HR, Productivity (pick the closest the portal offers) |
| Documentation URL | `https://app.hrinno.hu/ai-assistants` |
| Privacy policy URL | `https://app.hrinno.hu/privacy` |
| Support contact | info@hrinno.hu |
| Icon | `public/hrinno-icon-512.png` (also served at `https://app.hrinno.hu/hrinno-icon-512.png`) |
| URL slug (permanent) | `hrinno` |
| Reads or writes | Reads only |
| What users need before connecting | Nothing. No HRInno account, API key or sign-in. |
| Authentication | No sign-in |
| Data handling | Our own first-party service. No personal health data. No sponsored content. |
| Company | HRInno, https://www.hrinno.hu |

**Description (≤2000):**

> HRInno is an HR platform for small and mid-sized companies in Hungary. It combines AI-assisted recruitment (job postings, applicant pipeline, AI CV scoring, AI interviews) with time and attendance, absence management, medical certificate records, performance management and an employee wellbeing chatbot.
>
> This connector lets Claude answer questions about HRInno's plans accurately:
> - List plans: Free, Core and Growth, with the price formula in HUF, the employee range each plan covers, usage limits and included features.
> - Quote a plan: the cheapest plan for a given headcount, billing period (monthly or annual) and set of needed features, with the exact price per month and per year. When no self-serve plan fits, it explains why and gives contact details.
> - Get a Free signup link: a link to HRInno's signup page, pre-filled with the company name and first name. It creates nothing; the person enters their own email and password and submits the form themselves.
>
> All tools are read-only. The connector has no access to any HRInno account, customer, employee or candidate data, and it does not store questions or answers.

**Use cases:**
1. "How much would HRInno cost for 20 employees who need absence tracking, billed annually?"
2. "Which HRInno plan do we need for 45 employees with performance reviews?"
3. "Set up a Free HRInno account for Acme Kft."

### Before you press Submit

- [ ] Run all three tools yourself in Claude with the custom connector (the
      portal asks you to confirm this). `get_quote` and
      `start_free_signup` were already checked on 2026-12-17; also run
      `get_plans`.
- [ ] Read and accept the seven policy acknowledgments yourself.
- [ ] Optional, later: "Help and appeals" → "Request verified" (needs a
      proven domain).

---

## 2. ChatGPT (OpenAI plugin directory)

**Not ready to submit. OpenAI's current rules conflict with what this
connector does.** The rules quoted below come from the guidelines page above:

- "Plugins must not display subscription plans, initiate new subscriptions, or promote upgrades."
- "Do not advertise pricing, subscriptions, free trials, discounts, or promotions" (subtitles and descriptions).
- "Plugins must not serve advertisements and must not exist primarily as an advertising vehicle."
- "Selling digital products or services, including subscriptions ... is not allowed."

`get_plans` and `get_quote` show subscription plans and their prices, and
`start_free_signup` starts a new account. Submitting as-is is likely to be
rejected. Reviewers may also judge it a marketing channel.

The connector still works in ChatGPT today for anyone who adds it in
Developer mode. It just can't be listed in the directory.

**If HRInno wants a listing later**, it needs a ChatGPT plugin that does
real work inside an existing account (for example, an admin checking
absences or open positions after signing in with OAuth). That is a
different product with its own data-access and security work.

Practical requirements, for whenever that happens:
- Organization verification on platform.openai.com, done by an
  organization owner.
- Upload a ZIP to https://platform.openai.com/plugins with `plugin.json`,
  `mcp.json` (`auth.type: "none"` or OAuth) and a logo.
- Website, support, privacy policy and terms URLs. The terms live at
  https://www.hrinno.hu/terms.
- A demo video, 5 positive test cases and 3 negative test cases.
- Domain verification token at
  `https://app.hrinno.hu/.well-known/openai-apps-challenge`.
