import { useEffect, useId, useMemo, useRef, useState, type FormEvent, Fragment } from 'react';
import {
  asksForDecision,
  createSimulatedConversationClient,
  decisionRefusal,
  SIMULATED_PROVIDER_ID,
  type MyraConversationClient,
  type MyraConversationTurn,
} from '../myra/myraConversationClient';
import { subscribeSessionChange } from '../session/sessionSignal';
import type { Language } from '../i18n/languages';
import { useI18n } from '../i18n/useI18n';
import { clearGuidedGoal, startGuidedGoal } from '../myra/guidedGoalStore';
import { detectGoal, GUIDED_COPY, placesFor } from '../myra/guidedGoals';
import GuidedPlan from './GuidedPlan';
import { detectOutsideStatement, type OutsideStep } from '../myra/myraOutsideActivity';
import MyraResources from '../legal/MyraResources';
import { detectNavigationRequest } from '../myra/myraNavigationRequest';
import { detectUrgentConcern } from '../safety/detectUrgentConcern';
import { reportWrittenConcern, showUrgentHelp } from '../safety/urgentSignal';
import { detectResourceTopics, mentionsHome, type ResourceTopic } from '../myra/myraResourceRequest';
import { prepareOutsideStep, recordOutsideStep, type ReadyStep, type Recorded } from '../saveResume/outsideStep';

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

const TOPICS_ES: readonly Topic[] = [
  {
    id: 'review',
    question: '¿Qué muestra la pantalla de revisión?',
    answer:
      'Muestra los datos que podrían estar en su documento, cada uno con la página de donde salió. Usted revisa cada uno: confírmelo, corríjalo o diga que no está. Sus correcciones se guardan aparte de lo que se encontró al principio.',
  },
  {
    id: 'pages',
    question: '¿Por qué no se leyeron algunas páginas?',
    answer:
      'Algunas páginas son imágenes de texto, como escaneos, o usan texto que esta herramienta no puede leer con seguridad. En lugar de adivinar, no uso esas páginas y le digo cuáles son para que las lea usted.',
  },
  {
    id: 'deadline',
    question: '¿Una fecha de mi aviso es un plazo?',
    answer:
      'No necesariamente. Muestro las fechas tal como están escritas en el documento, pero no calculo plazos ni le digo lo que una fecha significa para usted. Una organización de ayuda legal o un abogado calificado puede ayudarle con eso.',
  },
  {
    id: 'privacy',
    question: '¿Qué pasa con mi información?',
    answer:
      'Esta guía de texto usa respuestas escritas de antemano o una simulación en este navegador. No usa su micrófono ni envía sus mensajes a Anam. El avatar en vivo es opcional y aparte: si usted da su consentimiento y lo inicia, Anam recibe el audio de su micrófono. El avatar en vivo no lee los datos de su caso.',
  },
];

const en = {
  boundary:
    'I’m an AI guide. My quick answers here are pre-written: I’m not connected to an AI service on this page, and I can’t give legal advice. The optional chat below is also a local simulation.',
  topicsLabel: 'Questions you can ask',
  logLabel: 'Conversation with Myra',
  empty: 'Choose a question above, or type a question below, and I’ll answer here.',
  youAsked: 'You asked: ',
  formLabel: 'Ask Myra a simulated question',
  inputLabel: 'Type a question for the simulated Myra',
  placeholder: 'For example: what does a notice usually say?',
  replying: 'Myra is replying…',
  send: 'Send',
  chatNote:
    'Simulated chat: replies are pre-scripted on this device. No AI service is connected for this text guide, and nothing you type here leaves this page. The optional live Anam avatar above is separate.',
  checkOutside: 'Check on steps outside the app',
  resourcesListed: 'Here are places that may help. I have listed them below.',
  urgent:
    'Please use Urgent help at the top of the screen. If someone is in danger now, call 911. What you type here stays in this browser.',
  courtHelp:
    'Which state handled the case? The search on the Court Records screen is a demonstration for Georgia and Nebraska: it uses sample records and does not search real courts. That screen also lists official court pages. For another state, ask that state’s court clerk.',
  courtLink: 'Open Court Records',
  checkAsk: 'Have you done this already?',
  checkYes: 'Yes, mark it done',
  checkNo: 'Not yet',
  checkNone: 'Nothing outside the app is waiting to be marked on your plan.',
  fullLink: 'Open full Myra guidance',
  fullNote:
    ' for local synthetic legal sources and, with your explicit permission, details from one of your cases. This text guide does not send anything to an AI service. The optional live Anam avatar above is separate.',
};

const COPY: Record<Language, typeof en> = {
  en,
  es: {
    boundary:
      'Soy una guía de inteligencia artificial. Mis respuestas rápidas aquí están escritas de antemano: en esta página no estoy conectada a ningún servicio de IA y no puedo dar asesoría legal. El chat opcional de abajo también es una simulación local.',
    topicsLabel: 'Preguntas que puede hacer',
    logLabel: 'Conversación con Myra',
    empty: 'Elija una pregunta arriba o escriba una abajo, y le responderé aquí.',
    youAsked: 'Usted preguntó: ',
    formLabel: 'Hacer una pregunta simulada a Myra',
    inputLabel: 'Escriba una pregunta para la Myra simulada',
    placeholder: 'Por ejemplo: ¿qué suele decir un aviso?',
    replying: 'Myra está respondiendo…',
    send: 'Enviar',
    chatNote:
      'Chat simulado: las respuestas están escritas de antemano en este dispositivo. Esta guía de texto no está conectada a ningún servicio de IA y nada de lo que escriba sale de esta página. El avatar en vivo de Anam, arriba, es opcional y aparte.',
    checkOutside: 'Revisar pasos fuera de la aplicación',
    resourcesListed: 'Estos lugares podrían ayudar. Los puse en la lista de abajo.',
    urgent:
      'Use Ayuda urgente en la parte superior de la pantalla. Si alguien corre peligro ahora, llame al 911. Lo que escribe aquí se queda en este navegador.',
    courtHelp:
      '¿Qué estado tramitó el caso? La búsqueda de la pantalla Registros judiciales es una demostración para Georgia y Nebraska: usa registros de ejemplo y no busca en tribunales reales. Esa pantalla también muestra páginas oficiales de los tribunales. Para otro estado, pregunte en la secretaría del tribunal de ese estado.',
    courtLink: 'Abrir Registros judiciales',
    checkAsk: '¿Ya hizo esto?',
    checkYes: 'Sí, marcarlo como hecho',
    checkNo: 'Todavía no',
    checkNone: 'No hay nada fuera de la aplicación pendiente de marcar en su plan.',
    fullLink: 'Abrir la guía completa de Myra',
    fullNote:
      ' para ver fuentes legales ficticias locales y, con su permiso explícito, datos de uno de sus casos. Esta guía de texto no envía nada a un servicio de IA. El avatar en vivo de Anam es aparte.',
  },
};

// Replies are shown only from these keys so the message follows the language on screen.
const NOTICES: Record<Language, Record<'noReply' | 'noReplyLater' | 'unavailable' | 'refused' | 'refusedWhy', string>> = {
  en: {
    noReply: 'Myra could not produce a simulated reply. Nothing was sent anywhere. Please try a shorter question, or choose one of the questions above.',
    noReplyLater: 'Myra could not produce a simulated reply. Nothing was sent anywhere. Please try again.',
    unavailable: 'The simulated reply was unavailable. Your question stayed on this page.',
    refused: 'This panel only shows simulated replies. No provider answer was displayed.',
    refusedWhy: 'A non-simulated reply was refused by the local preview.',
  },
  es: {
    noReply: 'Myra no pudo generar una respuesta simulada. No se envió nada. Pruebe una pregunta más corta o elija una de las preguntas de arriba.',
    noReplyLater: 'Myra no pudo generar una respuesta simulada. No se envió nada. Inténtelo de nuevo.',
    unavailable: 'La respuesta simulada no estaba disponible. Su pregunta se quedó en esta página.',
    refused: 'Este panel solo muestra respuestas simuladas. No se mostró ninguna respuesta de un proveedor.',
    refusedWhy: 'La vista local rechazó una respuesta que no era simulada.',
  },
};

interface ChatEntry {
  readonly role: 'you' | 'myra';
  readonly text: string;
  /** Kept on screen for the person, never sent on as history with a later question. */
  readonly withheld?: boolean;
}

const OUTSIDE_STEPS: readonly OutsideStep[] = ['send-reply', 'attend-court', 'qualified-help'];

type CheckInResult = Recorded | 'already' | 'no-step' | 'none';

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
  const [checkIn, setCheckIn] = useState<ReadyStep | null>(null);
  const [checkResult, setCheckResult] = useState<CheckInResult | null>(null);
  const [resourceTopics, setResourceTopics] = useState<readonly ResourceTopic[]>([]);
  const [courtAsked, setCourtAsked] = useState(false);
  // The newest of the two is drawn first, so a question just asked is not below a long list.
  const [guideFirst, setGuideFirst] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const chatHintId = useId();
  const { lang, t } = useI18n();
  const copy = COPY[lang];
  const notices = NOTICES[lang];
  const topics = lang === 'es' ? TOPICS_ES : ASSISTANT_TOPICS;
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
        setCheckIn(null);
        setCheckResult(null);
        setResourceTopics([]);
        setCourtAsked(false);
      }),
    [],
  );

  const ask = (id: string) => setAsked((prev) => [...prev.filter((x) => x !== id), id]);

  /** Asks about the first of these steps that is still open. Nothing is marked here. */
  const askAbout = async (steps: readonly OutsideStep[]) => {
    replyGeneration.current += 1;
    const generation = replyGeneration.current;
    setBusy(false);
    setCheckIn(null);
    setCheckResult(null);
    let closed: CheckInResult = 'none';
    for (const step of steps) {
      const prepared = await prepareOutsideStep(step);
      if (generation !== replyGeneration.current) return;
      if (typeof prepared !== 'string') {
        setCheckIn(prepared);
        return;
      }
      if (prepared === 'signed-out' || prepared === 'failed') {
        setCheckResult(prepared);
        return;
      }
      // One step asked about by name says why; a round of all of them says there is nothing.
      if (steps.length === 1) closed = prepared;
    }
    setCheckResult(closed);
  };

  const markDone = async () => {
    if (checkIn === null) return;
    const ready = checkIn;
    const generation = replyGeneration.current;
    setCheckIn(null);
    const result = await recordOutsideStep(ready);
    if (generation === replyGeneration.current) setCheckResult(result);
  };

  const resultText = (result: CheckInResult): string =>
    ({
      saved: t.live.outsideSaved,
      already: t.live.outsideAlready,
      'no-step': t.live.outsideNoStep,
      'signed-out': t.live.outsideSignedOut,
      changed: t.live.outsideChanged,
      failed: t.live.outsideFailed,
      none: copy.checkNone,
    })[result];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const question = query.trim();
    // Checked before anything else, even while another reply is on its way.
    const concern = detectUrgentConcern(question);
    if (concern !== null) {
      replyGeneration.current += 1;
      setChat((current) => [
        ...current,
        { role: 'you', text: question, withheld: true },
        { role: 'myra', text: copy.urgent, withheld: true },
      ]);
      setQuery('');
      setError(null);
      setBusy(false);
      setCheckIn(null);
      setCheckResult(null);
      // Housing links stay within reach when the urgent words are about a home.
      setResourceTopics(mentionsHome(question) ? ['housing'] : []);
      setCourtAsked(false);
      clearGuidedGoal();
      // A live call stops sending the microphone; these words never go to it.
      reportWrittenConcern(concern);
      showUrgentHelp(concern);
      return;
    }
    if (busy || question.length < 2 || question.length > MAX_QUESTION) return;
    const step = detectOutsideStatement(question);
    if (step !== null) {
      setChat((current) => [...current, { role: 'you', text: question }]);
      setQuery('');
      setError(null);
      await askAbout([step]);
      return;
    }
    const stated = detectGoal(question);
    // Places follow what was said; the steps are never offered in answer to a question Myra will not decide.
    const goal = asksForDecision(question) ? null : stated;
    const topics = placesFor(question, stated, detectResourceTopics(question));
    // Work trouble gets the steps even when places are listed too.
    const guided = goal === 'employment';
    if (topics.length > 0) {
      // Listing places never stands in for saying what Myra will not decide.
      const lead = guided ? GUIDED_COPY[lang].replied : asksForDecision(question) ? decisionRefusal(lang) : null;
      const reply = lead === null ? copy.resourcesListed : `${lead} ${copy.resourcesListed}`;
      if (guided) {
        replyGeneration.current += 1;
        setBusy(false);
        startGuidedGoal(goal);
      }
      setChat((current) => [...current, { role: 'you', text: question }, { role: 'myra', text: reply }]);
      setQuery('');
      setError(null);
      setResourceTopics(topics);
      setGuideFirst(guided);
      return;
    }
    if (detectNavigationRequest(question) === 'court_records') {
      const help = asksForDecision(question) ? `${decisionRefusal(lang)} ${copy.courtHelp}` : copy.courtHelp;
      setChat((current) => [...current, { role: 'you', text: question }, { role: 'myra', text: help }]);
      setQuery('');
      setError(null);
      setCourtAsked(true);
      return;
    }
    if (goal !== null) {
      replyGeneration.current += 1;
      setChat((current) => [...current, { role: 'you', text: question }, { role: 'myra', text: GUIDED_COPY[lang].replied }]);
      setQuery('');
      setError(null);
      setBusy(false);
      startGuidedGoal(goal);
      setGuideFirst(true);
      return;
    }
    const generation = replyGeneration.current;
    const history: MyraConversationTurn[] = chat
      .filter((entry) => entry.withheld !== true)
      .slice(-MAX_HISTORY)
      .map((entry) => ({ role: entry.role === 'you' ? 'user' : 'assistant', content: entry.text }));

    setChat((current) => [...current, { role: 'you', text: question }]);
    setQuery('');
    setError(null);
    setBusy(true);
    try {
      const reply = await simulated.converse({ question, history, jurisdiction: 'GA', language: lang });
      if (generation !== replyGeneration.current) return;
      if (reply === null) {
        setChat((current) => [
          ...current,
          {
            role: 'myra',
            text: notices.noReply,
          },
        ]);
        setError(notices.unavailable);
      } else if (reply.providerId !== SIMULATED_PROVIDER_ID || reply.simulated !== true) {
        // Defensive: a real provider result must never be displayed from a
        // panel labelled as a local simulation without a separate disclosure.
        setChat((current) => [
          ...current,
          {
            role: 'myra',
            text: notices.refused,
          },
        ]);
        setError(notices.refusedWhy);
      } else {
        setChat((current) => [...current, { role: 'myra', text: reply.text }]);
      }
    } catch {
      if (generation !== replyGeneration.current) return;
      setChat((current) => [
        ...current,
        {
          role: 'myra',
          text: notices.noReplyLater,
        },
      ]);
      setError(notices.unavailable);
    } finally {
      if (generation === replyGeneration.current) {
        setBusy(false);
        inputRef.current?.focus();
      }
    }
  };

  const empty = asked.length === 0 && chat.length === 0;

  return (
    <div className={`assistant-panel${compact ? ' is-compact' : ''}`} lang={lang}>
      <p className="assistant-boundary">{copy.boundary}</p>
      <div className="assistant-topics" role="group" aria-label={copy.topicsLabel}>
        {topics.map((topic) => (
          <button key={topic.id} type="button" className="assistant-topic" onClick={() => ask(topic.id)}>
            {topic.question}
          </button>
        ))}
        <button type="button" className="assistant-topic" onClick={() => void askAbout(OUTSIDE_STEPS)}>
          {copy.checkOutside}
        </button>
      </div>
      <div role="log" aria-live="polite" aria-label={copy.logLabel} className="assistant-log">
        {empty ? (
          <p className="assistant-empty">{copy.empty}</p>
        ) : (
          asked.map((id) => {
            const topic = topics.find((t) => t.id === id)!;
            return (
              <div key={id} className="assistant-exchange">
                <p className="assistant-question">
                  <span className="visually-hidden">{copy.youAsked}</span>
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
              <span className="visually-hidden">{entry.role === 'you' ? copy.youAsked : 'Myra: '}</span>
              {entry.text}
            </p>
          </div>
        ))}
      </div>

      {/* Always present, so the question is read out when it appears. */}
      <div aria-live="polite">
        {checkIn !== null ? (
          <div className="assistant-check-in" role="group" aria-label={copy.checkAsk}>
            <p>
              {copy.checkAsk} <strong>{checkIn.title[lang]}</strong>
            </p>
            <p>{t.live.outsideNote}</p>
            <div className="assistant-check-in-buttons">
              <button type="button" className="button-secondary" onClick={() => setCheckIn(null)}>
                {copy.checkNo}
              </button>
              <button type="button" onClick={() => void markDone()}>
                {copy.checkYes}
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <p className="assistant-check-result" role="status">
        {checkResult === null ? '' : resultText(checkResult)}
      </p>

      {(guideFirst ? (['guide', 'places'] as const) : (['places', 'guide'] as const)).map((part) =>
        part === 'guide' ? (
          <GuidedPlan key={part} lang={lang} />
        ) : (
          <Fragment key={part}>
            {resourceTopics[0] !== undefined ? (
              <MyraResources topic={resourceTopics[0]} also={resourceTopics.slice(1)} />
            ) : null}
            {courtAsked ? (
              <p className="assistant-court-link">
                <a href="/dashboard/court-records">{copy.courtLink}</a>
              </p>
            ) : null}
          </Fragment>
        ),
      )}
      <form className="assistant-chat" aria-label={copy.formLabel} onSubmit={(event) => void submit(event)}>
        <label htmlFor={inputId}>{copy.inputLabel}</label>
        <div className="assistant-chat-row">
          <input
            ref={inputRef}
            id={inputId}
            value={query}
            maxLength={MAX_QUESTION}
            autoComplete="off"
            placeholder={copy.placeholder}
            aria-describedby={chatHintId}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="submit" disabled={busy || query.trim().length < 2}>
            {busy ? copy.replying : copy.send}
          </button>
        </div>
        <p id={chatHintId} className="assistant-chat-note">
          {copy.chatNote}
        </p>
        {error !== null ? (
          <p role="alert" className="assistant-chat-error">
            {error}
          </p>
        ) : null}
      </form>

      <p className="assistant-boundary">
        <a href="/myra">{copy.fullLink}</a>
        {copy.fullNote}
      </p>
    </div>
  );
}
