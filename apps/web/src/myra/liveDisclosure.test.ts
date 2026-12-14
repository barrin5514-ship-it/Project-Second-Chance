/** The live-call disclosure must not name a plan or an outdated time limit. */
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

describe('live call disclosure', () => {
  it('keeps the provider, microphone and no-advice facts without an outdated 4:30 limit', () => {
    expect(en.live.disclosure).toMatch(/Anam|face and voice/i);
    expect(en.live.disclosure).toMatch(/microphone/i);
    expect(en.live.disclosure).toMatch(/not legal advice/i);
    expect(es.live.disclosure).toMatch(/micrófono/i);
    expect(`${en.live.disclosure} ${es.live.disclosure}`).not.toMatch(/4:30|4 minutos y 30|ends each session|termina cada sesión/i);
  });

  it('does not suggest the avatar service or a spending control enforces the limit', () => {
    expect(`${en.live.disclosure} ${es.live.disclosure}`).not.toMatch(
      /capped|guarantee|free|gratuit|tiene un límite|garantiza/i,
    );
  });
});
