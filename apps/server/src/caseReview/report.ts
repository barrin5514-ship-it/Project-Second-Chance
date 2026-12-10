import { createHash } from 'node:crypto';
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { CASE_REVIEW_COPY, fillTemplate } from './copy';
import type {
  CaseReviewIssue,
  CaseReviewLang,
  CaseReviewView,
  ReportSection,
} from './types';

/**
 * Report builder. The preview digest binds the exact localized content; the PDF
 * is rendered from the same sections and is never persisted.
 */

export interface BuiltReport {
  readonly digest: string;
  readonly lang: CaseReviewLang;
  readonly sections: readonly ReportSection[];
}

function localized(
  lang: CaseReviewLang,
  value: { readonly en: string; readonly es: string },
): string {
  return value[lang];
}

function titleOf(item: { titleEn: string; titleEs: string }, lang: CaseReviewLang): string {
  return lang === 'en' ? item.titleEn : item.titleEs;
}

function issueLines(
  issue: CaseReviewIssue,
  lang: CaseReviewLang,
  documentTitles: ReadonlyMap<string, string>,
): string[] {
  const report = CASE_REVIEW_COPY.report;
  const lines: string[] = [
    lang === 'en' ? issue.titleEn : issue.titleEs,
    lang === 'en' ? issue.explanationEn : issue.explanationEs,
  ];
  for (const item of issue.evidence) {
    lines.push(
      fillTemplate(localized(lang, report.issueEvidence), {
        document: documentTitles.get(item.documentId) ?? '',
        page: item.page,
        excerpt: item.excerpt,
      }),
    );
  }
  if (issue.citations.length === 0) {
    lines.push(lang === 'en' ? CASE_REVIEW_COPY.noSourceEn : CASE_REVIEW_COPY.noSourceEs);
  } else {
    for (const citation of issue.citations) {
      lines.push(
        fillTemplate(localized(lang, report.citationLine), {
          authority: citation.authority,
          title: citation.title,
          url: citation.officialUrl,
        }),
      );
    }
  }
  return lines;
}

export function buildReport(view: CaseReviewView, lang: CaseReviewLang): BuiltReport {
  const report = CASE_REVIEW_COPY.report;
  const overview = view.overview;
  const courtName = lang === 'en' ? overview.courtName : overview.courtNameEs;
  const partyName = lang === 'en' ? overview.partyName : overview.partyNameEs;
  const documentTitles = new Map(
    view.inventory.map((item) => [item.documentId, titleOf(item, lang)] as const),
  );
  const sections: ReportSection[] = [];

  sections.push({
    id: 'title',
    title: localized(lang, {
      en: report.titleEn,
      es: report.titleEs,
    }),
    lines: [
      localized(lang, { en: report.bannerEn, es: report.bannerEs }),
      localized(lang, { en: report.draftEn, es: report.draftEs }),
      lang === 'en' ? overview.titleEn : overview.titleEs,
      fillTemplate(localized(lang, report.caseNumber), { value: overview.caseNumber }),
      fillTemplate(localized(lang, report.court), { value: courtName }),
      fillTemplate(localized(lang, report.party), { value: partyName }),
      localized(lang, report.overviewNote),
      localized(lang, report.reportNotStored),
      localized(lang, { en: report.disclaimerEn, es: report.disclaimerEs }),
    ],
  });

  sections.push({
    id: 'overview',
    title: localized(lang, report.sectionTitles.overview),
    lines: [
      fillTemplate(localized(lang, report.caseNumber), { value: overview.caseNumber }),
      fillTemplate(localized(lang, report.court), { value: courtName }),
      fillTemplate(localized(lang, report.party), { value: partyName }),
      fillTemplate(localized(lang, report.reviewedDocuments), { value: overview.documentCount }),
      fillTemplate(localized(lang, report.timelineEvents), { value: overview.eventCount }),
      fillTemplate(localized(lang, report.potentialConcerns), { value: overview.issueCount }),
      fillTemplate(localized(lang, report.missingRecords), { value: overview.missingCount }),
      fillTemplate(localized(lang, report.duplicateDocuments), { value: overview.duplicateCount }),
      localized(lang, report.overviewNote),
    ],
  });

  const documentLines: string[] = [];
  for (const item of view.inventory) {
    documentLines.push(
      fillTemplate(localized(lang, report.documentLine), {
        title: titleOf(item, lang),
        pages: item.pages,
      }),
    );
    if (item.extracted !== null && item.extracted.length > 0) {
      documentLines.push(localized(lang, report.extractedFields));
      for (const field of item.extracted) {
        documentLines.push(
          fillTemplate(localized(lang, report.extractedFieldLine), {
            value: field.value,
            page: field.page,
          }),
        );
      }
    }
  }
  sections.push({
    id: 'documents',
    title: localized(lang, report.sectionTitles.documents),
    lines: documentLines,
  });

  const timelineLines: string[] = [];
  const events = [...view.events].sort((a, b) => {
    const aDate = a.date ?? '9999-12-31';
    const bDate = b.date ?? '9999-12-31';
    return aDate.localeCompare(bDate) || a.id.localeCompare(b.id);
  });
  for (const event of events) {
    const kind = localized(lang, CASE_REVIEW_COPY.eventKinds[event.kind]);
    const label = lang === 'en' ? event.labelEn : event.labelEs;
    const date = event.date ?? localized(lang, report.noDate);
    const line = fillTemplate(localized(lang, report.eventLine), {
      date,
      kind,
      label,
      document: documentTitles.get(event.documentId) ?? '',
      page: event.page,
    });
    if (event.corrected === undefined) {
      timelineLines.push(line);
    } else {
      const note =
        event.corrected.note === undefined
          ? ''
          : ` - ${localized(lang, report.correctionNoteLabel)}: ${event.corrected.note}`;
      timelineLines.push(
        `${line} (${localized(lang, report.correctionNote)})${note}`,
      );
    }
  }
  sections.push({
    id: 'timeline',
    title: localized(lang, report.sectionTitles.timeline),
    lines: timelineLines,
  });

  const concernLines: string[] = [];
  if (view.issues.length === 0) {
    concernLines.push(localized(lang, report.noIssues));
  } else {
    for (const issue of view.issues) {
      concernLines.push(...issueLines(issue, lang, documentTitles), '');
    }
  }
  sections.push({
    id: 'concerns',
    title: localized(lang, report.sectionTitles.concerns),
    lines: concernLines,
  });

  sections.push({
    id: 'missing',
    title: localized(lang, report.sectionTitles.missing),
    lines: view.missing.map((item) =>
      fillTemplate(localized(lang, report.missingLine), {
        label: lang === 'en' ? item.labelEn : item.labelEs,
      }),
    ),
  });

  sections.push({
    id: 'questions',
    title: localized(lang, report.sectionTitles.questions),
    lines: view.issues.map((issue) => {
      const title = lang === 'en' ? issue.titleEn : issue.titleEs;
      const question = localized(lang, report.questionsByRule[issue.ruleId]);
      return `${title} - ${question}`;
    }),
  });

  sections.push({
    id: 'limitations',
    title: localized(lang, report.sectionTitles.limitations),
    lines: [
      ...(lang === 'en' ? CASE_REVIEW_COPY.limitsEn : CASE_REVIEW_COPY.limitsEs),
      localized(lang, { en: report.disclaimerEn, es: report.disclaimerEs }),
    ],
  });

  // The PDF is drawn word by word with single spaces, so the previewed, digested and printed text must already
  // have that spacing: approving the preview then approves exactly what is printed.
  const canonical = (text: string): string => text.split(/\s+/u).filter((word) => word.length > 0).join(' ');
  const settled: ReportSection[] = sections.map((section) => ({
    ...section,
    title: canonical(section.title),
    lines: section.lines.map(canonical),
  }));
  const digest = createHash('sha256')
    .update(JSON.stringify({ schema: 'psc-case-review-report/1', lang, sections: settled }))
    .digest('hex');
  return { digest, lang, sections: settled };
}

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 50;
const CONTENT_TOP = 716;
const CONTENT_BOTTOM = 76;
const LINE_HEIGHT = 14;

/** WinAnsi-safe text: keep printable ASCII and the Latin-1 accented range. */
function printable(value: string): string {
  return value.replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?');
}

function wrapLine(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const value = printable(text);
  if (value.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of value.split(/\s+/)) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current.length > 0) lines.push(current);
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
      continue;
    }
    // A single long token (for example a URL) is split into drawable chunks.
    let chunk = '';
    for (const character of word) {
      const next = chunk + character;
      if (font.widthOfTextAtSize(next, size) > maxWidth && chunk.length > 0) {
        lines.push(chunk);
        chunk = character;
      } else {
        chunk = next;
      }
    }
    current = chunk;
  }
  if (current.length > 0) lines.push(current);
  return lines.length === 0 ? [''] : lines;
}

export async function renderReportPdf(report: BuiltReport): Promise<Buffer> {
  const document = await PDFDocument.create();
  document.setTitle(
    localized(report.lang, {
      en: CASE_REVIEW_COPY.report.titleEn,
      es: CASE_REVIEW_COPY.report.titleEs,
    }),
  );
  document.setAuthor('Project Second Chance');
  document.setSubject(
    localized(report.lang, {
      en: CASE_REVIEW_COPY.report.draftEn,
      es: CASE_REVIEW_COPY.report.draftEs,
    }),
  );
  document.setCreator('Project Second Chance');
  document.setProducer('Project Second Chance');
  document.setCreationDate(new Date('2026-12-09T00:00:00.000Z'));
  document.setModificationDate(new Date('2026-12-09T00:00:00.000Z'));

  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const pages: PDFPage[] = [];
  const maxWidth = PAGE_WIDTH - MARGIN * 2;

  const startPage = (title: string): PDFPage => {
    const page = document.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pages.push(page);
    page.drawText(printable(title), {
      x: MARGIN,
      y: CONTENT_TOP,
      size: 14,
      font: bold,
      maxWidth,
    });
    return page;
  };

  for (const section of report.sections) {
    let page = startPage(section.title);
    let y = CONTENT_TOP - 24;
    for (const line of section.lines) {
      if (line.length === 0) {
        y -= 8;
        continue;
      }
      for (const wrapped of wrapLine(line, regular, 10, maxWidth)) {
        if (y < CONTENT_BOTTOM) {
          page = startPage(section.title);
          y = CONTENT_TOP - 24;
        }
        page.drawText(wrapped, { x: MARGIN, y, size: 10, font: regular, maxWidth });
        y -= LINE_HEIGHT;
      }
    }
  }

  const banner = printable(
    report.lang === 'en' ? CASE_REVIEW_COPY.report.bannerEn : CASE_REVIEW_COPY.report.bannerEs,
  );
  const disclaimer = printable(
    report.lang === 'en'
      ? CASE_REVIEW_COPY.report.disclaimerEn
      : CASE_REVIEW_COPY.report.disclaimerEs,
  );
  const pageTemplate =
    report.lang === 'en'
      ? CASE_REVIEW_COPY.report.pageLabelEn
      : CASE_REVIEW_COPY.report.pageLabelEs;
  pages.forEach((page, index) => {
    page.drawText(banner, { x: MARGIN, y: 754, size: 9, font: bold, maxWidth });
    page.drawText(disclaimer, { x: MARGIN, y: 48, size: 8, font: regular, maxWidth });
    page.drawText(fillTemplate(pageTemplate, { page: index + 1, total: pages.length }), {
      x: MARGIN,
      y: 32,
      size: 8,
      font: regular,
      maxWidth,
    });
  });

  const bytes = await document.save();
  return Buffer.from(bytes);
}
