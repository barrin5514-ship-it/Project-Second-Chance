import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useI18n } from '../i18n/useI18n';
import AskBox from './AskBox';
import { documentTitle, inDateOrder } from './caseFormat';
import { createCaseReviewApi } from './caseReviewApi';
import { CASE_REVIEW_COPY, documentTypeLabel } from './caseReviewCopy';
import ConcernItem from './ConcernItem';
import EventItem from './EventItem';
import ReportSection, { type ReportBusy } from './ReportSection';
import {
  canDownload,
  gateApproved,
  gateCaseChanged,
  gateLanguageChanged,
  gatePreviewed,
  initialGate,
  reportStatus,
  type ReportGate,
} from './reportGate';
import {
  CaseReviewError,
  type CaseReviewApi,
  type CaseReviewData,
  type CaseReviewFailure,
  type CorrectionInput,
} from './types';
import './caseReview.css';

export interface CaseReviewProps {
  /** Injected by tests; defaults to the real, signed-in API. */
  api?: CaseReviewApi;
  /** Hands the downloaded PDF to the browser. Injected by tests. */
  saveFile?: (blob: Blob, filename: string) => void;
}

type Phase = 'not-open' | 'opening' | 'loading' | 'loaded' | 'error';
type Notice = 'saved' | 'saved-unchecked' | 'save-failed' | 'restored' | null;

const SECTION_KEYS = ['overview', 'documents', 'timeline', 'concerns', 'missing', 'report', 'ask'] as const;

/** The default: a plain download of the PDF the server just approved for this exact report. */
function saveToDevice(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function CaseReview({ api: suppliedApi, saveFile = saveToDevice }: CaseReviewProps): JSX.Element {
  // One client per screen: it remembers the session this page started with (see CaseReviewApi.pin).
  const [api] = useState<CaseReviewApi>(() => {
    const client = suppliedApi ?? createCaseReviewApi();
    void client.pin?.().catch(() => undefined);
    return client;
  });
  const { lang } = useI18n();
  const copy = CASE_REVIEW_COPY[lang];

  const [phase, setPhase] = useState<Phase>('not-open');
  const [failure, setFailure] = useState<CaseReviewFailure | null>(null);
  const [data, setData] = useState<CaseReviewData | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [evidenceOpen, setEvidenceOpen] = useState<ReadonlySet<string>>(new Set());
  const [explained, setExplained] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [gate, setGate] = useState<ReportGate>(initialGate);
  const [reportBusy, setReportBusy] = useState<ReportBusy>(null);
  const [reportNote, setReportNote] = useState<'downloaded' | 'changed' | 'failed' | null>(null);

  const mounted = useRef(true);
  const caseId = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const correctButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusHeading = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A change of language clears a preview made in the other one.
  useEffect(() => {
    setGate((state) => gateLanguageChanged(state, lang));
    setReportNote(null);
  }, [lang]);

  useEffect(() => {
    if (phase === 'loaded' && focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus();
    }
  }, [phase]);

  const fail = (error: unknown): CaseReviewFailure => (error instanceof CaseReviewError ? error.code : 'unavailable');

  const open = useCallback(async () => {
    setFailure(null);
    setPhase('opening');
    try {
      const opened = await api.open();
      if (!mounted.current) return;
      caseId.current = opened.caseId;
      setPhase('loading');
      const loaded = await api.load(opened.caseId);
      if (!mounted.current) return;
      setData(loaded);
      focusHeading.current = true;
      setPhase('loaded');
    } catch (error) {
      if (!mounted.current) return;
      setFailure(fail(error));
      setPhase('error');
    }
  }, [api]);

  /** Reads the whole case again from the server. Whatever is shown after a change is what the server says. */
  const reload = useCallback(async (): Promise<CaseReviewData | null> => {
    if (caseId.current === null) return null;
    try {
      const loaded = await api.load(caseId.current);
      if (mounted.current) setData(loaded);
      return loaded;
    } catch {
      return null;
    }
  }, [api]);

  // ---- corrections -------------------------------------------------------
  const closeForm = (id: string) => {
    setEditing(null);
    // Focus goes back to the button that opened the form.
    setTimeout(() => correctButtons.current.get(id)?.focus(), 0);
  };

  const saveCorrection = async (eventId: string, input: CorrectionInput) => {
    if (caseId.current === null || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      await api.saveCorrection(caseId.current, eventId, input);
    } catch {
      if (mounted.current) {
        setNotice('save-failed');
        setSaving(false);
      }
      return;
    }
    const fresh = await reload();
    if (!mounted.current) return;
    setSaving(false);
    // Any change to the case clears the preview and the approval.
    setGate(gateCaseChanged);
    setReportNote(null);
    setEditing(null);
    setNotice(fresh?.events.find((event) => event.id === eventId)?.corrected != null ? 'saved' : 'saved-unchecked');
    setTimeout(() => correctButtons.current.get(eventId)?.focus(), 0);
  };

  const restore = async (eventId: string) => {
    if (caseId.current === null || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      await api.restore(caseId.current, eventId);
    } catch {
      if (mounted.current) {
        setNotice('save-failed');
        setSaving(false);
      }
      return;
    }
    const fresh = await reload();
    if (!mounted.current) return;
    setSaving(false);
    setGate(gateCaseChanged);
    setReportNote(null);
    setNotice(
      fresh === null ? 'saved-unchecked' : fresh.events.find((event) => event.id === eventId)?.corrected == null ? 'restored' : 'saved-unchecked',
    );
  };

  // ---- report ------------------------------------------------------------
  const preview = async () => {
    if (caseId.current === null || reportBusy !== null) return;
    setReportBusy('preview');
    setReportNote(null);
    try {
      const made = await api.preview(caseId.current, lang);
      if (mounted.current) setGate((state) => gatePreviewed(state, made, lang));
    } catch {
      if (mounted.current) setReportNote('failed');
    } finally {
      if (mounted.current) setReportBusy(null);
    }
  };

  const approve = async () => {
    const previewed = gate.preview;
    if (caseId.current === null || previewed === null || reportBusy !== null) return;
    setReportBusy('approve');
    setReportNote(null);
    try {
      await api.approve(caseId.current, previewed.digest);
      if (mounted.current) setGate((state) => gateApproved(state, previewed.digest));
    } catch (error) {
      if (!mounted.current) return;
      if (fail(error) === 'changed') {
        setGate(gateCaseChanged);
        setReportNote('changed');
      } else {
        setReportNote('failed');
      }
    } finally {
      if (mounted.current) setReportBusy(null);
    }
  };

  const download = async () => {
    const previewed = gate.preview;
    if (caseId.current === null || previewed === null || !canDownload(gate, lang) || reportBusy !== null) return;
    setReportBusy('download');
    setReportNote(null);
    try {
      const blob = await api.download(caseId.current, lang, previewed.digest);
      if (!mounted.current) return;
      saveFile(blob, lang === 'es' ? 'revision-del-caso.pdf' : 'case-review.pdf');
      setReportNote('downloaded');
    } catch (error) {
      if (!mounted.current) return;
      if (fail(error) === 'changed') {
        setGate(gateCaseChanged);
        setReportNote('changed');
      } else {
        setReportNote('failed');
      }
    } finally {
      if (mounted.current) setReportBusy(null);
    }
  };

  // ---- small helpers -------------------------------------------------------
  const toggle = (set: ReadonlySet<string>, update: (next: ReadonlySet<string>) => void, key: string) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    update(next);
  };

  const skipTo = (key: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const heading = document.getElementById(`cr-${key}-heading`);
    heading?.focus();
    heading?.scrollIntoView?.({ block: 'start' });
  };

  const ordered = useMemo(() => (data === null ? [] : inDateOrder(data.events)), [data]);
  const titleOf = (id: string): string => (data === null ? id : documentTitle(data, id, lang));
  const copies =
    data === null
      ? []
      : data.duplicates.flatMap((group) => {
          const [first, second] = group.documentIds;
          return first !== undefined && second !== undefined ? [copy.copies(titleOf(first), titleOf(second))] : [];
        });

  return (
    <section className="case-review" aria-label={copy.regionLabel}>
      {/* A read-back anchor for Myra's assistance: what the page is showing right now. */}
      <span
        className="cr-sr-only"
        data-myra-control="case.state"
        data-myra-state={phase}
        data-myra-events={data?.events.length ?? 0}
        data-myra-concerns={data?.issues.length ?? 0}
        data-myra-missing={data?.missing.length ?? 0}
        data-myra-report={reportStatus(gate)}
      />
      <h2 ref={headingRef} tabIndex={-1}>
        {copy.caseHeading}
      </h2>
      <p className="cr-banner">{copy.banner}</p>
      <p>{copy.intro}</p>

      {data === null ? (
        <div className="cr-open">
          {phase === 'error' ? (
            failure === 'signed-out' ? (
              <p role="alert" className="cr-problem">
                {copy.signedOut} <a href="/account">{copy.signIn}</a>
              </p>
            ) : (
              <p role="alert" className="cr-problem">
                {failure === 'not-found' ? copy.notFound : failure === 'rate-limited' ? copy.rateLimited : copy.unavailable}
              </p>
            )
          ) : null}
          {phase === 'opening' || phase === 'loading' ? <p role="status">{phase === 'opening' ? copy.opening : copy.loading}</p> : null}
          <p>{copy.openHelp}</p>
          <button type="button" data-myra-control="case.open" disabled={phase === 'opening' || phase === 'loading'} onClick={() => void open()}>
            {phase === 'error' && failure !== 'signed-out' ? copy.retry : copy.openCase}
          </button>
        </div>
      ) : (
        <>
          <nav aria-label={copy.onThisPage} className="cr-skip">
            <ul>
              {SECTION_KEYS.map((key) => (
                <li key={key}>
                  <a href={`#cr-${key}`} onClick={skipTo(key)}>
                    {copy.skipTo(copy.sections[key])}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <section id="cr-overview" aria-labelledby="cr-overview-heading" className="cr-section">
            <h3 id="cr-overview-heading" tabIndex={-1}>
              {copy.sections.overview}
            </h3>
            <p className="cr-case-title">{lang === 'es' ? data.overview.titleEs : data.overview.titleEn}</p>
            <p>{lang === 'es' ? data.overview.summaryEs : data.overview.summaryEn}</p>
            <dl className="cr-counts">
              <div>
                <dt>{copy.counts.documents}</dt>
                <dd>{data.inventory.length}</dd>
              </div>
              <div>
                <dt>{copy.counts.events}</dt>
                <dd>{data.events.length}</dd>
              </div>
              <div>
                <dt>{copy.counts.concerns}</dt>
                <dd>{data.issues.length}</dd>
              </div>
              <div>
                <dt>{copy.counts.missing}</dt>
                <dd>{data.missing.length}</dd>
              </div>
            </dl>
            <h4>{copy.limitsHeading}</h4>
            <ul>
              {copy.limitsList.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p>{lang === 'es' ? data.limitsEs : data.limitsEn}</p>
          </section>

          <section id="cr-documents" aria-labelledby="cr-documents-heading" className="cr-section">
            <h3 id="cr-documents-heading" tabIndex={-1}>
              {copy.sections.documents}
            </h3>
            <p>{copy.documentsIntro}</p>
            <div className="cr-table-wrap" role="region" aria-label={copy.sections.documents} tabIndex={0}>
              <table>
                <caption className="cr-sr-only">{copy.sections.documents}</caption>
                <thead>
                  <tr>
                    <th scope="col">{copy.documentColumns.title}</th>
                    <th scope="col">{copy.documentColumns.pages}</th>
                    <th scope="col">{copy.documentColumns.type}</th>
                    <th scope="col">{copy.documentColumns.number}</th>
                    <th scope="col">{copy.documentColumns.court}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inventory.map((item) => (
                    <tr key={item.id}>
                      <th scope="row">{lang === 'es' ? item.titleEs : item.titleEn}</th>
                      <td>{item.pages}</td>
                      <td>{documentTypeLabel(copy, item.documentType)}</td>
                      <td>{item.caseNumber ?? copy.notRead}</td>
                      <td>{item.courtName ?? copy.notRead}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {copies.map((line) => (
              <p key={line} className="cr-notice">
                {line}
              </p>
            ))}
          </section>

          <section id="cr-timeline" aria-labelledby="cr-timeline-heading" className="cr-section">
            <h3 id="cr-timeline-heading" tabIndex={-1}>
              {copy.sections.timeline}
            </h3>
            <p>{copy.timelineIntro}</p>
            <div className="cr-legend">
              <p className="cr-label">{copy.legendHeading}</p>
              <dl>
                {(['allegation', 'court-finding', 'confirmed', 'uncertain'] as const).map((kind) => (
                  <div key={kind}>
                    <dt>
                      <span className={`cr-badge cr-badge--${kind}`}>{copy.kinds[kind].label}</span>
                    </dt>
                    <dd>{copy.kinds[kind].meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <p role="status" className="cr-notice" hidden={notice === null}>
              {notice === 'saved'
                ? copy.saved
                : notice === 'saved-unchecked'
                  ? copy.savedUnchecked
                  : notice === 'save-failed'
                    ? copy.saveFailed
                    : notice === 'restored'
                      ? copy.restored
                      : ''}
            </p>
            {ordered.length === 0 ? (
              <p>{copy.noEvents}</p>
            ) : (
              <ol className="cr-events" aria-label={copy.sections.timeline} data-myra-control="case.timeline">
                {ordered.map((event) => (
                  <EventItem
                    key={event.id}
                    event={event}
                    copy={copy}
                    lang={lang}
                    documentTitle={titleOf(event.documentId)}
                    evidenceOpen={evidenceOpen.has(`event:${event.id}`)}
                    explained={explained.has(event.id)}
                    editing={editing === event.id}
                    busy={saving}
                    registerCorrectButton={(id, element) => {
                      if (element === null) correctButtons.current.delete(id);
                      else correctButtons.current.set(id, element);
                    }}
                    onToggleEvidence={() => toggle(evidenceOpen, setEvidenceOpen, `event:${event.id}`)}
                    onToggleExplain={() => toggle(explained, setExplained, event.id)}
                    onEdit={() => {
                      setNotice(null);
                      setEditing(event.id);
                    }}
                    onCancelEdit={() => closeForm(event.id)}
                    onSave={(input) => void saveCorrection(event.id, input)}
                    onRestore={() => void restore(event.id)}
                  />
                ))}
              </ol>
            )}
          </section>

          <section id="cr-concerns" aria-labelledby="cr-concerns-heading" className="cr-section">
            <h3 id="cr-concerns-heading" tabIndex={-1}>
              {copy.sections.concerns}
            </h3>
            <p>{copy.concernsIntro}</p>
            {data.issues.length === 0 ? (
              <p>{copy.noConcerns}</p>
            ) : (
              <ul className="cr-concerns" aria-label={copy.sections.concerns}>
                {data.issues.map((issue) => (
                  <ConcernItem
                    key={issue.id}
                    issue={issue}
                    copy={copy}
                    lang={lang}
                    titleOf={titleOf}
                    openKeys={evidenceOpen}
                    onToggle={(key) => toggle(evidenceOpen, setEvidenceOpen, key)}
                  />
                ))}
              </ul>
            )}
          </section>

          <section id="cr-missing" aria-labelledby="cr-missing-heading" className="cr-section">
            <h3 id="cr-missing-heading" tabIndex={-1}>
              {copy.sections.missing}
            </h3>
            <p>{copy.missingIntro}</p>
            {data.missing.length === 0 ? (
              <p>{copy.noMissing}</p>
            ) : (
              <ul className="cr-missing" aria-label={copy.sections.missing}>
                {data.missing.map((item) => (
                  <li key={item.id}>
                    <strong>{lang === 'es' ? item.titleEs : item.titleEn}</strong>
                    {(lang === 'es' ? item.explanationEs : item.explanationEn) === '' ? null : (
                      <p>{lang === 'es' ? item.explanationEs : item.explanationEn}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section id="cr-report" aria-labelledby="cr-report-heading" className="cr-section">
            <h3 id="cr-report-heading" tabIndex={-1}>
              {copy.sections.report}
            </h3>
            <ReportSection
              copy={copy}
              lang={lang}
              gate={gate}
              busy={reportBusy}
              note={reportNote}
              onPreview={() => void preview()}
              onApprove={() => void approve()}
              onDownload={() => void download()}
            />
          </section>

          <section id="cr-ask" aria-labelledby="cr-ask-heading" className="cr-section">
            <h3 id="cr-ask-heading" tabIndex={-1}>
              {copy.sections.ask}
            </h3>
            <AskBox data={data} copy={copy} lang={lang} />
          </section>
        </>
      )}
    </section>
  );
}
