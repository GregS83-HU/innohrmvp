// Builds the pre-filled Free-plan signup link an AI assistant hands to a
// person. Creates nothing: the person reviews the form, types their own
// work email and chooses their own password on /signup.
//
// Only the company name and first name go in the URL. Email and last name
// are deliberately left out so personal contact data never ends up in
// links, browser history or server logs.

export const SIGNUP_SOURCE_AI = 'ai_assistant';

const COMPANY_MIN = 2;
const COMPANY_MAX = 120;
const FIRST_NAME_MAX = 60;

export type SignupLinkInput = { companyName: string; firstName?: string };
export type SignupLinkResult = { ok: true; url: string } | { ok: false; error: string };

// Collapses whitespace and drops control characters, so a value can't
// smuggle line breaks or invisible characters into the form.
function clean(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function buildFreeSignupUrl(origin: string, input: SignupLinkInput): SignupLinkResult {
  const company = clean(input.companyName ?? '');
  const first = clean(input.firstName ?? '');

  if (company.length < COMPANY_MIN || company.length > COMPANY_MAX) {
    return { ok: false, error: `Company name must be between ${COMPANY_MIN} and ${COMPANY_MAX} characters.` };
  }
  if (first.length > FIRST_NAME_MAX) {
    return { ok: false, error: `First name must be at most ${FIRST_NAME_MAX} characters.` };
  }
  if (first.includes('@') || company.includes('@')) {
    return { ok: false, error: 'Do not pass email addresses. The person types their email on the signup page.' };
  }

  const url = new URL('/signup', origin);
  url.searchParams.set('company', company);
  if (first) url.searchParams.set('first_name', first);
  url.searchParams.set('source', SIGNUP_SOURCE_AI);
  return { ok: true, url: url.toString() };
}

/** Reads the pre-fill values back on /signup, applying the same limits. */
export function readSignupPrefill(params: URLSearchParams): { companyName: string; firstName: string; fromAssistant: boolean } {
  const company = clean(params.get('company') ?? '').slice(0, COMPANY_MAX);
  const first = clean(params.get('first_name') ?? '').slice(0, FIRST_NAME_MAX);
  return {
    companyName: company.includes('@') ? '' : company,
    firstName: first.includes('@') ? '' : first,
    fromAssistant: params.get('source') === SIGNUP_SOURCE_AI,
  };
}
