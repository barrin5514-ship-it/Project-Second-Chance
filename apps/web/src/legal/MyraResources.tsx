/**
 * Checked organisations and official pages shown inside a conversation with
 * Myra. The words and links come from the app, never from the conversation
 * model, and nothing is contacted or decided for the person.
 */
import { useEffect, useId } from 'react';
import { LEGAL_SUPPORT_COPY, type SupportResource } from '../dashboard/legalSupportCopy';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';
import type { ResourceTopic } from '../myra/myraResourceRequest';
import { notePlanRecorded } from '../saveResume/currentPlan';
import ChildSupportNotes from './ChildSupportNotes';
import { useSavedResources } from './savedResourcesClient';
import { TOPIC_COPY, isReferralTopic, referralPagesFor } from './topicReferrals';
import './savedResources.css';

interface Card extends SupportResource {
  /** The id the account saves. */
  readonly sourceId: string;
}

const COPY = {
  en: {
    heading: 'Places that may help',
    does: 'What it does',
    helps: 'May help with',
    limit: 'Keep in mind',
    open: 'Open the official page',
    newTab: '(opens in a new tab)',
    save: 'Save',
    saved: 'Saved to your account',
    saving: 'Saving…',
    signIn: 'Sign in to save these',
    failed: 'That could not be saved. Try again.',
    unavailable: 'Saving is not available right now. The links still work.',
    note: 'I have not contacted anyone for you, and I cannot tell whether you qualify. Check each page yourself.',
  },
  es: {
    heading: 'Lugares que podrían ayudar',
    does: 'Qué hace',
    helps: 'Puede ayudar con',
    limit: 'Tenga en cuenta',
    open: 'Abrir la página oficial',
    newTab: '(se abre en una pestaña nueva)',
    save: 'Guardar',
    saved: 'Guardado en su cuenta',
    saving: 'Guardando…',
    signIn: 'Inicie sesión para guardarlos',
    failed: 'No se pudo guardar. Inténtelo de nuevo.',
    unavailable: 'No se puede guardar en este momento. Los enlaces siguen funcionando.',
    note: 'No he contactado a nadie por usted y no puedo saber si usted califica. Revise cada página.',
  },
} as const;

// The two court pages are in the saveable official catalog. Their description and
// limit lines are the two parts of the catalog summary; the "may help with" lines
// were written for these cards. Kept here so a card never waits on the network.
const COURTS: Record<Language, readonly Card[]> = {
  en: [
    {
      sourceId: 'off-ga-courts',
      title: 'Georgia Courts',
      official: 'Judicial Council of Georgia / Georgia Courts',
      url: 'https://georgiacourts.gov/',
      description:
        'The Georgia Courts website publishes court information, forms and self-help resources for the public, including how to find a court and understand common court processes.',
      bestFor: 'Finding a Georgia court and self-help information.',
      limitation: 'It cannot tell you what will happen in a specific case.',
    },
    {
      sourceId: 'off-ne-courts',
      title: 'Nebraska Judicial Branch',
      official: 'Nebraska Judicial Branch',
      url: 'https://supremecourt.nebraska.gov/',
      description:
        'The Nebraska Judicial Branch publishes court information, forms and self-help resources, including material about court records and asking a court about record relief.',
      bestFor: 'Nebraska court information, forms and records guidance.',
      limitation: 'Filing rules and eligibility are set by Nebraska law and the court.',
    },
  ],
  es: [
    {
      sourceId: 'off-ga-courts',
      title: 'Georgia Courts',
      official: 'Judicial Council of Georgia / Georgia Courts',
      url: 'https://georgiacourts.gov/',
      description:
        'El sitio web de los Tribunales de Georgia publica información, formularios y recursos de autoayuda para el público, incluido cómo encontrar un tribunal y entender procesos judiciales comunes.',
      bestFor: 'Encontrar un tribunal de Georgia e información de autoayuda.',
      limitation: 'No puede decirle qué pasará en un caso específico.',
      pageNote: 'Página en inglés.',
    },
    {
      sourceId: 'off-ne-courts',
      title: 'Nebraska Judicial Branch',
      official: 'Nebraska Judicial Branch',
      url: 'https://supremecourt.nebraska.gov/',
      description:
        'La Rama Judicial de Nebraska publica información, formularios y recursos de autoayuda, incluido material sobre registros judiciales y cómo pedir al tribunal un alivio del registro.',
      bestFor: 'Información, formularios y orientación sobre registros en los tribunales de Nebraska.',
      limitation: 'Las reglas de presentación y la elegibilidad las establece la ley de Nebraska y el tribunal.',
      pageNote: 'Página en inglés.',
    },
  ],
};

/** Directory pages by saved id, found by an address fragment that is the same in both languages. */
const DIRECTORY: Record<string, string> = {
  'dir-lsc': 'lsc.gov',
  'dir-lawhelp': 'lawhelp.org',
  'dir-usagov': 'usa.gov/legal-aid',
  'dir-ftc': '.ftc.gov',
  'dir-eeoc': 'eeoc.gov',
  'dir-cleanslate': 'cleanslate',
};

function cardsFor(topic: ResourceTopic, lang: Language): Card[] {
  const copy = LEGAL_SUPPORT_COPY[lang];
  const entries = [...copy.directories, ...copy.records];
  const directory = (...ids: string[]): Card[] =>
    ids.flatMap((sourceId) => {
      const entry = entries.find((item) => item.url.includes(DIRECTORY[sourceId]!));
      return entry === undefined ? [] : [{ ...entry, sourceId }];
    });
  if (isReferralTopic(topic)) {
    const pages = referralPagesFor(topic).map((page) => ({ ...page[lang], sourceId: page.sourceId }));
    const aid = topic === 'other' ? ['dir-lsc', 'dir-lawhelp', 'dir-usagov'] : ['dir-lawhelp', 'dir-lsc'];
    return [...pages, ...directory(...aid)];
  }
  // The American Bar Association pages are left out while its site is down.
  if (topic === 'records') return directory('dir-ftc', 'dir-eeoc', 'dir-cleanslate');
  if (topic === 'court') return [...COURTS[lang], ...directory('dir-lawhelp')];
  return directory('dir-lsc', 'dir-lawhelp', 'dir-usagov');
}

/** One list for everything asked about, with no page twice. */
function cardsForAll(topics: readonly ResourceTopic[], lang: Language): Card[] {
  const cards = topics.flatMap((topic) => cardsFor(topic, lang));
  return cards.filter((card, index) => cards.findIndex((other) => other.sourceId === card.sourceId) === index);
}

type Also = ResourceTopic | readonly ResourceTopic[] | undefined;

/** Every topic asked about: none of them is left off the list. */
const withAlso = (topic: ResourceTopic, also: Also): ResourceTopic[] => [topic, ...(also === undefined ? [] : [also].flat())];

/** The names on screen, so the conversation model can be told what the person sees. */
export const resourceNames = (topic: ResourceTopic, also?: Also): string[] =>
  cardsForAll(withAlso(topic, also), 'en').map((card) => card.title);

export default function MyraResources({ topic, also }: { topic: ResourceTopic; also?: Also }): JSX.Element {
  const headingId = useId();
  const { lang } = useI18n();
  const copy = COPY[lang];
  const saved = useSavedResources(true);

  // Saving counts towards the action plan, so progress on screen is read again.
  useEffect(() => {
    if (saved.changed !== null) notePlanRecorded();
  }, [saved.changed, saved.items]);

  const isSaved = (sourceId: string) => saved.items.some((item) => item.sourceId === sourceId);

  return (
    <section className="myra-resources" aria-labelledby={headingId}>
      <h3 id={headingId}>{copy.heading}</h3>
      {withAlso(topic, also).map((subject) =>
        isReferralTopic(subject) ? (
          <p key={subject} className="myra-resources-topic">
            {TOPIC_COPY[lang][subject].note}
          </p>
        ) : null,
      )}
      <ul>
        {cardsForAll(withAlso(topic, also), lang).map((card) => (
          <li key={card.sourceId}>
            <h4>{card.title}</h4>
            <p className="myra-resources-org">{card.official}</p>
            <p>
              <strong>{copy.does}:</strong> <span>{card.description}</span>
            </p>
            <p>
              <strong>{copy.helps}:</strong> <span>{card.bestFor}</span>
            </p>
            <p>
              <strong>{copy.limit}:</strong> <span>{card.limitation}</span>
            </p>
            {card.pageNote !== undefined ? <p className="myra-resources-org">{card.pageNote}</p> : null}
            <p className="myra-resources-actions">
              <a href={card.url} target="_blank" rel="noopener noreferrer">
                {copy.open} <span className="visually-hidden">{copy.newTab}</span>
              </a>
              {saved.status === 'ready' ? (
                isSaved(card.sourceId) ? (
                  <span role="status">{copy.saved}</span>
                ) : (
                  <button
                    type="button"
                    className="button-secondary"
                    aria-label={`${copy.save}: ${card.title}`}
                    aria-disabled={saved.busy.has(card.sourceId)}
                    onClick={() => saved.save(card.sourceId)}
                  >
                    {saved.busy.has(card.sourceId) ? copy.saving : copy.save}
                  </button>
                )
              ) : null}
            </p>
          </li>
        ))}
      </ul>
      {saved.status === 'signed-out' ? (
        <p>
          <a href="/account">{copy.signIn}</a>
        </p>
      ) : null}
      {saved.status === 'unavailable' ? <p role="status">{copy.unavailable}</p> : null}
      {saved.failed ? <p role="alert">{copy.failed}</p> : null}
      {topic === 'child-support' ? <ChildSupportNotes /> : null}
      <p className="myra-resources-note">{copy.note}</p>
    </section>
  );
}
