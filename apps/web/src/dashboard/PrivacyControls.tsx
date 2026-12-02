import { useId, useState } from 'react';

export interface PrivacyControlsProps {
  /** Present only when the review is an in-page fictional double that can be cleared. */
  onClearPreview?: () => void;
  /** True when the dashboard is connected to the local API and stored documents exist. */
  live?: boolean;
}

/**
 * Privacy and data page. UI-only and honest about what is not connected:
 * cloud AI sharing stays off with no control to turn it on (provider and
 * consent wording await an owner decision), and stored-document deletion is
 * marked not connected. The one working control clears the in-page fictional
 * review.
 */
export default function PrivacyControls({ onClearPreview, live = false }: PrivacyControlsProps): JSX.Element {
  const aiId = useId();
  const docsId = useId();
  const clearId = useId();
  const toldId = useId();
  const [cleared, setCleared] = useState(false);

  return (
    <div className="privacy">
      <section className="dash-card privacy-section" aria-labelledby={aiId}>
        <h2 id={aiId}>Sharing with an AI service</h2>
        <p className="privacy-state">
          <span className="privacy-state-label">Status:</span> <strong className="privacy-off">Off</strong>
        </p>
        <p>
          {live
            ? 'Myra in this preview does not send anything to an AI service. Your cases and documents stay in encrypted local storage on this device.'
            : 'Myra in this preview does not send anything to an AI service. Everything you see here stays in this browser tab.'}
        </p>
        <p>
          <span className="pending-badge">Pending owner decision</span>
        </p>
        <p>
          Turning sharing on is not available. Which provider could be used, and the exact wording of the request, are
          waiting on a project owner decision.
        </p>
        <h3 id={toldId}>Before anything could be shared, you would be told:</h3>
        <ul aria-labelledby={toldId}>
          <li>Which AI provider would receive it</li>
          <li>Why it would be sent (the purpose)</li>
          <li>Exactly which pages or excerpts would be sent</li>
          <li>How long the provider keeps it, and whether it is shared further</li>
        </ul>
        <p>You could say no and keep using the review on this device.</p>
        <p>Turning sharing off later stops future sharing. It cannot erase what a provider already received.</p>
      </section>

      <section className="dash-card privacy-section" aria-labelledby={docsId}>
        <h2 id={docsId}>Your documents</h2>
        {live ? (
          <>
            <p>
              Your cases and documents are stored encrypted on this device. You choose what to upload, and deleting a
              document or case removes it from live storage.
            </p>
            <p>
              <a href="/cases">Go to cases to review or delete your documents</a>
            </p>
            <p className="privacy-note">
              Deletion removes live storage. Backup and recovery behavior is not connected in this local demo.
            </p>
          </>
        ) : (
          <>
            <p>
              This preview has no stored documents. The fictional sample lives only in this browser tab and is gone when
              you close it.
            </p>
            <p>
              Deleting stored documents: <span className="pending-badge">Not connected in this preview</span>
            </p>
          </>
        )}
      </section>

      <section className="dash-card privacy-section" aria-labelledby={clearId}>
        <h2 id={clearId}>{live ? 'Your cases and documents' : 'Clear this preview'}</h2>
        {live ? (
          <p>Deletion is managed from the cases page so you can choose the exact document or case.</p>
        ) : onClearPreview !== undefined ? (
          <>
            <p>Remove the fictional review, including any checks or corrections, from this page.</p>
            <button
              type="button"
              onClick={() => {
                onClearPreview();
                setCleared(true);
              }}
            >
              Clear the fictional review
            </button>
          </>
        ) : (
          <p>Not available here: the review is not an in-page fictional sample.</p>
        )}
        <p role="status" className="privacy-cleared">
          {cleared ? 'The fictional review was cleared from this page.' : ''}
        </p>
      </section>
    </div>
  );
}
