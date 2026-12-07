import { useId } from 'react';
import type { UpgradeInvalidationNotice } from './extractionTypes';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';

export interface UpgradeNoticeProps {
  notice: UpgradeInvalidationNotice;
  busy?: boolean;
  /** The user's explicit choice to delete the earlier review now. */
  onAcknowledge: () => void;
}

/** Exact, timezone-independent wording of the deletion deadline. */
const deadlineFormat = (locale: string): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'long', timeZone: 'UTC' });

const en = {
  locale: 'en-US',
  title: 'Myra\u2019s document reader was updated',
  explain:
    'The earlier review of this document was made with an older reader. Pages may be read differently now, so the earlier review is not shown and cannot be carried over.',
  older: (several: boolean): string => `Older reader ${several ? 'versions' : 'version'}:`,
  lossWithReview: 'The earlier results and the details you checked or corrected in them will be deleted.',
  lossWithoutReview: 'The earlier results will be deleted. You had not checked or corrected any details in them.',
  automatically: 'They will be deleted automatically on',
  evenIfNothing: ', even if you do nothing.',
  deleteNowNote:
    'You can delete them now instead. This cannot be undone. Afterwards you can run the review again only if you choose to. Your original document is not changed.',
  deleteNow: 'Delete the earlier review now',
};

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    locale: 'es-US',
    title: 'El lector de documentos de Myra se actualizó',
    explain:
      'La revisión anterior de este documento se hizo con un lector más antiguo. Ahora las páginas pueden leerse de otra manera, así que la revisión anterior no se muestra y no se puede trasladar.',
    older: (several) => (several ? 'Versiones anteriores del lector:' : 'Versión anterior del lector:'),
    lossWithReview: 'Se eliminarán los resultados anteriores y los datos que usted revisó o corrigió en ellos.',
    lossWithoutReview: 'Se eliminarán los resultados anteriores. Usted no había revisado ni corregido ningún dato en ellos.',
    automatically: 'Se eliminarán automáticamente el',
    evenIfNothing: ', aunque usted no haga nada.',
    deleteNowNote:
      'Puede eliminarlos ahora. Esto no se puede deshacer. Después puede hacer la revisión otra vez solo si usted lo decide. Su documento original no cambia.',
    deleteNow: 'Eliminar ahora la revisión anterior',
  },
};

/**
 * Extractor-version upgrade warning (owner decision OD-3, review finding
 * F-08, CP-P8 Option B retention). It stays until the user acknowledges it or
 * the deadline passes: there is no dismiss. Outdated values are never shown,
 * and acknowledging only deletes the earlier review; running the review again
 * is a separate choice the user makes afterwards.
 */
export default function UpgradeNotice({ notice, busy = false, onAcknowledge }: UpgradeNoticeProps): JSX.Element {
  const headingId = useId();
  const { lang } = useI18n();
  const copy = COPY[lang];
  const deadline = deadlineFormat(copy.locale).format(new Date(notice.deletionAt));
  const several = notice.oldExtractorVersions.length > 1;

  return (
    <section className="review-notice upgrade-notice" aria-labelledby={headingId} lang={lang}>
      <h3 id={headingId}>{copy.title}</h3>
      <p>{copy.explain}</p>
      <p>
        {copy.older(several)}{' '}
        {notice.oldExtractorVersions.map((version, index) => (
          <span key={version}>
            {index > 0 ? ', ' : null}
            <code>{version}</code>
          </span>
        ))}
      </p>
      <p>
        <strong>{notice.reviewLoss ? copy.lossWithReview : copy.lossWithoutReview}</strong> {copy.automatically}{' '}
        <time dateTime={notice.deletionAtIso}>{deadline}</time>
        {copy.evenIfNothing}
      </p>
      <p>{copy.deleteNowNote}</p>
      <div className="field-actions">
        <button type="button" className="button-danger" disabled={busy} onClick={onAcknowledge}>
          {copy.deleteNow}
        </button>
      </div>
    </section>
  );
}
