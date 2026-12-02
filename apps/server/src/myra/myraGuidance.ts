import type { MyraContext } from './myraContext';
import type { MyraCitation, MyraLegalResult } from './myraLegal';

const FIELD_LABELS: Record<string, string> = {
  'document-type': 'Document type',
  'pre-adverse-notice-marker': 'Pre-adverse action notice wording',
  'adverse-notice-marker': 'Adverse action notice wording',
  'case-number': 'Case or reference number',
  'court-name': 'Court name',
  'organization-name': 'Organization name',
  'stated-date': 'Date stated in the document',
  'quoted-passage': 'Quoted passage',
};

export interface MyraGuidanceInput {
  readonly query: string;
  readonly jurisdiction: 'GA' | 'NE';
  readonly consentGranted: boolean;
  readonly context: MyraContext | null;
  readonly legal: MyraLegalResult;
}

export interface MyraGuidanceResult {
  readonly text: string;
  readonly citations: readonly MyraCitation[];
  readonly uncertainty: readonly string[];
  readonly usedConfirmedEntries: number;
  readonly consentGranted: boolean;
  readonly fallback: 'none' | 'no-supported-legal-source' | 'legal-source-unavailable' | 'no-confirmed-details';
  readonly synthetic: true;
  readonly mode: 'local-deterministic-synthetic';
}

const ASKS_FOR_INDIVIDUAL_DECISION =
  /\b(eligib(?:le|ility)|deadline|must\s+(?:i|we)\s+respond|guarantee|outcome|will\s+i\s+win|should\s+i\s+sue)\b/i;

function describeEntry(entry: MyraContext['entries'][number]): string {
  const label = FIELD_LABELS[entry.key] ?? 'Confirmed detail';
  const suffix =
    entry.basis === 'manual-assertion'
      ? ' (typed by you; not independently verified)'
      : entry.basis === 'user-corrected'
        ? ' (your correction; not quoted from the document)'
        : entry.page === null
          ? ''
          : ` (page ${entry.page})`;
  return `- ${label}: ${entry.value}${suffix}`;
}

/**
 * Deterministic local guidance over confirmed context and claim-gated synthetic
 * legal sources. No external model or provider receives data.
 */
export function composeMyraGuidance(input: MyraGuidanceInput): MyraGuidanceResult {
  const entries = input.consentGranted && input.context !== null ? input.context.entries : [];
  const lines: string[] = [
    'I’m Myra. I can help you understand information you have confirmed and find labelled synthetic legal information. This is legal information, not legal advice.',
  ];
  const uncertainty = [...input.legal.uncertainty];
  let fallback: MyraGuidanceResult['fallback'] = 'none';

  if (!input.consentGranted) {
    lines.push(
      'You have not given me permission to use details from your document. I can answer only with general synthetic legal information.',
    );
  } else if (entries.length === 0) {
    fallback = 'no-confirmed-details';
    lines.push(
      'You have not confirmed any details from this case yet. Review and confirm a detail first if you want me to refer to it.',
    );
  } else {
    lines.push('These are the details you confirmed and allowed me to use:');
    for (const entry of entries.slice(0, 12)) lines.push(describeEntry(entry));
    if (input.context?.truncated === true || entries.length > 12) {
      lines.push('- I am showing only the first few confirmed details.');
      uncertainty.push('Only a bounded subset of confirmed details is used in this answer.');
    }
  }

  if (ASKS_FOR_INDIVIDUAL_DECISION.test(input.query)) {
    lines.push(
      'I cannot decide whether you are eligible, calculate a legal deadline, predict an outcome or guarantee a result. A qualified legal-aid organization or lawyer can assess your situation.',
    );
    uncertainty.push('The question asks for an individual legal decision; Myra withholds that conclusion.');
  }

  if (input.legal.status === 'unavailable') {
    fallback = 'legal-source-unavailable';
    lines.push(
      'The synthetic legal source index is unavailable right now. I will not guess at legal information; your original documents remain unchanged.',
    );
  } else if (input.legal.status === 'abstained' || input.legal.citations.length === 0) {
    fallback = fallback === 'none' ? 'no-supported-legal-source' : fallback;
    lines.push(
      'I could not find a supported synthetic legal claim for that question. That is not proof that no real law applies.',
    );
  } else {
    lines.push('Supported synthetic legal information:');
    for (const citation of input.legal.citations.slice(0, 3)) {
      lines.push(
        `- ${citation.claim} (synthetic source: ${citation.authority}, ${citation.title}, ${citation.versionLabel}; citation ${citation.citationId})`,
      );
    }
  }

  lines.push(
    'Suggested next steps: read the original document yourself, compare any dates with the original (I do not calculate deadlines), and ask a legal-aid organization or qualified lawyer about your specific situation. Nothing here is sent or filed.',
  );
  if (input.context?.truncated === true) uncertainty.push('The confirmed context was bounded/truncated.');

  const MAX_TEXT = 4000;
  let text = lines.join('\n');
  if (text.length > MAX_TEXT) {
    const suffix = '\n\n[Response shortened because the confirmed details are long.]';
    text = `${text.slice(0, MAX_TEXT - suffix.length)}${suffix}`;
    uncertainty.push('The response text was shortened to a bounded size.');
  }

  return {
    text,
    citations: input.legal.citations.slice(0, 3),
    uncertainty,
    usedConfirmedEntries: entries.length,
    consentGranted: input.consentGranted,
    fallback,
    synthetic: true,
    mode: 'local-deterministic-synthetic',
  };
}
