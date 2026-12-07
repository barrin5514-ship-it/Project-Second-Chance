/**
 * The server-side Legal Support Center directory must say exactly what the web
 * Legal Support Center copy says. Wording and URLs are copied, never re-authored,
 * so this test fails if either side drifts.
 */
import { describe, expect, it } from 'vitest';
import { LEGAL_SUPPORT_COPY, type SupportResource } from '@web/dashboard/legalSupportCopy';
import { AUTHORITATIVE_LEGAL_SOURCES } from './authoritativeCorpus';
import { SUPPORT_DIRECTORY } from './supportDirectory';

const EXPECTED_IDS = [
  'dir-lsc',
  'dir-lawhelp',
  'dir-usagov',
  'dir-fla',
  'dir-referral',
  'dir-nlada',
  'dir-ftc',
  'dir-eeoc',
  'dir-cfpb',
  'dir-cleanslate',
] as const;

describe('Legal Support Center directory catalog', () => {
  it('copies every organization and page from the web Legal Support Center copy, in order', () => {
    expect(SUPPORT_DIRECTORY.map((entry) => entry.sourceId)).toEqual([...EXPECTED_IDS]);

    const en: readonly SupportResource[] = [
      ...LEGAL_SUPPORT_COPY.en.directories,
      ...LEGAL_SUPPORT_COPY.en.records,
    ];
    const es: readonly SupportResource[] = [
      ...LEGAL_SUPPORT_COPY.es.directories,
      ...LEGAL_SUPPORT_COPY.es.records,
    ];
    expect(en).toHaveLength(EXPECTED_IDS.length);
    expect(es).toHaveLength(EXPECTED_IDS.length);

    SUPPORT_DIRECTORY.forEach((entry, index) => {
      const enCopy = en[index]!;
      const esCopy = es[index]!;
      expect({
        sourceId: entry.sourceId,
        authority: entry.authority,
        authorityEs: entry.authorityEs,
        title: entry.title,
        titleEs: entry.titleEs,
        officialUrl: entry.officialUrl,
        officialUrlEs: entry.officialUrlEs,
        jurisdiction: entry.jurisdiction,
        summaryEn: entry.summaryEn,
        summaryEs: entry.summaryEs,
        bestForEn: entry.bestForEn,
        bestForEs: entry.bestForEs,
        limitationsEn: entry.limitationsEn,
        limitationsEs: entry.limitationsEs,
      }).toEqual({
        sourceId: EXPECTED_IDS[index],
        authority: enCopy.official,
        authorityEs: esCopy.official,
        title: enCopy.title,
        titleEs: esCopy.title,
        officialUrl: enCopy.url,
        officialUrlEs: esCopy.url === enCopy.url ? undefined : esCopy.url,
        jurisdiction: 'US',
        summaryEn: enCopy.description,
        summaryEs: esCopy.description,
        bestForEn: enCopy.bestFor,
        bestForEs: esCopy.bestFor,
        limitationsEn: enCopy.limitation,
        limitationsEs: esCopy.limitation,
      });
    });
  });

  it('keeps the directory entries out of the authoritative retrieval corpus', () => {
    const corpusIds = AUTHORITATIVE_LEGAL_SOURCES.map((source) => source.sourceId);
    expect(corpusIds).toEqual([
      'off-ga-dol',
      'off-ga-courts',
      'off-ne-courts',
      'off-ga-dcs',
      'off-hud-rental',
      'off-ga-dca',
    ]);
    for (const id of EXPECTED_IDS) {
      expect(corpusIds).not.toContain(id);
    }
  });
});
