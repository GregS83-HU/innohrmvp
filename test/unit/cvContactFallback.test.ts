import { describe, it, expect } from 'vitest';
import { fillMissingContact } from '../../lib/cvContactFallback';

const cv = `Teszt Elek - Product Manager
Email: teszt.elek@example.com   Phone: +36 30 555 0101

SUMMARY
6 years of product management in B2B SaaS.`;

describe('fillMissingContact', () => {
  it('fills name, e-mail and phone from the CV when the AI left them empty', () => {
    const out = fillMissingContact({ candidat_firstname: null, candidat_lastname: '', candidat_email: 'null', candidat_phone: undefined }, cv);
    expect(out.candidat_firstname).toBe('Teszt');
    expect(out.candidat_lastname).toBe('Elek');
    expect(out.candidat_email).toBe('teszt.elek@example.com');
    expect(out.candidat_phone).toBe('+36 30 555 0101');
  });

  it('never overrides what the AI returned', () => {
    const ai = { candidat_firstname: 'Anna', candidat_lastname: 'Kovács', candidat_email: 'anna@example.com', candidat_phone: '+36 1 234 5678' };
    expect(fillMissingContact(ai, cv)).toEqual(ai);
  });

  it('leaves fields empty when the CV has nothing usable', () => {
    const out = fillMissingContact({}, 'experience summary only\nno contact here');
    expect(out.candidat_email).toBeNull();
    expect(out.candidat_firstname).toBeUndefined();
  });

  it('handles accented names', () => {
    const out = fillMissingContact({}, 'Szabó Éva Júlia\nszabo.eva@example.com');
    expect(out.candidat_firstname).toBe('Szabó');
    expect(out.candidat_lastname).toBe('Éva Júlia');
  });
});
