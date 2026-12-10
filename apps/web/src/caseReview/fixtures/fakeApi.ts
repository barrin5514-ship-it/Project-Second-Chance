/**
 * An in-memory stand-in for the Case Review server API, for tests and for
 * developing the screen without the server module. It keeps the same rules the
 * spec gives the real server: corrections change the case, a report digest
 * covers the exact content, approval is bound to one digest, and the PDF is
 * only served for the approved, still-current digest (otherwise `changed`).
 * The "digest" here is a plain string hash, NOT a security measure.
 */
import {
  CaseReviewError,
  type CaseEvent,
  type CaseReviewApi,
  type CaseReviewData,
  type CorrectionInput,
  type ReportLanguage,
  type ReportPreview,
} from '../types';
import { FIXTURE_CASE, FIXTURE_CASE_ID } from './fictionalCase';

export interface FakeCaseReviewApi extends CaseReviewApi {
  /** Every call, in order, as `METHOD name` plus its arguments, for assertions. */
  readonly calls: Array<{ name: string; args: unknown[] }>;
  /** Makes the next call to `name` fail with this code. */
  failNext(name: keyof CaseReviewApi, code: CaseReviewError['code']): void;
  /** The digest the fake would currently give for a language. */
  currentDigest(lang: ReportLanguage): string;
  approvedDigest(): string | null;
}

const hash = (text: string): string => {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = (Math.imul(b, 31) + text.charCodeAt(i)) >>> 0;
  }
  return (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).repeat(4);
};

export function createFakeCaseReviewApi(seed: CaseReviewData = FIXTURE_CASE): FakeCaseReviewApi {
  const calls: FakeCaseReviewApi['calls'] = [];
  const failures = new Map<string, CaseReviewError['code']>();
  let events: CaseEvent[] = [...seed.events];
  let approved: string | null = null;
  let opened = false;

  const record = (name: string, ...args: unknown[]): void => {
    calls.push({ name, args });
    const code = failures.get(name);
    if (code !== undefined) {
      failures.delete(name);
      throw new CaseReviewError(code);
    }
  };
  const view = (): CaseReviewData => ({ ...seed, events });
  const sections = (lang: ReportLanguage) => [
    {
      id: 'timeline',
      title: lang === 'es' ? 'Cronología' : 'Timeline',
      lines: events.map((event) => `${event.date ?? '-'} | ${lang === 'es' ? event.labelEs : event.labelEn} | ${event.documentId} p.${event.page}`),
    },
    {
      id: 'limits',
      title: lang === 'es' ? 'Límites' : 'Limits',
      lines: [lang === 'es' ? seed.limitsEs : seed.limitsEn],
    },
  ];
  const digestFor = (lang: ReportLanguage): string => hash(JSON.stringify([lang, sections(lang)]));

  return {
    calls,
    failNext: (name, code) => void failures.set(name, code),
    currentDigest: digestFor,
    approvedDigest: () => approved,
    async open() {
      record('open');
      const created = !opened;
      opened = true;
      return { caseId: FIXTURE_CASE_ID, created };
    },
    async load(caseId) {
      record('load', caseId);
      if (caseId !== FIXTURE_CASE_ID) throw new CaseReviewError('not-found');
      return view();
    },
    async saveCorrection(caseId, eventId, input: CorrectionInput) {
      record('saveCorrection', caseId, eventId, input);
      const index = events.findIndex((event) => event.id === eventId);
      if (index < 0) throw new CaseReviewError('not-found');
      const current = events[index]!;
      const next: CaseEvent = {
        ...current,
        date: input.date ?? current.date,
        labelEn: input.label ?? current.labelEn,
        labelEs: input.label ?? current.labelEs,
        corrected: { ...input, correctedAt: '2026-12-09T12:00:00.000Z' },
      };
      events = events.map((event, i) => (i === index ? next : event));
      return next;
    },
    async restore(caseId, eventId) {
      record('restore', caseId, eventId);
      const original = seed.events.find((event) => event.id === eventId);
      if (original === undefined) throw new CaseReviewError('not-found');
      events = events.map((event) => (event.id === eventId ? original : event));
    },
    async preview(caseId, lang) {
      record('preview', caseId, lang);
      const result: ReportPreview = { digest: digestFor(lang), sections: sections(lang) };
      return result;
    },
    async approve(caseId, digest) {
      record('approve', caseId, digest);
      if (digest !== digestFor('en') && digest !== digestFor('es')) throw new CaseReviewError('changed');
      approved = digest;
    },
    async download(caseId, lang, digest) {
      record('download', caseId, lang, digest);
      if (approved === null || digest !== approved || digest !== digestFor(lang)) throw new CaseReviewError('changed');
      return new Blob(['%PDF-1.4 fake'], { type: 'application/pdf' });
    },
  };
}
