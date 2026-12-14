import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { accountClient, type AccountClient } from '../account/accountClient';
import { casesClient, type CasesClient, type PrivateCase } from '../cases/casesClient';
import { subscribeSessionChange } from '../session/sessionSignal';
import { detectUrgentConcern } from '../safety/detectUrgentConcern';
import { reportWrittenConcern, showUrgentHelp } from '../safety/urgentSignal';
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
import type { Messages } from '../i18n/messages/en';
import { format, useI18n } from '../i18n/useI18n';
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

/** Notices and consent errors are catalog keys so they follow a later language change. */
type Notice = keyof Messages['myraPage']['notices'];
type ConsentError = keyof Messages['myraPage']['consentErrors'];

export default function MyraPage({ account = accountClient, cases = casesClient, client, conversation }: MyraPageProps): JSX.Element {
  const myra = useMemo(() => client ?? createMyraClient({ fetch: (input, init) => fetch(input, init), csrf: () => accountClient.csrf() }), [client]);
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [caseId, setCaseId] = useState('');
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState<ConsentError | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [consentPending, setConsentPending] = useState(false);
  const consentPendingRef = useRef(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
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
  const { t } = useI18n();
  const copy = t.myraPage;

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
          setNotice('sessionUnverifiedOnLoad');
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
          setNotice(sessionVerified ? 'sessionChanged' : 'sessionUnverified');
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
          setNotice('consentUnverified');
          return;
        }
        setBusy(false);
        if (!granted) {
          consentGeneration.current += 1;
          setMessages([]);
          setQuery('');
          setNotice('revokedElsewhere');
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
      setConsentError('sessionChanged');
      return;
    }
    if (!granted) {
      setConsentError('grantFailed');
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
      setConsentError('revokeFailed');
      return;
    }
    consentGeneration.current += 1;
    sessionGeneration.current += 1;
    setMessages([]);
    setNotice('revoked');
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
    // Checked before anything else, even while another reply is on its way. These
    // words go nowhere: help opens, and a live call stops sending the microphone.
    const concern = trimmed.length >= 2 ? detectUrgentConcern(trimmed) : null;
    if (concern !== null) {
      setQuery('');
      setNotice(null);
      // Shown to the person, but never sent on as history with a later question.
      setMessages((current) => [
        ...current,
        { role: 'you', text: trimmed, unanswered: true },
        { role: 'myra', text: copy.urgent },
      ]);
      reportWrittenConcern(concern);
      showUrgentHelp(concern);
      return;
    }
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
            text: copy.conversationFailed,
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
          text: copy.guidanceFailed,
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
          <p role="status">{copy.loading}</p>
        </section>
      </main>
    );
  }
  if (state.kind === 'signed-out') {
    return (
      <main className="myra-auth-page">
        <section className="myra-auth-card">
          <p className="myra-auth-kicker">{copy.signedOutKicker}</p>
          <h1>{copy.signedOutHeading}</h1>
          <p>{copy.signedOutBody}</p>
          <a className="myra-auth-link" href="/account">{copy.goSignIn}</a>
          <a className="myra-auth-secondary" href="/">{copy.back}</a>
        </section>
      </main>
    );
  }
  if (state.kind === 'error') {
    return (
      <main className="myra-auth-page">
        <section className="myra-auth-card">
          <p className="myra-auth-kicker">{copy.errorKicker}</p>
          <h1>{copy.errorHeading}</h1>
          <p role="alert">{copy.errorBody}</p>
          <a className="myra-auth-link" href="/dashboard">{copy.openDashboard}</a>
        </section>
      </main>
    );
  }

  const selectedCase = state.cases.find((item) => item.id === caseId);
  return (
    <main className="myra-page">
      <header className="dash-card">
        <h1>{copy.heading}</h1>
        <p role="note" className="myra-note">
          {copy.note}
        </p>
        <p>{copy.intro}</p>
      </header>

      <section className="dash-card" aria-labelledby={`${logId}-consent`}>
        <h2 id={`${logId}-consent`}>{copy.consentHeading}</h2>
        <p>
          {mode === 'conversation'
            ? state.consent
              ? copy.permission.conversationOn
              : copy.permission.conversationOff
            : state.consent
              ? copy.permission.guidanceOn
              : copy.permission.guidanceOff}
        </p>
        <label>
          {copy.caseSelect}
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
            {copy.noCasesBefore}
            <a href="/cases">{copy.noCasesLink}</a>
            {copy.noCasesAfter}
          </p>
        ) : null}
        {selectedCase !== undefined ? (
          <p className="dash-sidebar-note">{format(copy.selected, { label: selectedCase.label })}</p>
        ) : null}
        <div className="field-actions">
          {state.consent ? (
            <button type="button" disabled={consentBusy} onClick={() => void revoke()}>
              {copy.revoke}
            </button>
          ) : (
            <button
              type="button"
              disabled={consentBusy || !state.sessionVerified || state.cases.length === 0}
              onClick={() => void grant()}
            >
              {copy.grant}
            </button>
          )}
        </div>
        {consentError !== null ? (
          <p role="alert" className="review-alert">
            {copy.consentErrors[consentError]}
          </p>
        ) : null}
        {notice !== null ? (
          <p role="status" className="review-status">
            {copy.notices[notice]}
          </p>
        ) : null}
      </section>

      <section className="dash-card" aria-labelledby={`${logId}-chat`}>
        <h2 id={`${logId}-chat`}>{copy.chatHeading}</h2>
        {inShell ? (
          // One live Myra panel everywhere: inside the shell the companion owns
          // it, so a session started from this page survives navigation.
          <>
            <p className="dash-sidebar-note" role="note">
              {companionActive ? copy.companionActive : copy.companionIdle}
            </p>
            <div className="field-actions">
              <button type="button" data-myra-control="myra.open-companion" onClick={openCompanion}>
                {companionActive ? copy.showCompanion : copy.openCompanion}
              </button>
            </div>
          </>
        ) : (
          <AnamMyraPanel
            precallCard
            pageLabel={copy.heading}
            onTypeInstead={() => {
              chooseMode('guidance');
              queryRef.current?.focus();
            }}
          />
        )}
        <p className="dash-sidebar-note">{copy.anamNote}</p>
        {conversation !== undefined ? (
          <fieldset className="myra-mode">
            <legend>{copy.modeLegend}</legend>
            <label>
              <input
                type="radio"
                name={`${logId}-mode`}
                value="guidance"
                checked={mode === 'guidance'}
                onChange={() => chooseMode('guidance')}
              />{' '}
              {copy.modeGuidance}
            </label>
            <label>
              <input
                type="radio"
                name={`${logId}-mode`}
                value="conversation"
                checked={mode === 'conversation'}
                onChange={() => chooseMode('conversation')}
              />{' '}
              {copy.modeConversation}
            </label>
          </fieldset>
        ) : null}
        {mode === 'conversation' ? (
          <>
            <p role="note" aria-label={copy.simulatedLabel} className="myra-note">
              {copy.simulatedNote}
            </p>
            <p className="dash-sidebar-note">
              {state.consent && selectedCase !== undefined
                ? format(copy.contextOn, { label: selectedCase.label })
                : copy.contextOff}
            </p>
          </>
        ) : null}
        <div
          className="assistant-log"
          role="log"
          aria-live="polite"
          aria-label={copy.logLabel}
          aria-busy={busy}
          ref={logRef}
        >
          {messages.length === 0 ? <p>{copy.emptyLog}</p> : null}
          {messages.map((message, index) => (
            <article key={index} className={message.role === 'you' ? 'myra-message-you' : 'myra-message-myra'}>
              <h3>{message.role === 'you' ? copy.you : copy.myra}</h3>
              {/* Service replies and their sources are English; local messages follow the page. */}
              <p
                className="myra-message-text"
                lang={message.reply !== undefined || message.conversation !== undefined ? 'en' : undefined}
              >
                {message.text}
              </p>
              {message.reply !== undefined && message.reply.citations.length > 0 ? (
                <ul aria-label={copy.citationsLabel}>
                  {message.reply.citations.map((citation) => (
                    <li key={citation.citationId}>
                      <span lang="en">
                        <strong>{citation.claim}</strong> — {citation.authority}, {citation.title} ({citation.versionLabel};{' '}
                        {citation.citationId})
                      </span>{' '}
                      · {copy.syntheticSource}
                    </li>
                  ))}
                </ul>
              ) : null}
              {message.reply !== undefined && message.reply.uncertainty.length > 0 ? (
                <ul aria-label={copy.uncertaintyLabel}>
                  {message.reply.uncertainty.map((entry) => (
                    <li key={entry} lang="en">{entry}</li>
                  ))}
                </ul>
              ) : null}
              {message.reply !== undefined && message.reply.usedConfirmedEntries > 0 ? (
                <p className="manual-badge">
                  {format(copy.usedDetails, { count: message.reply.usedConfirmedEntries })}
                </p>
              ) : null}
              {message.conversation !== undefined && message.conversation.fallback ? (
                <p className="manual-badge">{copy.safeFallback}</p>
              ) : null}
              {message.conversation !== undefined && message.conversation.citations.length > 0 ? (
                <ul aria-label={copy.citationsLabel}>
                  {message.conversation.citations.map((citation) => (
                    <li key={citation.citationId}>
                      <span lang="en">
                        <strong>{citation.claim}</strong> — {citation.authority} ({citation.citationId})
                      </span>{' '}
                      · {copy.syntheticSource}
                    </li>
                  ))}
                </ul>
              ) : null}
              {message.conversation !== undefined && message.conversation.uncertainty.length > 0 ? (
                <ul aria-label={copy.uncertaintyLabel}>
                  {message.conversation.uncertainty.map((entry) => (
                    <li key={entry} lang="en">{entry}</li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </div>
        {mode === 'conversation' && busy ? (
          <p role="status" aria-label={copy.replyingLabel} className="myra-typing">
            <span className="myra-typing-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {copy.replying}
          </p>
        ) : null}
        <form aria-label={copy.formLabel} onSubmit={(event) => void send(event)}>
          <label htmlFor={queryId}>{copy.questionLabel}</label>
          <textarea
            id={queryId}
            ref={queryRef}
            value={query}
            onKeyDown={onQueryKeyDown}
            aria-describedby={mode === 'conversation' ? `${queryId}-keys` : undefined}
            rows={3}
            maxLength={200}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={mode === 'conversation' ? copy.placeholderConversation : copy.placeholderGuidance}
          />
          {mode === 'conversation' ? (
            <p id={`${queryId}-keys`} className="dash-sidebar-note">
              {copy.keysHint}
            </p>
          ) : null}
          <div className="field-actions">
            <button type="submit" disabled={busy || consentPending || query.trim().length < 2}>
              {copy.send}
            </button>
            {mode === 'conversation' && messages.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  resetTranscript();
                  queryRef.current?.focus();
                }}
              >
                {copy.newConversation}
              </button>
            ) : null}
          </div>
        </form>
        <p className="dash-sidebar-note">{copy.footer}</p>
      </section>
    </main>
  );
}
