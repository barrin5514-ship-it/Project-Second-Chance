import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../i18n/useI18n';
import { useSavedResources } from './savedResourcesClient';
import { SAVED_COPY } from './savedResourcesCopy';
import { CUSTODY_WARNING, referralPagesFor } from './topicReferrals';
import './savedResources.css';

/** The signed-in account's saved official pages. */
export default function SavedResources(): JSX.Element {
  const headingId = useId();
  const { lang } = useI18n();
  const copy = SAVED_COPY[lang];
  const saved = useSavedResources(true);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  // The removed row takes its focused button with it.
  useEffect(() => {
    if (saved.changed === 'removed') headingRef.current?.focus();
  }, [saved.changed, saved.items]);

  return (
    <section className="saved-resources" aria-labelledby={headingId} lang={lang}>
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>
        {copy.heading}
      </h2>
      <p className="visually-hidden" role="status">
        {saved.changed === null ? '' : copy[saved.changed]}
      </p>
      {saved.status === 'loading' ? <p role="status">{copy.loading}</p> : null}
      {saved.status === 'signed-out' ? (
        <p>
          {copy.signInBefore} <a href="/account">{copy.signIn}</a>
        </p>
      ) : null}
      {saved.status === 'unavailable' ? (
        <p>
          {copy.unavailable}{' '}
          <button type="button" className="saved-resources-retry" onClick={saved.reload}>
            {copy.retry}
          </button>
        </p>
      ) : null}
      {saved.status === 'ready' && saved.items.length === 0 ? (
        <p>
          {copy.empty} <a href="/legal">{copy.researchPage}</a>
        </p>
      ) : null}
      {saved.failed ? <p role="alert">{copy.failed}</p> : null}
      {saved.items.length > 0 ? (
        <ul>
          {saved.items.map((item) => (
            <li key={item.sourceId}>
              <div>
                {/* Official page titles are published in English unless a Spanish one is given. */}
                <a
                  href={lang === 'es' ? (item.officialUrlEs ?? item.officialUrl) : item.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {lang === 'es' && item.titleEs !== undefined ? <span>{item.titleEs}</span> : <span lang="en">{item.title}</span>}
                  <span className="visually-hidden"> {copy.newTab}</span>
                </a>
                <p>
                  <span lang="en">{item.authority}</span> ({copy.places[item.jurisdiction as keyof typeof copy.places] ?? item.jurisdiction})
                </p>
                {item[lang === 'es' ? 'summaryEs' : 'summaryEn'] ? (
                  <p className="saved-resources-summary">{item[lang === 'es' ? 'summaryEs' : 'summaryEn']}</p>
                ) : null}
                {referralPagesFor('custody').some((page) => page.sourceId === item.sourceId) ? (
                  <p className="saved-resources-limits">{CUSTODY_WARNING[lang]}</p>
                ) : null}
                {item[lang === 'es' ? 'limitationsEs' : 'limitationsEn'] ? (
                  <p className="saved-resources-limits">
                    <strong>{copy.limits}:</strong> {item[lang === 'es' ? 'limitationsEs' : 'limitationsEn']}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-disabled={saved.busy.has(item.sourceId)}
                aria-label={`${copy.remove} ${item.title}`}
                onClick={() => saved.remove(item.sourceId)}
              >
                {copy.remove}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="saved-resources-note">{copy.note}</p>
    </section>
  );
}
