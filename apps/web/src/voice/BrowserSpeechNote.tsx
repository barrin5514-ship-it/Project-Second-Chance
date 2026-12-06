import { BROWSER_READ_ALOUD_BLOCKED, BROWSER_READ_ALOUD_NOTE } from './browserSpeech';

/** Visible label for a local browser read-aloud control; it is never Myra. */
export default function BrowserSpeechNote({
  id,
  className,
  myraSpeaking,
}: {
  readonly id?: string;
  readonly className?: string;
  readonly myraSpeaking: boolean;
}): JSX.Element {
  return (
    <p id={id} className={className}>
      {BROWSER_READ_ALOUD_NOTE}
      {myraSpeaking ? ` ${BROWSER_READ_ALOUD_BLOCKED}` : null}
    </p>
  );
}
