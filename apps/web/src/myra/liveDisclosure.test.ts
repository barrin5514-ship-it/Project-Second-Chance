/** The live-call disclosure must not name a plan the account is no longer on. */
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

describe('live call disclosure', () => {
  it('states the session limit without naming a free plan', () => {
    expect(en.live.disclosure).toContain('This page ends each session after 4:30, using a timer in your browser.');
    expect(es.live.disclosure).toContain('Esta página termina cada sesión a los 4:30, con un temporizador de su navegador.');
    expect(`${en.live.disclosure} ${es.live.disclosure}`).not.toMatch(/free|gratuit/i);
  });

  it('does not suggest the avatar service or a spending control enforces the limit', () => {
    expect(en.live.disclosure).not.toMatch(/capped|guarantee/i);
    expect(es.live.disclosure).not.toMatch(/tiene un límite|garantiza/i);
  });
});
