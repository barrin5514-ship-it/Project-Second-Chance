/**
 * Package B (owner approved 2026-12-07). The server's topic directory says
 * exactly what the web referrals say, so a saved page reads the same as the one
 * the person chose. It stays out of the legal retrieval corpus.
 */
import { describe, expect, it } from 'vitest';
import { REFERRAL_PAGES } from '@web/legal/topicReferrals';
import { AUTHORITATIVE_LEGAL_SOURCES } from './authoritativeCorpus';
import { SUPPORT_DIRECTORY } from './supportDirectory';
import { TOPIC_DIRECTORY } from './topicDirectory';

describe('legal topic directory', () => {
  it('copies every referral page, in order', () => {
    expect(REFERRAL_PAGES.length).toBeGreaterThan(0);
    expect(TOPIC_DIRECTORY).toEqual(
      REFERRAL_PAGES.map((page) => ({
        sourceId: page.sourceId,
        authority: page.en.official,
        authorityEs: page.es.official,
        title: page.en.title,
        titleEs: page.es.title,
        officialUrl: page.en.url,
        ...(page.es.url === page.en.url ? {} : { officialUrlEs: page.es.url }),
        jurisdiction: page.jurisdiction,
        summaryEn: page.en.description,
        summaryEs: page.es.description,
        bestForEn: page.en.bestFor,
        bestForEs: page.es.bestFor,
        limitationsEn: page.en.limitation,
        limitationsEs: page.es.limitation,
      })),
    );
  });

  it('shares no id with the other catalogs', () => {
    const others = [...AUTHORITATIVE_LEGAL_SOURCES, ...SUPPORT_DIRECTORY].map((source) => source.sourceId);
    for (const entry of TOPIC_DIRECTORY) expect(others).not.toContain(entry.sourceId);
  });
});
