import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  createSimulatedConversationClient,
  SIMULATED_PROVIDER_ID,
  type MyraConversationClient,
  type MyraConversationTurn,
} from '../myra/myraConversationClient';
import { subscribeSessionChange } from '../session/sessionSignal';

interface Topic {
  id: string;
  question: string;
  answer: string;
}

/** Pre-written guidance and a local simulation. The text guide calls no external service. */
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
      'This text guide uses pre-written answers or a simulation in this browser. It does not use your microphone or send your messages to Anam. The optional live avatar is separate: if you consent and start it, Anam receives your microphone audio. The live avatar does not read your case details.',
  },
];

interface ChatEntry {
  readonly role: 'you' | 'myra';
  readonly text: string;
}

const MAX_QUESTION = 200;
const MAX_HISTORY = 8;

export interface AssistantPanelProps {
  /** Heading level used by the surrounding page. */
  compact?: boolean;
  /** Injected by tests; defaults to the deterministic local simulation. */
  conversation?: MyraConversationClient;
}

/**
 * Myra's guidance panel, shared by the dedicated assistant page and the
 * floating assistant. The quick answers are pre-written. The optional chat is
 * a deterministic, local simulation: it makes no request and never contacts an
 * AI provider.
 */
export default function AssistantPanel({ compact = false, conversation }: AssistantPanelProps): JSX.Element {
  const [asked, setAsked] = useState<string[]>([]);
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const chatHintId = useId();
  const replyGeneration = useRef(0);
  const simulated = useMemo(
    () => conversation ?? createSimulatedConversationClient({ delayMs: 350 }),
    [conversation],
  );

  // A sign-in/sign-out can happen without this panel unmounting (the sitewide
  // helper is a persistent sibling of the account page). Clear private draft
  // and conversation state, and refuse a reply that was already in flight.
  useEffect(
    () =>
      subscribeSessionChange(() => {
        replyGeneration.current += 1;
        setAsked([]);
        setChat([]);
        setQuery('');
        setError(null);
        setBusy(false);
      }),
    [],
  );

  const ask = (id: string) => setAsked((prev) => [...prev.filter((x) => x !== id), id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const question = query.trim();
    if (busy || question.length < 2 || question.length > MAX_QUESTION) return;
    const generation = replyGeneration.current;
    const history: MyraConversationTurn[] = chat
      .slice(-MAX_HISTORY)
      .map((entry) => ({ role: entry.role === 'you' ? 'user' : 'assistant', content: entry.text }));

    setChat((current) => [...current, { role: 'you', text: question }]);
    setQuery('');
    setError(null);
    setBusy(true);
    try {
      const reply = await simulated.converse({ question, history, jurisdiction: 'GA' });
      if (generation !== replyGeneration.current) return;
      if (reply === null) {
        setChat((current) => [
          ...current,
          {
            role: 'myra',
            text: `Myra could not produce a simulated reply. Nothing was sent anywhere. Please try a shorter question, or choose one of the questions above.`,
          },
        ]);
        setError('The simulated reply was unavailable. Your question stayed on this page.');
      } else if (reply.providerId !== SIMULATED_PROVIDER_ID || reply.simulated !== true) {
        // Defensive: a real provider result must never be displayed from a
        // panel labelled as a local simulation without a separate disclosure.
        setChat((current) => [
          ...current,
          {
            role: 'myra',
            text: 'This panel only shows simulated replies. No provider answer was displayed.',
          },
        ]);
        setError('A non-simulated reply was refused by the local preview.');
      } else {
        setChat((current) => [...current, { role: 'myra', text: reply.text }]);
      }
    } catch {
      if (generation !== replyGeneration.current) return;
      setChat((current) => [
        ...current,
        {
          role: 'myra',
          text: 'Myra could not produce a simulated reply. Nothing was sent anywhere. Please try again.',
        },
      ]);
      setError('The simulated reply was unavailable. Your question stayed on this page.');
    } finally {
      if (generation === replyGeneration.current) {
        setBusy(false);
        inputRef.current?.focus();
      }
    }
  };

  const empty = asked.length === 0 && chat.length === 0;

  return (
    <div className={`assistant-panel${compact ? ' is-compact' : ''}`}>
      <p className="assistant-boundary">
        I&rsquo;m an AI guide. My quick answers here are pre-written: I&rsquo;m not connected to an AI service on
        this page, and I can&rsquo;t give legal advice. The optional chat below is also a local simulation.
      </p>
      <div className="assistant-topics" role="group" aria-label="Questions you can ask">
        {ASSISTANT_TOPICS.map((topic) => (
          <button key={topic.id} type="button" className="assistant-topic" onClick={() => ask(topic.id)}>
            {topic.question}
          </button>
        ))}
      </div>
      <div role="log" aria-live="polite" aria-label="Conversation with Myra" className="assistant-log">
        {empty ? (
          <p className="assistant-empty">Choose a question above, or type a question below, and I&rsquo;ll answer here.</p>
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
        {chat.map((entry, index) => (
          <div key={`chat-${index}`} className="assistant-exchange">
            <p className={entry.role === 'you' ? 'assistant-question' : 'assistant-answer'}>
              <span className="visually-hidden">{entry.role === 'you' ? 'You asked: ' : 'Myra: '}</span>
              {entry.text}
            </p>
          </div>
        ))}
      </div>

      <form className="assistant-chat" aria-label="Ask Myra a simulated question" onSubmit={(event) => void submit(event)}>
        <label htmlFor={inputId}>Type a question for the simulated Myra</label>
        <div className="assistant-chat-row">
          <input
            ref={inputRef}
            id={inputId}
            value={query}
            maxLength={MAX_QUESTION}
            autoComplete="off"
            placeholder="For example: what does a notice usually say?"
            aria-describedby={chatHintId}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="submit" disabled={busy || query.trim().length < 2}>
            {busy ? 'Myra is replying…' : 'Send'}
          </button>
        </div>
        <p id={chatHintId} className="assistant-chat-note">
          Simulated chat: replies are pre-scripted on this device. No AI service is connected for this text guide, and
          nothing you type here leaves this page. The optional live Anam avatar above is separate.
        </p>
        {error !== null ? (
          <p role="alert" className="assistant-chat-error">
            {error}
          </p>
        ) : null}
      </form>

      <p className="assistant-boundary">
        <a href="/myra">Open full Myra guidance</a> for local synthetic legal sources and, with your explicit
        permission, details from one of your cases. This text guide does not send anything to an AI service. The
        optional live Anam avatar above is separate.
      </p>
    </div>
  );
}
