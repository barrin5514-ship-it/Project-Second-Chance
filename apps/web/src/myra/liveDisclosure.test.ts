/** The live-call disclosure must not name a plan the account is no longer on. */
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

describe('live call disclosure', () => {
  it('states the session length once, in the details, without naming a free plan', () => {
    expect(en.live.detailsSession).toBe('Each live conversation lasts up to 4 minutes 30 seconds.');
    expect(es.live.detailsSession).toBe('Cada conversación en vivo dura hasta 4 minutos y 30 segundos.');
    expect(`${en.live.detailsSession} ${es.live.detailsSession}`).not.toMatch(/free|gratuit/i);
  });

  it('does not suggest the avatar service or a spending control enforces the limit', () => {
    expect(en.live.detailsSession).not.toMatch(/capped|guarantee/i);
    expect(es.live.detailsSession).not.toMatch(/tiene un límite|garantiza/i);
  });
});
