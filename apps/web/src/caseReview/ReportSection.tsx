import type { CaseReviewCopy } from './caseReviewCopy';
import type { ReportGate } from './reportGate';
import { canDownload } from './reportGate';
import type { Language } from '../i18n/languages';

export type ReportBusy = null | 'preview' | 'approve' | 'download';

/**
 * Preview, read, approve, download. The Download button is on only while the
 * exact previewed digest is the approved one (reportGate.ts); the server checks
 * the same thing again before it will give the PDF.
 */
export default function ReportSection({
  copy,
  lang,
  gate,
  busy,
  note,
  onPreview,
  onApprove,
  onDownload,
}: {
  copy: CaseReviewCopy;
  lang: Language;
  gate: ReportGate;
  busy: ReportBusy;
  note: 'downloaded' | 'changed' | 'failed' | null;
  onPreview: () => void;
  onApprove: () => void;
  onDownload: () => void;
}): JSX.Element {
  const preview = gate.preview;
  const approved = preview !== null && gate.approvedDigest === preview.digest;
  const downloadable = canDownload(gate, lang);
  return (
    <>
      <p>{copy.reportIntro}</p>
      <ol className="cr-steps" aria-label={copy.reportStepsLabel}>
        {copy.reportSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="cr-hint">{copy.neverSent}</p>
      <p className="cr-hint">{copy.languageNote}</p>
      {gate.resetNotice ? (
        <p className="cr-notice" role="status">
          {copy.resetNotice}
        </p>
      ) : null}
      {note === 'changed' ? (
        <p className="cr-notice" role="status">
          {copy.reportChanged}
        </p>
      ) : null}
      {note === 'failed' ? (
        <p className="cr-problem" role="alert">
          {copy.reportFailed}
        </p>
      ) : null}
      <div className="cr-actions">
        <button type="button" data-myra-control="case.report.preview" disabled={busy !== null} onClick={onPreview}>
          {busy === 'preview' ? copy.previewing : copy.preview}
        </button>
      </div>
      {preview !== null ? (
        <div className="cr-preview">
          <h4>{copy.previewHeading}</h4>
          <p className="cr-hint">{copy.fingerprint(preview.digest.slice(0, 16))}</p>
          {preview.sections.map((section) => (
            <div key={section.id} className="cr-preview-section">
              <h5>{section.title}</h5>
              {section.lines.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
          ))}
          <p>{copy.readFirst}</p>
        </div>
      ) : null}
      <div className="cr-actions">
        <button
          type="button"
          data-myra-control="case.report.approve"
          disabled={preview === null || approved || busy !== null}
          onClick={onApprove}
        >
          {busy === 'approve' ? copy.approving : copy.approve}
        </button>
        <button
          type="button"
          aria-describedby="cr-download-help"
          disabled={!downloadable || busy !== null}
          onClick={onDownload}
        >
          {busy === 'download' ? copy.downloading : copy.download}
        </button>
      </div>
      {approved ? (
        <p className="cr-notice" role="status">
          {copy.approved}
        </p>
      ) : null}
      {note === 'downloaded' ? (
        <p className="cr-notice" role="status">
          {copy.downloaded}
        </p>
      ) : null}
      {!downloadable ? (
        <p id="cr-download-help" className="cr-hint">
          {copy.downloadWaiting}
        </p>
      ) : (
        <span id="cr-download-help" className="cr-sr-only" />
      )}
    </>
  );
}
