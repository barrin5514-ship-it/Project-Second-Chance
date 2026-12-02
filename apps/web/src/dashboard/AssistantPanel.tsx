import { useState } from 'react';

interface Topic {
  id: string;
  question: string;
  answer: string;
}

/** Pre-written guidance. No AI service is called from the dashboard. */
export const ASSISTANT_TOPICS: readonly Topic[] = [
  {
    id: 'review',
    question: 'What does the review screen show?',
    answer:
      'It shows details that might be in your document, each with the page it came from. You check each one: confirm it, correct it, or say it is not there. Your corrections are kept separately from what was originally found.',
  },
  {
    id: 'pages',
    question: 'Why were some pages not read?',
    answer:
      'Some pages are pictures of text, like scans, or use text this tool cannot read reliably. Rather than guess, I hold those pages back and tell you which ones they are, so you can read them yourself.',
  },
  {
    id: 'deadline',
    question: 'Is a date in my notice a deadline?',
    answer:
      'Not necessarily. I show dates exactly as they are written in the document, but I do not work out deadlines or tell you what a date means for you. A legal aid organization or a qualified lawyer can help with that.',
  },
  {
    id: 'privacy',
    question: 'What happens to my information?',
    answer:
      'This preview uses fictional data only. Nothing is uploaded, sent or filed, and real documents cannot be added here.',
  },
];

interface AssistantPanelProps {
  /** Heading level used by the surrounding page. */
  compact?: boolean;
}

/**
 * Myra's guidance panel, shared by the dedicated assistant page and the
 * floating assistant. Answers are pre-written; nothing leaves the browser.
 */
export default function AssistantPanel({ compact = false }: AssistantPanelProps): JSX.Element {
  const [asked, setAsked] = useState<string[]>([]);

  const ask = (id: string) => setAsked((prev) => [...prev.filter((x) => x !== id), id]);

  return (
    <div className={`assistant-panel${compact ? ' is-compact' : ''}`}>
      <p className="assistant-boundary">
        I&rsquo;m an AI guide. My answers here are pre-written: I&rsquo;m not connected to an AI service on this page,
        and I can&rsquo;t give legal advice.
      </p>
      <div className="assistant-topics" role="group" aria-label="Questions you can ask">
        {ASSISTANT_TOPICS.map((topic) => (
          <button key={topic.id} type="button" className="assistant-topic" onClick={() => ask(topic.id)}>
            {topic.question}
          </button>
        ))}
      </div>
      <div role="log" aria-live="polite" aria-label="Conversation with Myra" className="assistant-log">
        {asked.length === 0 ? (
          <p className="assistant-empty">Choose a question above and I&rsquo;ll answer here.</p>
        ) : (
          asked.map((id) => {
            const topic = ASSISTANT_TOPICS.find((t) => t.id === id)!;
            return (
              <div key={id} className="assistant-exchange">
                <p className="assistant-question">
                  <span className="visually-hidden">You asked: </span>
                  {topic.question}
                </p>
                <p className="assistant-answer">
                  <span className="visually-hidden">Myra: </span>
                  {topic.answer}
                </p>
              </div>
            );
          })
        )}
      </div>
      <p className="assistant-boundary">
        <a href="/myra">Open full Myra guidance</a> for local synthetic legal sources and, with your explicit
        permission, details from one of your cases. Nothing is sent to an AI service.
      </p>
    </div>
  );
}
