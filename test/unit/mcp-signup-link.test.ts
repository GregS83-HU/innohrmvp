import { describe, it, expect } from 'vitest';
import { buildFreeSignupUrl, readSignupPrefill } from '../../lib/mcp/signupLink';

const ORIGIN = 'https://app.hrinno.hu';

describe('buildFreeSignupUrl', () => {
  it('builds a /signup link on our own origin with company, first name and source', () => {
    const r = buildFreeSignupUrl(ORIGIN, { companyName: 'Acme Kft.', firstName: 'Ada' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const u = new URL(r.url);
    expect(u.origin).toBe(ORIGIN);
    expect(u.pathname).toBe('/signup');
    expect(u.searchParams.get('company')).toBe('Acme Kft.');
    expect(u.searchParams.get('first_name')).toBe('Ada');
    expect(u.searchParams.get('source')).toBe('ai_assistant');
  });

  it('never puts an email or password in the link', () => {
    const r = buildFreeSignupUrl(ORIGIN, { companyName: 'Acme', firstName: 'Ada' });
    if (!r.ok) throw new Error(r.error);
    expect(r.url).not.toMatch(/email|password/i);
  });

  it('rejects email addresses in any field', () => {
    expect(buildFreeSignupUrl(ORIGIN, { companyName: 'ada@acme.test' }).ok).toBe(false);
    expect(buildFreeSignupUrl(ORIGIN, { companyName: 'Acme', firstName: 'ada@acme.test' }).ok).toBe(false);
  });

  it('rejects too short or too long values', () => {
    expect(buildFreeSignupUrl(ORIGIN, { companyName: ' ' }).ok).toBe(false);
    expect(buildFreeSignupUrl(ORIGIN, { companyName: 'x'.repeat(121) }).ok).toBe(false);
    expect(buildFreeSignupUrl(ORIGIN, { companyName: 'Acme', firstName: 'x'.repeat(61) }).ok).toBe(false);
  });

  it('strips control characters and collapses whitespace', () => {
    const r = buildFreeSignupUrl(ORIGIN, { companyName: 'Acme\n\u0000  Kft.' });
    if (!r.ok) throw new Error(r.error);
    expect(new URL(r.url).searchParams.get('company')).toBe('Acme Kft.');
  });

  it('cannot be pointed at another site through the company name', () => {
    const r = buildFreeSignupUrl(ORIGIN, { companyName: '//evil.example/x' });
    if (!r.ok) throw new Error(r.error);
    expect(new URL(r.url).origin).toBe(ORIGIN);
  });
});

describe('readSignupPrefill', () => {
  it('reads values back and flags assistant traffic', () => {
    const p = readSignupPrefill(new URLSearchParams('company=Acme%20Kft.&first_name=Ada&source=ai_assistant'));
    expect(p).toEqual({ companyName: 'Acme Kft.', firstName: 'Ada', fromAssistant: true });
  });

  it('ignores emails and caps length for hand-edited links', () => {
    const p = readSignupPrefill(new URLSearchParams(`company=${'x'.repeat(300)}&first_name=a@b.c`));
    expect(p.companyName.length).toBe(120);
    expect(p.firstName).toBe('');
    expect(p.fromAssistant).toBe(false);
  });
});
