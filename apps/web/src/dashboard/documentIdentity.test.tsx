/**
 * Independent review round 3 (F04): on the connected dashboard a different document can be selected without
 * the address changing. The page must name the document it shows, so a Myra proposal made on one document
 * cannot be confirmed onto another.
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DashboardApp from './DashboardApp';
import type { ExtractionReviewClient } from './extractionClient';

const client = (): ExtractionReviewClient =>
  ({
    mode: 'api',
    loadLatest: async () => ({ kind: 'none' }),
  }) as unknown as ExtractionReviewClient;

const marker = (container: HTMLElement) => container.querySelector('[data-myra-control="docs.opened-type"]');

describe('the document marker the assistant binds proposals to', () => {
  it('names the connected case and document on screen', () => {
    const { container } = render(
      <DashboardApp
        client={client()}
        initialView="review"
        caseId="case_AAAAAAAAAAAAAAAAAAAAAA"
        documentId="doc_BBBBBBBBBBBBBBBBBBBBBB"
      />,
    );
    expect(marker(container)).toHaveAttribute('data-myra-doc', 'case_AAAAAAAAAAAAAAAAAAAAAA:doc_BBBBBBBBBBBBBBBBBBBBBB');
  });

  it('changes when a different document is selected without the address changing', () => {
    const { container, rerender } = render(
      <DashboardApp client={client()} initialView="review" caseId="case_AAAAAAAAAAAAAAAAAAAAAA" documentId="doc_BBBBBBBBBBBBBBBBBBBBBB" />,
    );
    const first = marker(container)!.getAttribute('data-myra-doc');
    rerender(
      <DashboardApp client={client()} initialView="review" caseId="case_AAAAAAAAAAAAAAAAAAAAAA" documentId="doc_DDDDDDDDDDDDDDDDDDDDDD" />,
    );
    const second = marker(container)!.getAttribute('data-myra-doc');
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
  });
});
