/**
 * MYRA-L1 A7: the browser-test legal fixtures must stay out of the normal
 * server and remain fictional.
 */
import { describe, expect, it } from 'vitest';
import {
  createE2EClaimSupportEvaluator,
  E2E_LEGAL_SOURCES,
  e2eLegalFixturesEnabled,
} from './e2eLegalFixtures';
import { SYNTHETIC_LEGAL_SOURCES } from './syntheticCorpus';

const ISOLATED = { PSC_E2E_LEGAL_FIXTURES: '1', PSC_E2E_NO_KEY: '1', PSC_RUNTIME_DIR: 'isolated-runtime' };

describe('E2E legal fixtures gate (A7)', () => {
  it('is enabled only in the isolated, no-key browser-test mode', () => {
    expect(e2eLegalFixturesEnabled(ISOLATED)).toBe(true);
  });

  it.each([
    ['no variables at all', {}],
    ['the fixture flag alone', { PSC_E2E_LEGAL_FIXTURES: '1' }],
    ['without the no-key mode', { ...ISOLATED, PSC_E2E_NO_KEY: undefined }],
    ['without an isolated runtime', { ...ISOLATED, PSC_RUNTIME_DIR: undefined }],
    ['with an empty runtime path', { ...ISOLATED, PSC_RUNTIME_DIR: '' }],
    ['with a non-exact flag', { ...ISOLATED, PSC_E2E_LEGAL_FIXTURES: 'true' }],
    ['with a non-exact no-key value', { ...ISOLATED, PSC_E2E_NO_KEY: 'yes' }],
  ])('is disabled %s', (_label, env) => {
    expect(e2eLegalFixturesEnabled(env as NodeJS.ProcessEnv)).toBe(false);
  });
});

describe('E2E legal fixtures content (A7)', () => {
  it('only adds sources to the base synthetic corpus and changes none of it', () => {
    expect(E2E_LEGAL_SOURCES.slice(0, SYNTHETIC_LEGAL_SOURCES.length)).toEqual(SYNTHETIC_LEGAL_SOURCES);
    expect(E2E_LEGAL_SOURCES.length).toBeGreaterThan(SYNTHETIC_LEGAL_SOURCES.length);
  });

  it('is synthetic, reviewed and points nowhere real', () => {
    for (const source of E2E_LEGAL_SOURCES) {
      expect(source.synthetic).toBe(true);
      expect(source.reviewStatus).toBe('reviewed');
      expect(new URL(source.officialUrl).hostname.endsWith('.invalid')).toBe(true);
    }
  });

  it('builds a claim evaluator that validates every fixture mapping', () => {
    expect(() => createE2EClaimSupportEvaluator()).not.toThrow();
  });
});
