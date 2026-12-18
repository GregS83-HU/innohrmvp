import { describe, it, expect } from 'vitest';
import { stepLabel } from '../../lib/recruitmentStepLabel';

const t = (key: string) => `[${key}]`;

describe('stepLabel', () => {
  it('translates the five stored English stage names, ignoring case and spaces', () => {
    expect(stepLabel('Rejected', t)).toBe('[trelloBoard.stage.rejected]');
    expect(stepLabel('ROUND 1 INTERVIEW', t)).toBe('[trelloBoard.stage.round1Interview]');
    expect(stepLabel(' Technical/Language Test ', t)).toBe('[trelloBoard.stage.technicalTest]');
    expect(stepLabel('Team Fit Interview', t)).toBe('[trelloBoard.stage.teamFitInterview]');
    expect(stepLabel('Sending Offer', t)).toBe('[trelloBoard.stage.sendingOffer]');
  });

  it('shows any other stage name as stored', () => {
    expect(stepLabel('Final call', t)).toBe('Final call');
  });

  it('has a translation for every stage in every language', async () => {
    for (const lang of ['hu', 'en', 'fr']) {
      const messages = (await import(`../../messages/${lang}.json`)).default;
      for (const key of ['rejected', 'round1Interview', 'technicalTest', 'teamFitInterview', 'sendingOffer']) {
        expect(messages.trelloBoard.stage[key], `${lang}.${key}`).toBeTruthy();
      }
    }
  });
});
