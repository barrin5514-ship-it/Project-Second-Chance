import { useI18n } from '../i18n/useI18n';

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
  const { t } = useI18n();
  return (
    <p id={id} className={className}>
      {t.speech.note}
      {myraSpeaking ? ` ${t.speech.blocked}` : null}
    </p>
  );
}
