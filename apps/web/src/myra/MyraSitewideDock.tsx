import { useEffect, useId, useRef, useState } from 'react';
import AssistantPanel from '../dashboard/AssistantPanel';
import MyraPortrait from '../dashboard/MyraPortrait';
import AnamMyraPanel from './AnamMyraPanel';
import PageGuidance from './PageGuidance';
import VoiceControl from '../voice/VoiceControl';
import '../dashboard/dashboard.css';
import './myraSitewideDock.css';

/**
 * Small Myra helper for pages outside the dashboard shell. It contains the
 * optional, explicitly consent-gated live Anam avatar panel plus a local text
 * guide; opening the dock starts neither session nor microphone. On the
 * dashboard the dashboard's own assistant dock is used instead, so there is
 * only ever one Myra control on screen.
 */
export default function MyraSitewideDock(): JSX.Element {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();
  const panelId = useId();

  useEffect(() => {
    document.body.classList.add('has-myra-site-dock');
    return () => document.body.classList.remove('has-myra-site-dock');
  }, []);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    openerRef.current?.focus();
  };

  return (
    <div className="myra-site-dock">
      <button
        ref={openerRef}
        type="button"
        className="myra-site-dock-launcher"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MyraPortrait size={34} decorative />
        <span>Ask Myra</span>
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className="myra-site-dock-panel"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              close();
            }
          }}
        >
          <div className="myra-site-dock-header">
            <MyraPortrait size={42} decorative />
            <h2 id={titleId}>Ask Myra</h2>
            <span className="myra-site-dock-pill">Anam live + local text</span>
            <button ref={closeRef} type="button" className="myra-site-dock-close" onClick={close}>
              Close
            </button>
          </div>
          <p className="myra-site-dock-note">
            The live avatar is optional. It uses your microphone only after you tick consent and press Start, and Anam
            receives that audio. Your camera stays off. Page guidance and the short text guide are local: they use
            pre-written steps or a simulation, cannot see your case or documents, and do not start the live avatar.
          </p>
          <PageGuidance />
          <VoiceControl pageLabel={typeof window === 'undefined' ? undefined : document.title || undefined} />
          <div className="dash myra-site-dock-scope">
            <AnamMyraPanel compact />
            <AssistantPanel compact />
          </div>
        </div>
      ) : null}
    </div>
  );
}
