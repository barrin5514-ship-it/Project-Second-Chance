import { useId } from 'react';
import type { UpgradeInvalidationNotice } from './extractionTypes';

export interface UpgradeNoticeProps {
  notice: UpgradeInvalidationNotice;
  busy?: boolean;
  /** The user's explicit choice to delete the earlier review now. */
  onAcknowledge: () => void;
}

/** Exact, timezone-independent wording of the deletion deadline. */
const DEADLINE_FORMAT = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long',
  timeStyle: 'long',
  timeZone: 'UTC',
});

/**
 * Extractor-version upgrade warning (owner decision OD-3, review finding
 * F-08, CP-P8 Option B retention). It stays until the user acknowledges it or
 * the deadline passes: there is no dismiss. Outdated values are never shown,
 * and acknowledging only deletes the earlier review; running the review again
 * is a separate choice the user makes afterwards.
 */
export default function UpgradeNotice({ notice, busy = false, onAcknowledge }: UpgradeNoticeProps): JSX.Element {
  const headingId = useId();
  const deadline = DEADLINE_FORMAT.format(new Date(notice.deletionAt));
  const several = notice.oldExtractorVersions.length > 1;

  return (
    <section className="review-notice upgrade-notice" aria-labelledby={headingId}>
      <h3 id={headingId}>Myra&rsquo;s document reader was updated</h3>
      <p>
        The earlier review of this document was made with an older reader. Pages may be read differently now, so the
        earlier review is not shown and cannot be carried over.
      </p>
      <p>
        Older reader {several ? 'versions' : 'version'}:{' '}
        {notice.oldExtractorVersions.map((version, index) => (
          <span key={version}>
            {index > 0 ? ', ' : null}
            <code>{version}</code>
          </span>
        ))}
      </p>
      <p>
        <strong>
          {notice.reviewLoss
            ? 'The earlier results and the details you checked or corrected in them will be deleted.'
            : 'The earlier results will be deleted. You had not checked or corrected any details in them.'}
        </strong>{' '}
        They will be deleted automatically on <time dateTime={notice.deletionAtIso}>{deadline}</time>, even if you do
        nothing.
      </p>
      <p>
        You can delete them now instead. This cannot be undone. Afterwards you can run the review again only if you
        choose to. Your original document is not changed.
      </p>
      <div className="field-actions">
        <button type="button" className="button-danger" disabled={busy} onClick={onAcknowledge}>
          Delete the earlier review now
        </button>
      </div>
    </section>
  );
}
