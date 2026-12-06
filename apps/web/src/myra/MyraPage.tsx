import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { accountClient, type AccountClient } from '../account/accountClient';
import { casesClient, type CasesClient, type PrivateCase } from '../cases/casesClient';
import { subscribeSessionChange } from '../session/sessionSignal';
import { announceMyraConsentChange, subscribeMyraConsentChange } from './myraConsentSignal';
import { createMyraClient, type MyraClient, type MyraReply } from './myraClient';
import AnamMyraPanel from './AnamMyraPanel';
import { useCompanion } from '../shell/companionContext';
import {
  toSingleLineQuestion,
  type MyraConversationClient,
  type MyraConversationReply,
  type MyraConversationTurn,
} from './myraConversationClient';
import '../dashboard/dashboard.css';

export interface MyraPageProps {
  account?: Pick<AccountClient, 'me'>;
  cases?: Pick<CasesClient, 'listCases'>;
  client?: MyraClient;
  /** Multi-turn client. When present, the page offers a conversation mode alongside single-question guidance. */
  conversation?: MyraConversationClient;
}

type ChatMode = 'guidance' | 'conversation';

// Matches the history bound POST /api/myra/conversation accepts.
const MAX_HISTORY_TURNS = 8;

type LoadState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error' }
  | { kind: 'ready'; cases: PrivateCase[]; consent: boolean; sessionVerified: boolean };

interface ChatMessage {
  readonly role: 'you' | 'myra';
  readonly text: string;
  readonly reply?: MyraReply;
  readonly conversation?: MyraConversationReply;
  /** A question whose reply failed; kept visible but not sent as history. */
  readonly unanswered?: boolean;
}

const PROMPT_SUGGESTIONS = [
  'What can I do next?',
  'What does this notice mean?',
  'Where can I find help?',
] as const;

export default function MyraPage({ account = accountClient, cases = casesClient, client, conversation }: MyraPageProps): JSX.Element {
  const myra = useMemo(() => client ?? createMyraClient({ fetch: (input, init) => fetch(input, init), csrf: () => accountClient.csrf() }), [client]);
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [caseId, setCaseId] = useState('');
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [consentPending, setConsentPending] = useState(false);
  const consentPendingRef = useRef(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<ChatMode>('guidance');
  const transcriptGeneration = useRef(0);
  const sendSeq = useRef(0);
  const queryRef = useRef<HTMLTextAreaElement | null>(null);
  const logId = useId();
  const { inShell, companionActive, openCompanion } = useCompanion();
  const queryId = useId();
  const logRef = useRef<HTMLDivElement | null>(null);
  const userRef = useRef<string | null>(null);
  const sessionReferenceRef = useRef<string | null>(null);
  const sessionVerifiedRef = useRef(false);
  const sessionGeneration = useRef(0);
  const consentGeneration = useRef(0);
  const validationSeq = useRef(0);
  const consentValidationSeq = useRef(0);

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const user = await account.me();
        if (!current) return;
        if (user === null) {
          setState({ kind: 'signed-out' });
          return;
        }
        const owned = await cases.listCases();
        const consent = (await myra.getConsent()) === true;
        if (!current) return;
        const reference = await myra.sessionReference();
        if (!current) return;
        // Initial UI state must not be committed if the account/session changed
        // while the multi-request load was in flight.
        const finalUser = await account.me();
        if (!current) return;
        if (finalUser === null || finalUser.id !== user.id) {
          userRef.current = null;
          sessionReferenceRef.current = null;
          sessionVerifiedRef.current = false;
          setState({ kind: 'signed-out' });
          return;
        }
        const finalReference = await myra.sessionReference();
        if (!current) return;
        if (finalReference !== reference) {
          userRef.current = null;
          sessionReferenceRef.current = null;
          sessionVerifiedRef.current = false;
          setState({ kind: 'error' });
          return;
        }
        const finalConsent = await myra.getConsent();
        if (!current) return;
        if (finalConsent === null) {
          setState({ kind: 'error' });
          return;
        }
        userRef.current = user.id;
        sessionReferenceRef.current = finalReference;
        const sessionVerified = finalReference !== null;
        sessionVerifiedRef.current = sessionVerified;
        setState({ kind: 'ready', cases: owned, consent: sessionVerified && finalConsent, sessionVerified });
        if (!sessionVerified) {
          setNotice(
            'Your sign-in session could not be verified, so document permission is off. Reload this page before granting access again.',
          );
        }
        setCaseId(owned[0]?.id ?? '');
      } catch {
        if (current) setState({ kind: 'error' });
      }
    })();
    return () => {
      current = false;
    };
  }, [account, cases, myra]);

  useEffect(() => {
    logRef.current?.scrollTo?.({ top: logRef.current.scrollHeight });
  }, [messages]);

  useEffect(() => {
    if (state.kind !== 'ready') return;
    let current = true;
    const check = async () => {
      const sequence = (validationSeq.current += 1);
      try {
        const user = await account.me();
        if (!current || sequence !== validationSeq.current) return;
        if (user === null || user.id !== userRef.current) {
          userRef.current = null;
          sessionReferenceRef.current = null;
          sessionVerifiedRef.current = false;
          sessionGeneration.current += 1;
          consentGeneration.current += 1;
          setBusy(false);
          setMessages([]);
          setState({ kind: 'signed-out' });
          return;
        }
        const currentReference = await myra.sessionReference();
        if (!current || sequence !== validationSeq.current) return;
        const previousReference = sessionReferenceRef.current;
        if (
          previousReference === null ||
          currentReference === null ||
          currentReference !== previousReference
        ) {
          sessionReferenceRef.current = currentReference;
          sessionGeneration.current += 1;
          consentGeneration.current += 1;
          setBusy(false);
          setMessages([]);
          setQuery('');
          const sessionVerified = currentReference !== null;
          sessionVerifiedRef.current = sessionVerified;
          setNotice(
            sessionVerified
              ? 'Your sign-in session changed. This conversation was cleared. Grant document permission again if you want Myra to use confirmed details.'
              : 'Your sign-in session could not be verified. The conversation and draft were cleared, and document permission is off.',
          );
          setState((ready) =>
            ready.kind === 'ready' ? { ...ready, consent: false, sessionVerified } : ready,
          );
        }
      } catch {
        if (!current || sequence !== validationSeq.current) return;
        userRef.current = null;
        sessionReferenceRef.current = null;
        sessionVerifiedRef.current = false;
        sessionGeneration.current += 1;
        consentGeneration.current += 1;
        setBusy(false);
        setMessages([]);
        setState({ kind: 'error' });
      }
    };
    const unsubscribe = subscribeSessionChange(() => void check());
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(() => void check(), 60_000);
    return () => {
      current = false;
      unsubscribe();
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, [account, state.kind]);

  useEffect(() => {
    if (state.kind !== 'ready') return;
    let current = true;
    const setPending = (pending: boolean) => {
      consentPendingRef.current = pending;
      setConsentPending(pending);
    };
    const revalidateConsent = async () => {
      const sequence = (consentValidationSeq.current += 1);
      const sessionAtStart = sessionGeneration.current;
      const referenceAtStart = sessionReferenceRef.current;
      // An external consent signal invalidates all replies in flight before the
      // server read completes; fail closed and block new sends until the
      // current state is known.
      consentGeneration.current += 1;
      setPending(true);
      setBusy(false);
      try {
        const granted = await myra.getConsent();
        if (!current || sequence !== consentValidationSeq.current) return;
        setPending(false);
        if (
          granted === null ||
          sessionAtStart !== sessionGeneration.current ||
          referenceAtStart !== sessionReferenceRef.current
        ) {
          consentGeneration.current += 1;
          setMessages([]);
          setQuery('');
          setState((ready) => (ready.kind === 'ready' ? { ...ready, consent: false } : ready));
          setNotice('Myra could not verify document permission. This conversation was cleared and permission is off.');
          return;
        }
        setBusy(false);
        if (!granted) {
          consentGeneration.current += 1;
          setMessages([]);
          setQuery('');
          setNotice('Myra document permission was revoked in another tab. This conversation was cleared.');
        }
        setState((ready) =>
          ready.kind === 'ready' ? { ...ready, consent: granted && ready.sessionVerified } : ready,
        );
      } catch {
        if (!current || sequence !== consentValidationSeq.current) return;
        setPending(false);
        consentGeneration.current += 1;
        setMessages([]);
        setQuery('');
        setBusy(false);
        setState((ready) => (ready.kind === 'ready' ? { ...ready, consent: false } : ready));
      }
    };
    const unsubscribe = subscribeMyraConsentChange(() => void revalidateConsent());
    return () => {
      current = false;
      setPending(false);
      unsubscribe();
    };
  }, [myra, state.kind]);

  const grant = async () => {
    const generationAtStart = sessionGeneration.current;
    const verifiedAtStart = sessionVerifiedRef.current;
    setConsentBusy(true);
    setConsentError(null);
    const granted = await myra.grantConsent();
    setConsentBusy(false);
    if (!verifiedAtStart || !sessionVerifiedRef.current || generationAtStart !== sessionGeneration.current) {
      setConsentError('Your sign-in session changed before permission was saved. Grant permission again after verification.');
      return;
    }
    if (!granted) {
      setConsentError('Myra could not save your permission right now. This text request was not sent to an external provider.');
      return;
    }
    consentGeneration.current += 1;
    setState((current) =>
      current.kind === 'ready' ? { ...current, consent: true, sessionVerified: current.sessionVerified } : current,
    );
    announceMyraConsentChange();
  };

  const revoke = async () => {
    setConsentBusy(true);
    setConsentError(null);
    const revoked = await myra.revokeConsent();
    setConsentBusy(false);
    if (!revoked) {
      setConsentError('Myra could not revoke your permission right now. Try again.');
      return;
    }
    consentGeneration.current += 1;
    sessionGeneration.current += 1;
    setMessages([]);
    setNotice(
      'Permission revoked. Myra will not use details from your documents. This conversation was cleared from the page.',
    );
    setState((current) => (current.kind === 'ready' ? { ...current, consent: false } : current));
    announceMyraConsentChange();
  };

  const resetTranscript = () => {
    transcriptGeneration.current += 1;
    setBusy(false);
    setMessages([]);
  };

  const chooseMode = (next: ChatMode) => {
    if (next === mode) return;
    resetTranscript();
    setQuery('');
    setNotice(null);
    setMode(next);
  };

  const submit = async () => {
    const trimmed = (mode === 'conversation' ? toSingleLineQuestion(query) : query).trim();
    if (trimmed.length < 2 || busy || consentPendingRef.current) return;
    const generation = sessionGeneration.current;
    const consentAtSend = consentGeneration.current;
    const transcriptAtSend = transcriptGeneration.current;
    const userIdAtSend = userRef.current;
    const caseContext =
      state.kind === 'ready' && state.consent && state.sessionVerified && caseId !== '' ? { caseId } : {};
    const stale = () =>
      generation !== sessionGeneration.current ||
      consentAtSend !== consentGeneration.current ||
      transcriptAtSend !== transcriptGeneration.current ||
      userIdAtSend === null ||
      userIdAtSend !== userRef.current;
    const sequence = (sendSeq.current += 1);
    // Only the latest send may end the busy state; an older reply that resolves
    // after a reset must not unlock a newer pending one.
    const settle = () => {
      if (sequence === sendSeq.current) setBusy(false);
    };
    const question: ChatMessage = { role: 'you', text: trimmed };
    setQuery('');
    setBusy(true);
    setNotice(null);
    setMessages((current) => [...current, question]);

    if (mode === 'conversation' && conversation !== undefined) {
      const history: MyraConversationTurn[] = messages
        .filter((message) => message.role === 'myra' ? message.conversation !== undefined : !message.unanswered)
        .map((message): MyraConversationTurn => ({ role: message.role === 'you' ? 'user' : 'assistant', content: message.text }))
        .slice(-MAX_HISTORY_TURNS);
      let answer: MyraConversationReply | null;
      try {
        answer = await conversation.converse({ question: trimmed, jurisdiction: 'GA', history, ...caseContext });
      } catch {
        answer = null;
      }
      settle();
      if (stale()) return;
      if (answer === null) {
        setMessages((current) => [
          ...current.map((message) => (message === question ? { ...message, unanswered: true } : message)),
          {
            role: 'myra',
            text: 'Myra could not get a reply in this simulated preview. This text request was not sent to an AI provider. Your question was put back in the box so you can try again.',
          },
        ]);
        setQuery((current) => (current === '' ? trimmed : current));
      } else {
        setMessages((current) => [...current, { role: 'myra', text: answer.text, conversation: answer }]);
      }
      queryRef.current?.focus();
      return;
    }

    const reply = await myra.guidance({ query: trimmed, jurisdiction: 'GA', ...caseContext });
    settle();
    if (stale()) return;
    if (reply === null) {
      setMessages((current) => [
        ...current,
        {
          role: 'myra',
          text: 'I could not receive or validate a response from the local guidance service. This text request was not sent to an external AI provider. Check the original document and try again.',
        },
      ]);
      return;
    }
    setMessages((current) => [...current, { role: 'myra', text: reply.text, reply }]);
  };

  const send = (event: FormEvent) => {
    event.preventDefault();
    void submit();
  };

  // The conversation route rejects control characters, so conversation
  // questions are single-line: Enter sends, Shift+Enter adds nothing, and
  // pasted line breaks become spaces.
  const onQueryKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mode !== 'conversation' || event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!event.shiftKey) void submit();
  };

  const onQueryChange = (value: string) =>
    setQuery(mode === 'conversation' ? toSingleLineQuestion(value) : value);

  if (state.kind === 'loading') {
    return (
      <main className="myra-auth-page">
        <section className="myra-auth-card">
          <p role="status">Loading Myra…</p>
        </section>
      </main>
    );
  }
  if (state.kind === 'signed-out') {
    return (
      <main className="myra-auth-page">
        <section className="myra-auth-card">
          <p className="myra-auth-kicker">Your guide · local synthetic demonstration</p>
          <h1>Sign in to talk with Myra</h1>
          <p>Myra uses only synthetic account and document information in this local demonstration.</p>
          <a className="myra-auth-link" href="/account">Go to sign in</a>
          <a className="myra-auth-secondary" href="/">Back to the foundation page</a>
        </section>
      </main>
    );
  }
  if (state.kind === 'error') {
    return (
      <main className="myra-auth-page">
        <section className="myra-auth-card">
          <p className="myra-auth-kicker">Local demonstration</p>
          <h1>Myra is unavailable</h1>
          <p role="alert">The local guidance service could not be checked. This conversation was cleared. This text request was not sent to an external AI provider.</p>
          <a className="myra-auth-link" href="/dashboard">Open the dashboard preview</a>
        </section>
      </main>
    );
  }

  const selectedCase = state.cases.find((item) => item.id === caseId);
  return (
    <main className="myra-page">
      <header className="dash-card">
        <h1>Myra guidance</h1>
        <p role="note" className="myra-note">
          Local text guidance · optional live Anam avatar (separate) · legal information, not legal advice
        </p>
        <p>
          Myra can answer general questions from labelled synthetic legal sources. If you give explicit permission, she
          can also use only the details you reviewed and confirmed for one of your cases. You can revoke that
          permission at any time.
        </p>
      </header>

      <section className="dash-card" aria-labelledby={`${logId}-consent`}>
        <h2 id={`${logId}-consent`}>Document guidance permission</h2>
        <p>
          {mode === 'conversation'
            ? state.consent
              ? 'Permission is ON for this account. It is remembered for your account until you revoke it. Single-question guidance answers use only the currently selected case’s confirmed details. The simulated conversation preview does not read your confirmed details.'
              : 'Permission is OFF. It is remembered for your account until you revoke it. Myra will not use details from your documents. The simulated conversation preview does not read your confirmed details either way.'
            : state.consent
              ? 'Permission is ON for this account. It is remembered for your account until you revoke it. Each answer uses only the currently selected case’s confirmed details.'
               : 'Permission is OFF. It is remembered for your account until you revoke it. Myra will not use details from your documents. When you grant it, each answer uses only the currently selected case.'}
        </p>
        <label>
          Case for document guidance
          <select value={caseId} onChange={(event) => setCaseId(event.target.value)} disabled={state.cases.length === 0}>
            {state.cases.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {state.cases.length === 0 ? (
          <p>
            You have no cases yet. <a href="/cases">Create a synthetic case first</a> if you want document guidance.
          </p>
        ) : null}
        {selectedCase !== undefined ? (
          <p className="dash-sidebar-note">Selected: {selectedCase.label}</p>
        ) : null}
        <div className="field-actions">
          {state.consent ? (
            <button type="button" disabled={consentBusy} onClick={() => void revoke()}>
              Revoke permission and clear this conversation
            </button>
          ) : (
            <button
              type="button"
              disabled={consentBusy || !state.sessionVerified || state.cases.length === 0}
              onClick={() => void grant()}
            >
              Allow Myra to use confirmed details from my cases
            </button>
          )}
        </div>
        {consentError !== null ? (
          <p role="alert" className="review-alert">
            {consentError}
          </p>
        ) : null}
        {notice !== null ? (
          <p role="status" className="review-status">
            {notice}
          </p>
        ) : null}
      </section>

      <section className="dash-card" aria-labelledby={`${logId}-chat`}>
        <h2 id={`${logId}-chat`}>Talk with Myra</h2>
        {inShell ? (
          // One live Myra panel everywhere: inside the shell the companion owns
          // it, so a session started from this page survives navigation.
          <>
            <p className="dash-sidebar-note" role="note">
              {companionActive
                ? 'A live Myra session is open in the Myra video companion at the edge of the screen. It keeps running while you move between pages; use its End live conversation control to stop it.'
                : 'The live avatar runs in the Myra video companion at the edge of the screen, so a conversation you start keeps running while you move between pages. Nothing starts until you tick consent and press Start there.'}
            </p>
            <div className="field-actions">
              <button type="button" onClick={openCompanion}>
                {companionActive ? 'Show the Myra video companion' : 'Open the Myra video companion'}
              </button>
            </div>
          </>
        ) : (
          <AnamMyraPanel />
        )}
        <p className="dash-sidebar-note">
          The live avatar is provided by Anam AI Ltd. It sends microphone audio to Anam only after you consent and
          press Start; your camera stays off. Anam&rsquo;s Privacy Policy and Terms of Service links are in the live panel.
          The live avatar and this text conversation are separate; the avatar does not automatically read your
          confirmed case details.
        </p>
        {conversation !== undefined ? (
          <fieldset className="myra-mode">
            <legend>How to talk with Myra</legend>
            <label>
              <input
                type="radio"
                name={`${logId}-mode`}
                value="guidance"
                checked={mode === 'guidance'}
                onChange={() => chooseMode('guidance')}
              />{' '}
              Single question (local guidance service)
            </label>
            <label>
              <input
                type="radio"
                name={`${logId}-mode`}
                value="conversation"
                checked={mode === 'conversation'}
                onChange={() => chooseMode('conversation')}
              />{' '}
              Conversation preview (simulated)
            </label>
          </fieldset>
        ) : null}
        {mode === 'conversation' ? (
          <>
            <p role="note" aria-label="Simulated conversation" className="myra-note">
              Simulated conversation preview: Myra&rsquo;s replies here are pre-scripted on this device. This local
              text simulation is local: no AI provider is used, and your messages are not sent anywhere. The optional
              live Anam avatar above is separate.
            </p>
            <p className="dash-sidebar-note">
              {state.consent && selectedCase !== undefined
                ? `Document context: on for ${selectedCase.label}. This simulated preview does not read your confirmed details.`
                : 'Document context: off. Myra will not use details from your documents in this conversation.'}
            </p>
          </>
        ) : null}
        <div
          className="assistant-log"
          role="log"
          aria-live="polite"
          aria-label="Conversation with Myra"
          aria-busy={busy}
          ref={logRef}
        >
          {messages.length === 0 ? <p>Ask a question to begin. Try: “{PROMPT_SUGGESTIONS[0]}”</p> : null}
          {messages.map((message, index) => (
            <article key={index} className={message.role === 'you' ? 'myra-message-you' : 'myra-message-myra'}>
              <h3>{message.role === 'you' ? 'You' : 'Myra'}</h3>
              <p className="myra-message-text">{message.text}</p>
              {message.reply !== undefined && message.reply.citations.length > 0 ? (
                <ul aria-label="Synthetic legal citations">
                  {message.reply.citations.map((citation) => (
                    <li key={citation.citationId}>
                      <strong>{citation.claim}</strong> — {citation.authority}, {citation.title} ({citation.versionLabel};{' '}
                      {citation.citationId}) · SYNTHETIC DEMONSTRATION SOURCE
                    </li>
                  ))}
                </ul>
              ) : null}
              {message.reply !== undefined && message.reply.uncertainty.length > 0 ? (
                <ul aria-label="Uncertainty">
                  {message.reply.uncertainty.map((entry) => (
                    <li key={entry}>{entry}</li>
                  ))}
                </ul>
              ) : null}
              {message.reply !== undefined && message.reply.usedConfirmedEntries > 0 ? (
                <p className="manual-badge">
                  Used {message.reply.usedConfirmedEntries} confirmed detail(s) with your permission.
                </p>
              ) : null}
              {message.conversation !== undefined && message.conversation.fallback ? (
                <p className="manual-badge">Safe fallback — not an answer about your situation.</p>
              ) : null}
              {message.conversation !== undefined && message.conversation.citations.length > 0 ? (
                <ul aria-label="Synthetic legal citations">
                  {message.conversation.citations.map((citation) => (
                    <li key={citation.citationId}>
                      <strong>{citation.claim}</strong> — {citation.authority} ({citation.citationId}) · SYNTHETIC
                      DEMONSTRATION SOURCE
                    </li>
                  ))}
                </ul>
              ) : null}
              {message.conversation !== undefined && message.conversation.uncertainty.length > 0 ? (
                <ul aria-label="Uncertainty">
                  {message.conversation.uncertainty.map((entry) => (
                    <li key={entry}>{entry}</li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </div>
        {mode === 'conversation' && busy ? (
          <p role="status" aria-label="Myra is replying" className="myra-typing">
            <span className="myra-typing-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            Myra is replying…
          </p>
        ) : null}
        <form aria-label="Ask Myra a question" onSubmit={(event) => void send(event)}>
          <label htmlFor={queryId}>Your question</label>
          <textarea
            id={queryId}
            ref={queryRef}
            value={query}
            onKeyDown={onQueryKeyDown}
            aria-describedby={mode === 'conversation' ? `${queryId}-keys` : undefined}
            rows={3}
            maxLength={200}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={
              mode === 'conversation'
                ? 'Ask about synthetic legal information'
                : 'Ask about synthetic legal information or your confirmed details'
            }
          />
          {mode === 'conversation' ? (
            <p id={`${queryId}-keys`} className="dash-sidebar-note">
              Press Enter to send. Questions are sent as one line; line breaks become spaces.
            </p>
          ) : null}
          <div className="field-actions">
            <button type="submit" disabled={busy || consentPending || query.trim().length < 2}>
              Send
            </button>
            {mode === 'conversation' && messages.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  resetTranscript();
                  queryRef.current?.focus();
                }}
              >
                Start a new conversation
              </button>
            ) : null}
          </div>
        </form>
        <p className="dash-sidebar-note">No automatic sending or filing. Myra will not decide eligibility, deadlines or outcomes.</p>
      </section>
    </main>
  );
}
