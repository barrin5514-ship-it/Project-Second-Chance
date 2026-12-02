import { describe, expect, it } from 'vitest';
import { composeMyraGuidance } from './myraGuidance';
import type { MyraContext } from './myraContext';
import type { MyraLegalResult } from './myraLegal';

const context: MyraContext = {
  caseId: 'case_AAAAAAAAAAAAAAAAAAAAAA',
  truncated: false,
  entries: [
    {
      documentId: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
      key: 'organization-name',
      basis: 'user-confirmed',
      value: 'Example Widgets Co. (fictional)',
      page: 1,
      source: 'document',
    },
    {
      documentId: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
      key: 'document-type',
      basis: 'manual-assertion',
      value: 'Synthetic manually typed detail',
      page: 2,
      source: 'manual_assertion',
      notIndependentlyVerified: true,
    },
  ],
};

const supportedLegal: MyraLegalResult = {
  status: 'ok',
  reason: null,
  citations: [
    {
      citationId: 'cit_source_v1_0_20',
      authority: 'Synthetic Georgia Demonstration Authority',
      title: 'Synthetic employment notice guidance',
      jurisdiction: 'GA',
      versionLabel: 'synthetic-v1',
      claim: 'A fictional notice example may describe a request for a copy.',
      synthetic: true,
    },
  ],
  uncertainty: ['Synthetic sources only.'],
  syntheticOnly: true,
};

describe('composeMyraGuidance', () => {
  it('uses only confirmed details with the owner’s consent and cites supported synthetic law', () => {
    const result = composeMyraGuidance({
      query: 'What does my notice say?',
      jurisdiction: 'GA',
      consentGranted: true,
      context,
      legal: supportedLegal,
    });
    expect(result.consentGranted).toBe(true);
    expect(result.usedConfirmedEntries).toBe(2);
    expect(result.text).toMatch(/Example Widgets Co\. \(fictional\)/);
    expect(result.text).toMatch(/typed by you; not independently verified/);
    expect(result.text).toContain('A fictional notice example may describe a request for a copy.');
    expect(result.citations).toEqual(supportedLegal.citations);
    expect(result.mode).toBe('local-deterministic-synthetic');
    expect(result.text).not.toMatch(/deadline is|you are eligible|guarantee/i);
  });

  it('does not use document details without consent and says so', () => {
    const result = composeMyraGuidance({
      query: 'What does my notice say?',
      jurisdiction: 'GA',
      consentGranted: false,
      context,
      legal: supportedLegal,
    });
    expect(result.usedConfirmedEntries).toBe(0);
    expect(result.text).toMatch(/have not given me permission/i);
    expect(result.text).not.toContain('Example Widgets Co. (fictional)');
    expect(result.text).not.toContain('Synthetic manually typed detail');
  });

  it('withholds eligibility/deadline/outcome conclusions', () => {
    const result = composeMyraGuidance({
      query: 'Am I eligible and what is my deadline?',
      jurisdiction: 'GA',
      consentGranted: true,
      context,
      legal: supportedLegal,
    });
    expect(result.text).toMatch(/cannot decide whether you are eligible/i);
    expect(result.text).toMatch(/deadline/i);
    expect(result.text).not.toMatch(/your deadline is|you are eligible to receive/i);
  });

  it('falls back safely when no supported legal source exists', () => {
    const result = composeMyraGuidance({
      query: 'What does the law say?',
      jurisdiction: 'GA',
      consentGranted: true,
      context,
      legal: { status: 'abstained', reason: 'no-supported-claim', citations: [], uncertainty: [], syntheticOnly: true },
    });
    expect(result.fallback).toBe('no-supported-legal-source');
    expect(result.text).toMatch(/could not find a supported synthetic legal claim/i);
    expect(result.text).toMatch(/not proof that no real law applies/i);
    expect(result.citations).toEqual([]);
  });

  it('tells the user the legal source index is unavailable rather than inventing law', () => {
    const result = composeMyraGuidance({
      query: 'What does the law say?',
      jurisdiction: 'NE',
      consentGranted: false,
      context: null,
      legal: { status: 'unavailable', reason: 'retrieval-unavailable', citations: [], uncertainty: [], syntheticOnly: true },
    });
    expect(result.fallback).toBe('legal-source-unavailable');
    expect(result.text).toMatch(/unavailable right now/i);
    expect(result.text).not.toMatch(/supported synthetic legal information:/i);
  });

  it('bounds the response text and reports truncation for long permitted values', () => {
    const longContext: MyraContext = {
      caseId: 'case_AAAAAAAAAAAAAAAAAAAAAA',
      truncated: false,
      entries: ['organization-name', 'court-name', 'quoted-passage', 'case-number', 'stated-date', 'document-type'].map((key, index) => ({
        documentId: 'doc_BBBBBBBBBBBBBBBBBBBBBB',
        key,
        basis: 'user-confirmed',
        value: `${index}-${'x'.repeat(1000)}`,
        page: 1,
        source: 'document',
      })),
    };
    const result = composeMyraGuidance({
      query: 'What does this mean?',
      jurisdiction: 'GA',
      consentGranted: true,
      context: longContext,
      legal: supportedLegal,
    });
    expect(result.text.length).toBeLessThanOrEqual(4000);
    expect(result.text).toMatch(/shortened|truncated/i);
    expect(result.uncertainty.some((entry) => /shortened|truncated/i.test(entry))).toBe(true);
  });

  it('handles no confirmed details without inventing document facts', () => {
    const result = composeMyraGuidance({
      query: 'What should I do?',
      jurisdiction: 'GA',
      consentGranted: true,
      context: { caseId: 'case_AAAAAAAAAAAAAAAAAAAAAA', entries: [], truncated: false },
      legal: supportedLegal,
    });
    expect(result.fallback).toBe('no-confirmed-details');
    expect(result.text).toMatch(/have not confirmed any details/i);
    expect(result.usedConfirmedEntries).toBe(0);
  });
});


