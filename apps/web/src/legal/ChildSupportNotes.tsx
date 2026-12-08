/**
 * What the official Georgia and Nebraska pages say about changing a child
 * support order, past-due support and trouble paying. Each line links the page
 * it comes from; nothing is calculated or decided.
 */
import { useId } from 'react';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';
import { CHILD_SUPPORT_NOTES, CHILD_SUPPORT_SOURCES, NOTE_SUBJECTS, type NoteSubject } from './childSupportFacts';
import './supportNotes.css';

const COPY: Record<
  Language,
  { heading: string; intro: string; source: string; newTab: string; subjects: Record<NoteSubject, string> }
> = {
  en: {
    heading: 'What the official pages say',
    intro:
      'Read on the official pages on 8 December 2026. They are not legal advice or advice about your case, and rules can change. Check the page.',
    source: 'Official page',
    newTab: '(opens in a new tab)',
    subjects: { change: 'Changing an order', 'past-due': 'Past-due support', trouble: 'If paying is hard' },
  },
  es: {
    heading: 'Lo que dicen las páginas oficiales',
    intro:
      'Leído en las páginas oficiales el 8 de diciembre de 2026. No es asesoría legal ni un consejo sobre su caso, y las reglas pueden cambiar. Revise la página. Las páginas están en inglés.',
    source: 'Página oficial',
    newTab: '(se abre en una pestaña nueva)',
    subjects: { change: 'Cambiar una orden', 'past-due': 'Manutención atrasada', trouble: 'Si le cuesta pagar' },
  },
};

export default function ChildSupportNotes(): JSX.Element {
  const headingId = useId();
  const { lang } = useI18n();
  const copy = COPY[lang];

  return (
    <section className="support-notes" aria-labelledby={headingId}>
      <h3 id={headingId}>{copy.heading}</h3>
      <p>{copy.intro}</p>
      {NOTE_SUBJECTS.map((subject) => (
        <div key={subject}>
          <h4>{copy.subjects[subject]}</h4>
          <ul>
            {CHILD_SUPPORT_NOTES.filter((note) => note.subject === subject).map((note) => (
              <li key={note.en}>
                <strong>{note.source.startsWith('ga') ? 'Georgia' : 'Nebraska'}: </strong>
                {note[lang]}{' '}
                <a
                  href={CHILD_SUPPORT_SOURCES[note.source].url}
                  title={CHILD_SUPPORT_SOURCES[note.source].title}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {copy.source}
                  <span className="visually-hidden">
                    : {CHILD_SUPPORT_SOURCES[note.source].title} {copy.newTab}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
