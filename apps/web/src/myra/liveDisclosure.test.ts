/** The live-call disclosure must not name a plan the account is no longer on. */
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

describe('live call disclosure', () => {
  it('states the session limit without naming a free plan', () => {
    expect(en.live.disclosure).toContain('Each session is capped at 2:30.');
    expect(es.live.disclosure).toContain('Cada sesión tiene un límite de 2:30.');
    expect(`${en.live.disclosure} ${es.live.disclosure}`).not.toMatch(/free|gratuit/i);
  });
});
