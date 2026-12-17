// Deterministic fallback for the candidate contact fields the CV analysis
// asks the AI to extract. When the model leaves them out, the candidate shows
// up on the recruitment board as "—" with no e-mail, even though both are
// plainly in the CV. These regexes only fill fields the AI left empty; they
// never override what the AI returned.

export type CandidateContact = {
  candidat_firstname?: string | null;
  candidat_lastname?: string | null;
  candidat_email?: string | null;
  candidat_phone?: string | null;
};

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
// International or Hungarian-style numbers: +36 30 555 0101, 06-30/555-0101, (30) 555 0101
const PHONE_RE = /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{1,3}\)?[\s/-]?)\d{3}[\s-]?\d{3,4}/;
// A name line: 2-4 capitalised words (accents allowed), optionally followed by
// " - Title" or " | Title".
const NAME_LINE_RE = /^\s*((?:\p{Lu}[\p{L}'.-]+)(?:\s+\p{Lu}[\p{L}'.-]+){1,3})\s*(?:[-–|,].*)?$/u;

function blank(v: string | null | undefined): boolean {
  return v === null || v === undefined || v.trim() === '' || v.trim().toLowerCase() === 'null';
}

export function fillMissingContact<T extends CandidateContact>(ai: T, cvText: string): T {
  const out = { ...ai };
  const text = cvText ?? '';

  if (blank(out.candidat_email)) {
    out.candidat_email = text.match(EMAIL_RE)?.[0] ?? null;
  }
  if (blank(out.candidat_phone)) {
    out.candidat_phone = text.match(PHONE_RE)?.[0]?.trim() ?? null;
  }
  if (blank(out.candidat_firstname) && blank(out.candidat_lastname)) {
    const firstLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 5);
    for (const line of firstLines) {
      if (EMAIL_RE.test(line)) continue;
      const m = line.match(NAME_LINE_RE);
      if (m) {
        const parts = m[1].split(/\s+/);
        // Keep the words in the order written on the CV (Hungarian CVs put the
        // family name first), so "firstname lastname" shows the name as written.
        out.candidat_firstname = parts[0];
        out.candidat_lastname = parts.slice(1).join(' ');
        break;
      }
    }
  }
  return out;
}
