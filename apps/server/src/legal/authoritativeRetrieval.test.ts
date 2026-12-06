import { describe, expect, it } from 'vitest';
import { assertAuthoritativeCatalog } from './authoritativeCorpus';
import { AuthoritativeLegalService } from './authoritativeRetrieval';

describe('authoritative legal catalog', () => {
  it('covers the six approved scenarios with real https sources and no placeholders', () => {
    expect(() => assertAuthoritativeCatalog()).not.toThrow();
  });
});

describe('authoritative legal retrieval', () => {
  const service = new AuthoritativeLegalService();

  const cases: Array<[string, RegExp]> = [
    ['I lost my job and need help with employment', /department of labor/i],
    ['I received a court notice about a hearing date', /georgia courts/i],
    ['How do I expunge my old record in Nebraska?', /nebraska judicial branch/i],
    ['I am leaving prison and need reentry help', /community supervision/i],
    ['I am facing eviction and need rental help', /housing/i],
    ['I have a probation officer and must report', /community supervision/i],
  ];

  it.each(cases)('returns an authoritative source for "%s"', (query, authority) => {
    const result = service.search({ query, lang: 'en' });
    expect(result.status).toBe('ok');
    expect(result.matches.length).toBeGreaterThan(0);
    const match = result.matches[0]!;
    expect(match.authority).toMatch(authority);
    expect(match.officialUrl).toMatch(/^https:\/\//);
    expect(match.officialUrl).not.toMatch(/example\./);
    expect(match.origin).toBe('authoritative');
    expect(match.synthetic).toBe(false);
    expect(match.summary).not.toMatch(/demostración sintética|synthetic demonstration/i);
  });

  it('returns the Spanish summary and restrictions for a Spanish query', () => {
    const result = service.search({ query: 'necesito ayuda con el desalojo', lang: 'es' });
    expect(result.status).toBe('ok');
    const match = result.matches[0]!;
    expect(match.summary).toMatch(/vivienda|alquiler|asistencia/i);
    expect(match.limitations).toMatch(/no asesoría legal/i);
  });

  it('abstains instead of inventing a source when nothing matches', () => {
    const result = service.search({ query: 'quantum flux capacitor zoning', lang: 'en' });
    expect(result.status).toBe('insufficient');
    expect(result.matches).toHaveLength(0);
    expect(result.disclaimer).toMatch(/not legal advice/i);
  });

  it('honours the jurisdiction filter', () => {
    const result = service.search({ query: 'housing rental assistance', lang: 'en', jurisdiction: 'GA' });
    expect(result.matches.every((match) => match.jurisdiction === 'GA')).toBe(true);
  });

  it('honours the result limit and never returns duplicates', () => {
    const result = service.search({ query: 'housing rental eviction assistance record', lang: 'en', limit: 2 });
    expect(result.matches.length).toBeLessThanOrEqual(2);
    const ids = result.matches.map((match) => match.sourceId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
