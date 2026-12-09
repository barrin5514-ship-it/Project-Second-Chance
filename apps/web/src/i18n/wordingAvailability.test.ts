/**
 * Owner-approved wording of 2026-12-09: "Find Legal Help" replaces "Find
 * qualified human support", and the idle state of live Myra is described as
 * available instead of "Not connected". The idle status must stay accurate:
 * nothing is listening and nothing is sent until the person presses Start.
 */
import { describe, expect, it } from 'vitest';
import { LEGAL_SUPPORT_COPY } from '../dashboard/legalSupportCopy';
import { en } from './messages/en';
import { es } from './messages/es';

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => strings(item, out));
  else if (value !== null && typeof value === 'object') Object.values(value).forEach((item) => strings(item, out));
  return out;
}

describe('Find Legal Help wording', () => {
  it('replaces the old heading in every language and in the legal support page copy', () => {
    const english = strings(en);
    const spanish = strings(es);
    expect(english).toContain('Find Legal Help');
    expect(english).not.toContain('Find qualified human support');
    expect(spanish).toContain('Encuentre ayuda legal');
    expect(spanish).not.toContain('Encuentre apoyo humano calificado');
    expect(LEGAL_SUPPORT_COPY.en.heading).toBe('Find Legal Help');
    expect(LEGAL_SUPPORT_COPY.es.heading).toBe('Encuentre ayuda legal');
  });
});

describe('live Myra availability wording', () => {
  it('says Myra is ready, and that nothing listens before Start, instead of "Not connected"', () => {
    expect(en.companion.notConnected).toBe('Ready when you are');
    expect(en.live.statusIdle).toBe('Ready when you are. Nothing is listening until you press Start.');
    expect(en.live.placeholderIdle).toBe('Live Myra is ready when you are');
    expect(es.companion.notConnected).toBe('Lista cuando usted quiera');
    expect(es.live.statusIdle).toBe('Lista cuando usted quiera. Nada escucha hasta que pulse Iniciar.');
    expect(es.live.placeholderIdle).toBe('Myra en vivo está lista cuando usted quiera');
  });
});
