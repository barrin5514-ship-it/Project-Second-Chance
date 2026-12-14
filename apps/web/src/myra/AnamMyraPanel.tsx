import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { AnamEvent, createClient, type AnamClient } from '@anam-ai/js-sdk';
import { subscribeSessionChange } from '../session/sessionSignal';
import { prepareOutsideStep, recordOutsideStep, type ReadyStep } from '../saveResume/outsideStep';
import { detectOutsideQuestion, detectOutsideStatement, isPlainYes, type OutsideStep } from './myraOutsideActivity';
import MyraResources, { resourceNames } from '../legal/MyraResources';
import { detectResourceTopics, mentionsHome, type ResourceTopic } from './myraResourceRequest';
import { setMyraSpeechActive, useBrowserSpeech } from '../voice/browserSpeech';
import { requestAnamToken, reportAnamAttempt } from './anamClient';
import MicrophoneSetup from './MicrophoneSetup';
import { useMicrophoneCheck, type MicrophoneCheck, type MicrophoneCheckDeps } from './microphoneCheck';
import { ANAM_DPA_URL, ANAM_PRIVACY_URL, ANAM_TERMS_URL } from './anamDisclosure';
import {
  describeLiveAction,
  dispatchLiveAction,
  isAllowedSection,
  resolveSection,
  isDraftEditorOpen,
  REVIEW_CORRECTION_FIELDS,
  type LiveAction,
  type LiveActionRequest,
} from './liveJourneyActions';
import { AssistToggle, PointingNotice } from './assist/AssistToggle';
import { describeAssistAction, describeAssistCard, describeCorrectionCard } from './assist/describe';
import { lookupField, validateFieldText } from './assist/forms';
import { registerCaseTools } from './assist/registerCaseTools';
import { declinedCardResult, registerStage2Tools, type Stage2ToolContext } from './assist/registerStage2Tools';
import { serializeResult } from './assist/result';
import { documentKey } from './assist/documentKey';
import { usePageAwareness } from './assist/usePageAwareness';
import { WorkflowBar } from './assist/WorkflowBar';
import type { ActionResult, AssistCard } from './assist/types';
import { registerAssistTools, tryAssistedNavigation, type AssistToolContext } from './assist/registerAssistTools';
import { useMyraAssist } from './assist/useMyraAssist';
import { tourContext } from './tour/context';
import { registerTourTools } from './tour/tourTools';
import TourPanel from './tour/TourPanel';
import { useTour } from './tour/useTour';
import { detectVerbalIntent, type VerbalIntent } from './myraVerbalIntent';
import { detectNavigationRequest } from './myraNavigationRequest';
import { detectDraftRequest } from './myraDraftRequest';
import { detectUrgentConcern, type UrgentConcern } from '../safety/detectUrgentConcern';
import { showUrgentHelp, subscribeWrittenConcern } from '../safety/urgentSignal';
import { callMayBeOpen, markCallUnconfirmed } from './callGuard';
import { MAX_CAPTION_TEXT, mergeCaptions, typedCaption, type Caption } from './liveCaptions';
import { format, useI18n } from '../i18n/useI18n';
import type { Messages } from '../i18n/messages/en';
import {
  FINAL_WARNING_BEFORE_SECONDS,
  MINUTE_WARNING_BEFORE_SECONDS,
  normalizeProviderSessionSeconds,
} from './providerSession';
import { checkSignIn } from './signInCheck';
import { useContinuity } from './useContinuity';
import ContinueWithMyra from './ContinueWithMyra';
import { videoAspectRatio } from './floatingWindowPosition';
import AssistantPanel from '../dashboard/AssistantPanel';
import PageGuidance from './PageGuidance';
import LocalGuideDriver from './tour/LocalGuideDriver';
import VoiceControl from '../voice/VoiceControl';
import './anamTheme.css';

type Phase = 'idle' | 'connecting' | 'live' | 'stopping' | 'stopped' | 'error';
/** Alerts are kept as catalog keys so they follow the selected language. */
type LiveError = keyof Messages['live']['errors'];
interface StopAttempt { readonly id: string; readonly csrf: string }
/**
 * One in-flight teardown for one client/attempt. Every stop request (End, a
 * remote close, unmount) awaits this same promise, so none of them can release
 * the guard, the attempt or browser speech before teardown is confirmed.
 */
interface SharedTeardown {
  readonly promise: Promise<boolean>;
  readonly attempt: StopAttempt | null;
  /** Provisional cross-panel hold taken on unmount; released only when confirmed. */
  holdRelease: (() => void) | null;
  reported: boolean;
}

/** Read through a function so an earlier guard cannot make TypeScript treat the ref as always null. */
function readTeardown(ref: { current: SharedTeardown | null }): SharedTeardown | null {
  return ref.current;
}

const STARTUP_TIMEOUT_MS = 25_000;
const STOP_TIMEOUT_MS = 10_000;
/** How long after CONNECTION_ESTABLISHED to wait for the first video frame. */
const FIRST_FRAME_TIMEOUT_MS = 10_000;
/** How long a panel that is going away waits for a pending start before it stops waiting. */
const UNMOUNT_STARTUP_BOUND_MS = 30_000;

/** A verified microphone that is still live; a stopped one cannot start a call. */
function isLiveStream(stream: MediaStream | null): stream is MediaStream {
  return stream !== null && stream.getAudioTracks().some((track) => track.readyState === 'live');
}

/**
 * The SDK's ClientError exposes the engine start HTTP status as statusCode.
 * 402, 403, 429 and 503 mean the provider refused a new live call.
 */
const PROVIDER_REFUSAL_STATUS_CODES = new Set([402, 403, 429, 503]);
function isProviderRefusal(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  return typeof statusCode === 'number' && PROVIDER_REFUSAL_STATUS_CODES.has(statusCode);
}

/** A time notice Myra says herself; if it cannot be said, the call carries on. */
function sayNearEnd(client: AnamClient, text: string): void {
  try {
    void Promise.resolve(client.talk(text)).catch(() => undefined);
  } catch {
    // The written notice still shows the provider's warning.
  }
}
/** Myra greets when the engine reports ready, or after this long if it never does. */
const GREETING_FALLBACK_MS = 4_000;
/** What Myra is told about the app language. Context only: it does not make her speak. */
const LANGUAGE_CONTEXT = {
  en: 'The user chose English in the app. Speak and reply in English unless they ask for another language.',
  es: 'The user chose Spanish in the app. Speak and reply in Spanish unless they ask for another language. Address them formally as "usted".',
} as const;

/** Facts the persona's own prompt cannot know; a live reply once offered to help send a letter from the app. */
const APP_FACTS =
  'This app cannot send, file or email anything and has no send button: after approving a draft the person can only copy it. Never offer to help send it from the app. Never describe silence or add stage directions; if the person is quiet, simply wait. When it fits, you may ask, one question at a time, whether they have sent their reply, been to a court date, or spoken with legal aid or a lawyer. Never assume any of these: preparing or approving a draft is not sending it. Only the app marks a step done, after the person presses Confirm. The court record search in this app is a simulation with sample records: it does not search any real court. If the person asks about a court case, ask which state handled it (this demonstration covers Georgia and Nebraska), and point them to the Court Records screen and its official court pages. Never say you looked up or found a real record. If the person mentions danger, self-harm, abuse or a child being hurt, do not ask for details, names or ages: tell them to use Urgent help at the top of the screen and, if someone is in danger now, to call 911. Never ask for a child\'s name or identifying details, and never offer to look up juvenile records.';

/** Said to the persona after the microphone was paused; it carries nothing the person said. */
const CHILD_SUPPORT_CONTEXT =
  ' It also shows notes taken from official Georgia and Nebraska pages. Do not add to them, work out amounts or say what will happen.';

const URGENT_CONTEXT =
  'The app paused the microphone and is showing urgent help numbers on screen. In one short, calm sentence, point the person to them. Ask for no details.';

type OutsideMessage = 'saved' | 'already' | 'no-step' | 'signed-out' | 'changed' | 'failed';

const OUTSIDE_MESSAGES = {
  saved: 'outsideSaved',
  already: 'outsideAlready',
  'no-step': 'outsideNoStep',
  'signed-out': 'outsideSignedOut',
  changed: 'outsideChanged',
  failed: 'outsideFailed',
} as const;

const OUTSIDE_CONTEXT: Record<Exclude<OutsideMessage, 'saved'>, string> = {
  already: 'That step is already marked done.',
  'no-step': 'The open action plan has no step for that.',
  'signed-out': 'The user is signed out, so nothing was saved.',
  changed: 'The sign-in changed, so nothing was saved.',
  failed: 'The app could not confirm that the step was saved.',
};

/** What Myra last said before the given message, or last of all. */
function myraSaidBefore(history: readonly { id: string; role: string; text: string }[], id?: string): string {
  const end = id === undefined ? history.length : history.findIndex((caption) => caption.id === id);
  const before = history.slice(0, end);
  return before[before.length - 1]?.role === 'myra' ? before[before.length - 1]!.text : '';
}

/** Cues the speech model has left at the start of a reply. Other bracketed words are what was said. */
const withoutCue = (text: string): string => text.replace(/^(?:\s*\[(?:tí|ti|laughter)\])+\s*/i, '');

const CONVERSATION_OPEN_KEY = 'psc.myra.conversationOpen';

/** W5: the conversation choice lasts for this browser session. */
function readConversationChoice(): boolean {
  try {
    return window.sessionStorage.getItem(CONVERSATION_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberConversationChoice(open: boolean): void {
  try {
    window.sessionStorage.setItem(CONVERSATION_OPEN_KEY, open ? '1' : '0');
  } catch {
    // The choice still lasts while this panel stays mounted.
  }
}

const PAGE_NAMES_ES: Record<string, string> = {
  dashboard: 'Panel',
  document_review: 'Revisión de documentos',
  employment_notice: 'Aviso de empleo',
  action_plan: 'Plan de acción',
  legal_support: 'Apoyo legal',
  court_records: 'Registros judiciales',
  privacy: 'Privacidad y sus datos',
  myra: 'Asistente Myra',
  case_review: 'Revisión del caso',
  settings: 'Configuración',
};

/**
 * Live Myra avatar panel. It does not start, connect or use the microphone
 * until the user explicitly presses Start. The API key stays on the server;
 * this component only receives a short-lived token. The provider's own plan
 * decides session length and availability; the app never ends a call for time,
 * silence or a hidden tab. It warns before the provider's length and leaves the
 * ending to Anam. The SDK may restore a dropped WebRTC transport inside the same
 * session; that does not mint another token or start another billable session.
 */
export default function AnamMyraPanel({
  compact = false,
  faceOnly = false,
  lowData = false,
  onActiveChange,
  onNeedsAttention,
  onEndedFaceOnly,
  onEndedByChange,
  onLeftBehind,
  onUrgentChange,
  microphoneMayBeOpen = false,
  microphoneDeps,
  onTypeInstead,
  precallCard = false,
  callState,
  onMutedChange,
  signedOut = false,
  corner = 'bottom-right',
  onCycleCorner,
  pageLabel,
  onLowDataChange,
}: {
  compact?: boolean;
  /** W11: the dashboard's whole pre-call card, in place of the usual start gate. */
  precallCard?: boolean;
  /** The visible page name for local voice help. */
  pageLabel?: string;
  /** W12: the low-data choice lives inside Privacy and details. */
  onLowDataChange?: (next: boolean) => void;
  /** FW-1: the frame the host is drawing for a live call. */
  callState?: 'compact' | 'expanded' | 'pill';
  onMutedChange?: (muted: boolean) => void;
  /** AUTH-1 supplies this state; this panel only places the signed-out card. */
  signedOut?: boolean;
  /** W8: which corner the call window is in, for the menu's Move label. */
  corner?: 'bottom-right' | 'bottom-left' | 'top-left' | 'top-right';
  onCycleCorner?: () => void;
  /** Show only Myra's video face, plus microphone controls while live. Nothing is unmounted. */
  faceOnly?: boolean;
  /** Text-only mode: any call is ended and none can be started here. */
  lowData?: boolean;
  /** Reports whether a live session may be holding the microphone (connecting, live, stopping or unconfirmed teardown). */
  onActiveChange?: (active: boolean) => void;
  /** A proposed change or a failure is waiting for the user. */
  onNeedsAttention?: (needed: boolean) => void;
  /** A call ended while only her face was showing. */
  onEndedFaceOnly?: () => void;
  /** Why a live call ended, so a tile away from the dashboard can say it. */
  onEndedByChange?: (endedBy: 'connection' | 'provider' | null) => void;
  /** An ended call has left something here to read: how to carry on, or urgent help and its links. */
  onLeftBehind?: (left: boolean) => void;
  /** An urgent concern is on screen, so an ending must keep its help links in view. */
  onUrgentChange?: (urgent: boolean) => void;
  /** An earlier panel in this page could not confirm its call closed (the shell rebuilt this one). */
  microphoneMayBeOpen?: boolean;
  /** Test seam for the microphone check; the browser's own devices are used otherwise. */
  microphoneDeps?: MicrophoneCheckDeps;
  /** "Type instead" opens the local text guide that belongs to this page or companion. */
  onTypeInstead?: () => void;
}): JSX.Element {
  const { lang, t } = useI18n();
  // The owner asked for a read-aloud line. It is the browser's own voice,
  // never Myra, and it never asks for a token or opens the microphone.
  const speech = useBrowserSpeech();
  // Owner directive 2026-12-13: the person enables and verifies the microphone
  // first; Myra then receives that same stream and never opens one herself.
  const mic = useMicrophoneCheck(microphoneDeps);
  const micStreamRef = useRef<MediaStream | null>(null);
  micStreamRef.current = mic.heard && isLiveStream(mic.stream) ? mic.stream : null;
  // Ending or abandoning a call always closes the local microphone. A start that
  // failed before the SDK received it would otherwise leave it open (Codex,
  // e22fd81). After a normal ending the SDK has already stopped it.
  const releaseMicrophoneRef = useRef(mic.release);
  releaseMicrophoneRef.current = mic.release;
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  /** Sign-in detection: unknown until /api/auth/me answers. */
  const [signIn, setSignIn] = useState<'checking' | 'signed-in' | 'signed-out'>('checking');
  const [error, setError] = useState<LiveError | null>(null);
  /** The browser's own words for a microphone failure, shown beside micFailed. */
  const [micDetail, setMicDetail] = useState<string | null>(null);
  /** The microphone help under a blocked error is opened only on request. */
  const [micHelpOpen, setMicHelpOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  /** Set once by each natural warning before Anam's own session length; never a countdown. */
  const [nearEndNotice, setNearEndNotice] = useState<'minuteLeft' | 'finalWarning' | null>(null);
  /** The SDK's SERVER_WARNING, kept for diagnosis only; no UI text. */
  const [serverWarning, setServerWarning] = useState<string | null>(null);
  /** A 401 during a call: the call continues and the person is told to sign in afterwards. */
  const [keepAliveNotice, setKeepAliveNotice] = useState(false);
  const [text, setText] = useState('');
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [consented, setConsented] = useState(false);
  /** The live transcript opens only on request; the video keeps one clipped line. */
  const [showConversation, setShowConversation] = useState(readConversationChoice);
  // W11: the pre-call card reveals consent in place after Start conversation.
  const [precallStarted, setPrecallStarted] = useState(false);
  // After a call the welcome panel returns exactly as approved: consent waits
  // again for the first press (owner live test 2026-12-14).
  useEffect(() => {
    if (phase === 'stopped') setPrecallStarted(false);
  }, [phase]);

  // Owner directive 2026-12-14 (Codex finding 2 on e22fd81): the microphone is
  // opened only after the live-call consent is ticked, as the app's own privacy
  // text promises. Pressing a microphone control first shows and focuses the
  // consent; ticking it then opens the microphone that was asked for.
  // Unticking it before a call closes the microphone again.
  const consentedRef = useRef(consented);
  consentedRef.current = consented;
  const microphoneAskedRef = useRef(false);
  const consentBoxRef = useRef<HTMLInputElement | null>(null);
  const [consentFocusRequest, setConsentFocusRequest] = useState(0);
  const askForConsentFirst = useCallback(() => {
    microphoneAskedRef.current = true;
    setPrecallStarted(true);
    setConsentFocusRequest((count) => count + 1);
  }, []);
  const consentedMic: MicrophoneCheck = useMemo(
    () => ({
      ...mic,
      enable: async () => {
        if (!consentedRef.current) {
          askForConsentFirst();
          return;
        }
        await mic.enable();
      },
      select: async (deviceId: string) => {
        if (!consentedRef.current) {
          askForConsentFirst();
          return;
        }
        await mic.select(deviceId);
      },
    }),
    [mic, askForConsentFirst],
  );
  useEffect(() => {
    if (consentFocusRequest > 0) consentBoxRef.current?.focus();
  }, [consentFocusRequest]);
  const micEnableRef = useRef(mic.enable);
  micEnableRef.current = mic.enable;
  useEffect(() => {
    if (consented) {
      if (microphoneAskedRef.current) {
        microphoneAskedRef.current = false;
        void micEnableRef.current();
      }
      return;
    }
    microphoneAskedRef.current = false;
    // A start still waiting for its sign-in check is cancelled for good, so
    // ticking consent again cannot revive it (Codex, 577d2f2). The consent box
    // is hidden once a call is connecting, so no live call is affected.
    if (startingRef.current) generationRef.current += 1;
    // Every stop also releases it (see stop); this covers unticking before a call.
    releaseMicrophoneRef.current();
  }, [consented]);
  // W12: the local guide and Voice help are one click away, never stacked by default.
  const [precallGuideOpen, setPrecallGuideOpen] = useState(false);
  const [voiceHelpOpen, setVoiceHelpOpen] = useState(false);
  const voiceHelpButtonRef = useRef<HTMLButtonElement | null>(null);
  const voiceHelpWasOpenRef = useRef(false);
  const [internalLowData, setInternalLowData] = useState(lowData);
  const lowDataNow = onLowDataChange === undefined ? internalLowData : lowData;
  const chooseLowData = (next: boolean): void => {
    if (onLowDataChange !== undefined) onLowDataChange(next);
    else {
      setInternalLowData(next);
      try {
        window.localStorage.setItem('psc.myra.textOnly', next ? '1' : '0');
      } catch {
        // The choice still lasts while this panel stays mounted.
      }
    }
  };
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [micPickerOpen, setMicPickerOpen] = useState(false);
  // W6: the Tour popover; it never adds a row to the call window.
  const [tourMenuOpen, setTourMenuOpen] = useState(false);
  const [videoRatio, setVideoRatio] = useState('3 / 2');
  const confirmRef = useRef<HTMLDivElement | null>(null);
  /** Live typing sits behind the Type button. */
  const [showTyping, setShowTyping] = useState(false);
  const [guardHeld, setGuardHeld] = useState(false);
  const [pendingAction, setPendingAction] = useState<LiveActionRequest | null>(null);
  const pendingActionRef = useRef<LiveActionRequest | null>(null);
  /** Set when something urgent came up: how it was said, and what it was about. */
  const [urgent, setUrgent] = useState<{ how: 'spoken' | 'typed'; concern: UrgentConcern } | null>(null);
  const urgentRef = useRef(urgent);
  urgentRef.current = urgent;
  const urgentHeardRef = useRef(new Set<string>());
  const [voiceNotice, setVoiceNotice] = useState<Exclude<VerbalIntent, 'none'> | null>(null);
  /** Myra's speech so far, by message id, while it is still arriving. */
  const streamedRef = useRef<Map<string, string>>(new Map());
  const historyRef = useRef<Caption[]>([]);
  const processedVoiceRef = useRef<Map<string, string>>(new Map());
  /** Spoken messages that already produced a page offer; the provider repeats its history. */
  const offeredMessagesRef = useRef<Set<string>>(new Set());
  /** Typed requests already acted on; the call history repeats them under another id. */
  const typedHandledRef = useRef<string[]>([]);
  /** A step done outside the app, waiting for the person to confirm it. */
  const [outside, setOutside] = useState<ReadyStep | null>(null);
  const [outsideNotice, setOutsideNotice] = useState<OutsideMessage | null>(null);
  const outsideRef = useRef<ReadyStep | 'checking' | null>(null);
  const [resourceTopics, setResourceTopics] = useState<readonly ResourceTopic[]>([]);
  const forgetOutside = useCallback(() => {
    outsideRef.current = null;
    setOutside(null);
    setOutsideNotice(null);
  }, []);
  const [sessionReady, setSessionReady] = useState(false);
  const greetedRef = useRef(false);
  const greetingRef = useRef(t.live.greeting);
  greetingRef.current = t.live.greeting;
  // What Myra says near the end, in the language chosen when she says it.
  const spokenRef = useRef(t.live.spoken);
  spokenRef.current = t.live.spoken;
  const [askForWords, setAskForWords] = useState(false);
  const clientRef = useRef<AnamClient | null>(null);
  const attemptRef = useRef<{ id: string; csrf: string } | null>(null);
  const toolUnregisterRef = useRef<Array<() => void>>([]);
  const toolActionGenerationRef = useRef(0);
  const startupTimerRef = useRef<number | null>(null);
  const startupPromiseRef = useRef<Promise<void> | null>(null);
  /** Set once the SDK reports its first video frame is playing; reset per start. */
  const firstFrameSeenRef = useRef(false);
  const firstFrameTimerRef = useRef<number | null>(null);
  const [firstFrameMissing, setFirstFrameMissing] = useState(false);
  const warningTimersRef = useRef<number[]>([]);
  const teardownRef = useRef<SharedTeardown | null>(null);
  /** A stop is reported at most once per attempt, whichever path completes first. */
  const reportedStopsRef = useRef<Set<string>>(new Set());
  /** A start that has not settled yet; a second click must not mint a second token. */
  const startingRef = useRef(false);
  const [endedBy, setEndedBy] = useState<'connection' | 'provider' | null>(null);
  useEffect(() => {
    onEndedByChange?.(endedBy);
  }, [endedBy, onEndedByChange]);
  /** The provider's limits decide length and activity; no local ending depends on this. */
  const noteActivity = useCallback(() => undefined, []);
  /** The optional note for a new conversation: in memory only, see useContinuity. */
  const continuity = useContinuity({
    phase,
    sessionReady,
    urgentActive: urgent !== null,
    captions,
    endedBy,
    send: (note) => {
      try {
        clientRef.current?.sendUserMessage(note);
        // Its echo in the history is not a request from the person.
        typedHandledRef.current.push(note.slice(0, MAX_CAPTION_TEXT).toLowerCase());
        noteActivity();
        return clientRef.current !== null;
      } catch {
        return false;
      }
    },
    // The note already asks Myra to welcome the person back.
    onSent: () => {
      greetedRef.current = true;
    },
  });
  const discardContinuity = continuity.discard;
  // Set once a live teardown fails or times out. The client is dropped at that
  // point, so no later stop can confirm teardown; only a reload clears it.
  const teardownUnconfirmedRef = useRef(false);
  const generationRef = useRef(0);
  const signInRequestRef = useRef(0);
  const mountedRef = useRef(true);
  /** Phase 2 assistance: the person's switch (off by default), the pointing outline and the verifying executor. */
  const { assist, granted: assistGranted, pointing, workflow, workflowEnded } = useMyraAssist(() => phaseRef.current === 'live');
  const [walkBusy, setWalkBusy] = useState(false);
  /** Phase 2 stage 3: the website tour. Myra is told only what the app verified; it ends with the assistance session. */
  const { tour, state: tourState } = useTour(assist, {
    mayMove: () => pendingActionRef.current === null && outsideRef.current === null,
    onEvent: (event) => {
      const text = tourContext(event);
      if (text !== null) tellMyra(text);
    },
  });
  const videoId = `anam-myra-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const speechSourceId = useId();
  // The page must not move while a card asks about it: a running tour waits.
  const cardWaiting = pendingAction !== null || outside !== null;
  useEffect(() => {
    if (cardWaiting && tourState.phase === 'running') tour.pause();
  }, [cardWaiting, tourState.phase, tour]);

  const clearTimers = useCallback(() => {
    for (const timer of warningTimersRef.current) window.clearTimeout(timer);
    warningTimersRef.current = [];
    if (startupTimerRef.current !== null) {
      window.clearTimeout(startupTimerRef.current);
      startupTimerRef.current = null;
    }
    if (firstFrameTimerRef.current !== null) {
      window.clearTimeout(firstFrameTimerRef.current);
      firstFrameTimerRef.current = null;
    }
  }, []);

  const clearToolHandlers = useCallback(() => {
    for (const unregister of toolUnregisterRef.current) {
      try {
        unregister();
      } catch {
        // A closing SDK client may already have dropped its handlers.
      }
    }
    toolUnregisterRef.current = [];
    // Assistance belongs to one live session: whatever ends it revokes it.
    assist.auth.revoke('stop');
  }, [assist]);

  /** A stop is reported at most once per attempt, and only after confirmation. */
  const reportStopOnce = useCallback(async (attempt: StopAttempt | null): Promise<void> => {
    if (attempt === null || reportedStopsRef.current.has(attempt.id)) return;
    reportedStopsRef.current.add(attempt.id);
    await reportAnamAttempt({ attemptId: attempt.id, action: 'stop', csrf: attempt.csrf });
  }, []);

  const stopStreamingBounded = useCallback(async (client: AnamClient): Promise<boolean> => {
    try {
      await new Promise<void>((resolve, reject) => {
        // This timer is intentionally not cleared by clearTimers(): a teardown
        // that starts before unmount must keep its 10-second bound afterwards.
        const timer = window.setTimeout(() => reject(new Error('stop-timeout')), STOP_TIMEOUT_MS);
        void client.stopStreaming().then(
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          () => {
            window.clearTimeout(timer);
            reject(new Error('stop-failed'));
          },
        );
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  /**
   * The one teardown for the current client and attempt. Remote close, End,
   * unmount and a cancelled startup all share this promise: nothing releases
   * the guard, browser speech or the attempt until it settles, and the stop is
   * reported only when teardown is confirmed. A cancelled startup is waited
   * for first, because the SDK can accept a stop before its stream exists.
   */
  const beginTeardown = useCallback(
    (client: AnamClient | null, attempt: StopAttempt | null, startup: Promise<void> | null): Promise<boolean> => {
      const existing = teardownRef.current;
      if (existing !== null) return existing.promise;

      let resolve!: (confirmed: boolean) => void;
      const promise = new Promise<boolean>((settle) => {
        resolve = settle;
      });
      const handle: SharedTeardown = { promise, attempt, holdRelease: null, reported: false };
      teardownRef.current = handle;
      // The teardown now owns these; no later stop path may start a second one.
      if (clientRef.current === client) clientRef.current = null;
      if (attemptRef.current?.id === attempt?.id) attemptRef.current = null;
      if (startupPromiseRef.current === startup) startupPromiseRef.current = null;

      const done = (confirmed: boolean): void => {
        if (teardownRef.current === handle) teardownRef.current = null;
        if (confirmed) {
          if (!handle.reported) {
            handle.reported = true;
            void reportStopOnce(attempt);
          }
          // An unmount may have taken the cross-panel hold while this teardown
          // was already in flight; only a confirmed teardown releases it.
          handle.holdRelease?.();
          handle.holdRelease = null;
          setMyraSpeechActive(speechSourceId, false);
        } else {
          teardownUnconfirmedRef.current = true;
          markCallUnconfirmed();
        }
        resolve(confirmed);
      };

      // The start settled only after the bound expired. Stop it now and release
      // only if that stop confirms; the attempt report is still sent once.
      const lateStop = async (): Promise<void> => {
        if (client !== null && (await stopStreamingBounded(client))) done(true);
      };

      void (async () => {
        if (startup !== null) {
          const settled = await new Promise<boolean>((settle) => {
            const bound = window.setTimeout(() => settle(false), UNMOUNT_STARTUP_BOUND_MS);
            const finish = (): void => {
              window.clearTimeout(bound);
              settle(true);
            };
            startup.then(finish, finish);
          });
          if (!settled) {
            // Never report a stop before the startup has settled. Ask the SDK
            // to stop once now, keep every guard, and try again on the late
            // settlement (however late it arrives).
            if (client !== null) void stopStreamingBounded(client);
            if (teardownRef.current === handle) teardownRef.current = null;
            teardownUnconfirmedRef.current = true;
            resolve(false);
            startup.then(() => void lateStop(), () => void lateStop());
            return;
          }
        }
        if (client === null) {
          // With no client after an unconfirmed teardown there is nothing to
          // stop, which is not the same as a confirmed teardown.
          done(!teardownUnconfirmedRef.current);
          return;
        }
        done(await stopStreamingBounded(client));
      })();
      return promise;
    },
    [reportStopOnce, speechSourceId],
  );

  const stopInternal = useCallback(async (next: Phase, message?: LiveError) => {
    // Every stop request joins the teardown already in flight (a remote close,
    // End in the same moment, unmount) instead of releasing its guard.
    const inFlight = teardownRef.current;
    if (inFlight !== null) {
      await inFlight.promise;
      return;
    }

    generationRef.current += 1;
    toolActionGenerationRef.current += 1;
    clearTimers();
    clearToolHandlers();
    forgetOutside();
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(null);
    const client = clientRef.current;
    const attempt = attemptRef.current;
    const startup = startupPromiseRef.current;
    if (mountedRef.current) {
      // Every stop clears the person's live consent, even when there was no
      // client to stop (a token that never reached the SDK).
      setMuted(false);
      setConsented(false);
      releaseMicrophoneRef.current();
    }

    if (client === null && attempt === null && startup === null) {
      if (teardownUnconfirmedRef.current) {
        // Nothing is left to retry: the earlier session may still be open.
        if (mountedRef.current) {
          setGuardHeld(true);
          setError('closing');
          setPhase('error');
        }
        return;
      }
      if (mountedRef.current) {
        setGuardHeld(false);
        if (next === 'error') {
          setError(message ?? 'unavailable');
          setPhase('error');
        } else {
          setPhase(next);
        }
      }
      return;
    }

    if (mountedRef.current) {
      setPhase('stopping');
      // Start stays held for the whole teardown, whichever path completes it.
      setGuardHeld(true);
    }
    const confirmed = await beginTeardown(client, attempt, startup);
    if (!mountedRef.current) return;
    if (!confirmed) {
      // Do not release the guard or claim a clean stop: the provider may still
      // have an active session. A page reload is required before another start.
      setGuardHeld(true);
      setError('closing');
      setPhase('error');
      return;
    }
    setGuardHeld(false);
    if (next === 'error') {
      setError(message ?? 'unavailable');
      setPhase('error');
    } else {
      setPhase(next);
    }
  }, [beginTeardown, clearTimers, clearToolHandlers]);

  // Authentication/session changes are a privacy boundary: never leave a live
  // Anam session, a pending token request or its transcript attached to a
  // different sign-in state.
  useEffect(
    () =>
      subscribeSessionChange(() => {
        // Always invalidate the generation, including the window before the
        // token response has created any client/attempt/startup reference.
        generationRef.current += 1;
        toolActionGenerationRef.current += 1;
        clearTimers();
        clearToolHandlers();
        forgetOutside();
        pendingActionRef.current = null;
        setPendingAction(null);
        setConsented(false);
        setCaptions([]);
        discardContinuity();
        // The next person at this screen must not see what the last one said.
        setUrgent(null);
        setResourceTopics([]);
        historyRef.current = [];
        streamedRef.current = new Map();
        processedVoiceRef.current = new Map();
        setText('');
        if (clientRef.current !== null || attemptRef.current !== null || startupPromiseRef.current !== null) {
          void stopInternal('stopped');
        } else if (guardHeldRef.current || callMayBeOpen()) {
          // Nothing of the earlier person stays, but the microphone may still be
          // open: that is true whoever is signed in, so say so.
          setError('closing');
          setPhase('error');
        } else {
          setPhase('idle');
          setError(null);
        }
      }),
    [clearTimers, discardContinuity, forgetOutside, stopInternal],
  );

  // Myra may speak from the moment a live session starts connecting until its
  // teardown is confirmed. Browser read-aloud is cancelled and refused for that
  // whole span, including a failed or timed-out teardown (guardHeld), which may
  // leave the session open. Unmount releases it only after teardown completes.
  const guardHeldRef = useRef(false);
  useEffect(() => {
    guardHeldRef.current = guardHeld;
    setMyraSpeechActive(
      speechSourceId,
      guardHeld || phase === 'connecting' || phase === 'live' || phase === 'stopping',
    );
  }, [guardHeld, phase, speechSourceId]);

  // The shell rebuilt this panel after a page restore while an earlier call could
  // not be confirmed closed: say so, and allow no new call until a reload.
  const heldForOldCallRef = useRef(false);
  useEffect(() => {
    if (microphoneMayBeOpen) {
      if (phaseRef.current !== 'idle') return;
      heldForOldCallRef.current = true;
      teardownUnconfirmedRef.current = true;
      setGuardHeld(true);
      setError('closing');
      setPhase('error');
      return;
    }
    // The old call has since been confirmed closed: go back to normal, but only
    // if this panel is still just holding the warning for it.
    if (!heldForOldCallRef.current) return;
    heldForOldCallRef.current = false;
    teardownUnconfirmedRef.current = false;
    if (phaseRef.current === 'error') {
      setGuardHeld(false);
      setError(null);
      setPhase('idle');
    }
  }, [microphoneMayBeOpen]);

  /**
   * Sign-in detection (owner directive 2026-12-13). The background check is
   * marked passive so it cannot extend the session; a check during a call is
   * never allowed to switch the panel away from the live conversation.
   */
  const requestSignInCheck = useCallback(async (passive: boolean): Promise<void> => {
    const request = ++signInRequestRef.current;
    try {
      const signedIn = await checkSignIn({ passive });
      if (request !== signInRequestRef.current) return;
      const now = phaseRef.current;
      if (!signedIn && (now === 'connecting' || now === 'live' || now === 'stopping')) return;
      setSignIn(signedIn ? 'signed-in' : 'signed-out');
    } catch {
      // An inconclusive check is not proof of sign-out; keep the current state.
    }
  }, []);

  // Check when the panel appears, and again when the tab becomes visible.
  useEffect(() => {
    void requestSignInCheck(true);
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void requestSignInCheck(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [requestSignInCheck]);

  // A sign-in change (this tab or another) also re-checks, so the signed-out
  // state appears without waiting for the next Start or focus.
  useEffect(
    () =>
      subscribeSessionChange(() => {
        void requestSignInCheck(false);
      }),
    [requestSignInCheck],
  );

  // Expanding Myra's face into the full panel is another appearance.
  const wasFaceOnlyRef = useRef(faceOnly);
  useEffect(() => {
    if (wasFaceOnlyRef.current && !faceOnly) void requestSignInCheck(true);
    wasFaceOnlyRef.current = faceOnly;
  }, [faceOnly, requestSignInCheck]);

  // While a conversation is connecting or live, a non-passive check every five
  // minutes keeps an idle-rolling session alive. A 401 never ends the call; it
  // only shows the notice, and the keep-alive stops when the call ends.
  useEffect(() => {
    if (phase !== 'connecting' && phase !== 'live') return undefined;
    const timer = window.setInterval(() => {
      void checkSignIn({ passive: false }).then(
        (signedIn) => {
          if (!signedIn) setKeepAliveNotice(true);
        },
        () => undefined,
      );
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const active = guardHeld || phase === 'connecting' || phase === 'live' || phase === 'stopping';
  useEffect(() => {
    onActiveChange?.(active);
  }, [active, onActiveChange]);

  // FW-1 W8: the pill's microphone indicator must show the real state.
  useEffect(() => {
    onMutedChange?.(muted);
  }, [muted, onMutedChange]);

  const toggleConversation = (): void => {
    setShowConversation((shown) => {
      rememberConversationChoice(!shown);
      return !shown;
    });
  };

  const closePopovers = (): boolean => {
    if (tourMenuOpen) {
      setTourMenuOpen(false);
      return true;
    }
    if (showConversation) {
      setShowConversation(false);
      rememberConversationChoice(false);
      return true;
    }
    return false;
  };

  // W10: focus goes into the confirmation popover, and Tab stays there until
  // the person confirms or cancels. No other popover traps focus.
  const confirmationOpen = pendingAction !== null || outside !== null;
  useEffect(() => {
    if (!confirmationOpen) return;
    const first = confirmRef.current?.querySelector<HTMLElement>('button, a[href], input, [tabindex]:not([tabindex="-1"])');
    first?.focus();
  }, [confirmationOpen]);

  // Escape closes an attached popover before anything else handles the key.
  useEffect(() => {
    if ((!showConversation && !tourMenuOpen) || confirmationOpen) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      if (tourMenuOpen) setTourMenuOpen(false);
      else {
        setShowConversation(false);
        rememberConversationChoice(false);
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [showConversation, tourMenuOpen, confirmationOpen]);

  // W12-c: Voice help is a popover. Escape closes it from the opener or from
  // inside it, before the companion itself handles the key.
  useEffect(() => {
    if (!voiceHelpOpen) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setVoiceHelpOpen(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [voiceHelpOpen]);

  // Closing Voice help returns focus to the control that opened it.
  useEffect(() => {
    if (voiceHelpWasOpenRef.current && !voiceHelpOpen) voiceHelpButtonRef.current?.focus();
    voiceHelpWasOpenRef.current = voiceHelpOpen;
  }, [voiceHelpOpen]);

  useEffect(() => {
    onNeedsAttention?.(pendingAction !== null || error !== null);
  }, [pendingAction, error, onNeedsAttention]);

  const leftBehind = urgent !== null || phase === 'stopped' || phase === 'error';
  useEffect(() => {
    onLeftBehind?.(leftBehind);
  }, [leftBehind, onLeftBehind]);
  useEffect(() => {
    onUrgentChange?.(urgent !== null);
  }, [urgent, onUrgentChange]);

  // The face alone cannot say what to do next, so the ending asks to be opened.
  const faceOnlyRef = useRef(faceOnly);
  faceOnlyRef.current = faceOnly;
  useEffect(() => {
    if ((phase === 'stopped' || phase === 'error') && faceOnlyRef.current) onEndedFaceOnly?.();
  }, [phase, onEndedFaceOnly]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      toolActionGenerationRef.current += 1;
      clearTimers();
      clearToolHandlers();
      const teardown = teardownRef.current;
      const client = clientRef.current;
      const attempt = attemptRef.current;
      const startup = startupPromiseRef.current;
      // An earlier teardown already failed or timed out and nothing is left to
      // retry: the session may still be open, so browser speech stays blocked.
      const alreadyUnconfirmed =
        teardownUnconfirmedRef.current ||
        (teardown === null && client === null && startup === null && guardHeldRef.current);
      if (alreadyUnconfirmed) {
        setMyraSpeechActive(speechSourceId, true);
        return;
      }
      if (teardown === null && client === null && attempt === null && startup === null) return;
      // From this moment until teardown is positively confirmed, the microphone
      // may still be on, and whoever builds the next panel must be able to say so.
      const releaseHold = markCallUnconfirmed();
      if (teardown !== null) {
        // The shared teardown survives this unmount (including its stop timeout)
        // and releases the hold only when it is confirmed.
        teardown.holdRelease = releaseHold;
        return;
      }
      const shared = beginTeardown(client, attempt, startup);
      void shared.then((confirmed) => {
        if (confirmed) releaseHold();
      });
    };
  }, [beginTeardown, clearTimers, clearToolHandlers, speechSourceId]);

  const start = useCallback(async () => {
    if (readTeardown(teardownRef) !== null || startingRef.current) return;
    if (phase === 'connecting' || phase === 'live' || phase === 'stopping') return;
    if (!consented) return;
    // Only a microphone the person enabled and that heard their voice is used.
    const verifiedMicrophone = micStreamRef.current;
    // Checked again here: the SDK can stop a track without an "ended" event.
    if (!isLiveStream(verifiedMicrophone)) return;
    if (attemptRef.current !== null || guardHeld) {
      setError('previousClosing');
      return;
    }

    const generation = generationRef.current + 1;
    generationRef.current = generation;
    startingRef.current = true;
    try {
      // Checked immediately before the token request: a sign-in that expired
      // while the panel sat open must show the sign-in state, with no token.
      let signedInNow = true;
      try {
        signedInNow = await checkSignIn();
      } catch {
        // A failed check is not proof of sign-out; the token route still decides.
        signedInNow = true;
      }
      if (generation !== generationRef.current || !mountedRef.current) return;
      // Consent withdrawn while the sign-in check was pending cancels the start
      // before any token or session (Codex, a5962dc). Unticking already closed
      // the microphone.
      // The microphone checked before the wait must still be the live one.
      if (!consentedRef.current || micStreamRef.current !== verifiedMicrophone || !isLiveStream(verifiedMicrophone)) {
        setPhase('idle');
        return;
      }
      if (!signedInNow) {
        // The start is abandoned, so the microphone is closed (Codex, e749338).
        releaseMicrophoneRef.current();
        setSignIn('signed-out');
        setError(null);
        setPhase('idle');
        return;
      }
      setSignIn('signed-in');

      setPhase('connecting');
      setError(null);
      setMicDetail(null);
      setMuted(false);
      setCaptions([]);
      setShowConversation(false);
      setShowTyping(false);
      historyRef.current = [];
      processedVoiceRef.current = new Map();
      offeredMessagesRef.current = new Set();
      typedHandledRef.current = [];
      setUrgent(null);
      urgentHeardRef.current = new Set();
      setResourceTopics([]);
      greetedRef.current = false;
      setSessionReady(false);
      setAskForWords(false);
      streamedRef.current = new Map();
      setEndedBy(null);
      setNearEndNotice(null);
      setKeepAliveNotice(false);
      setServerWarning(null);
      firstFrameSeenRef.current = false;
      setFirstFrameMissing(false);
      // A ticked note now waits for the new session to be ready; nothing is sent yet.
      continuity.takeForStart();

      startupTimerRef.current = window.setTimeout(() => {
        if (generation !== generationRef.current) return;
        void stopInternal('error', 'connectTimeout');
      }, STARTUP_TIMEOUT_MS);

      const grant = await requestAnamToken();
      if (generation !== generationRef.current || !mountedRef.current) {
        // The user closed/stopped while the token was in flight. Never create a
        // late client; release the minted attempt immediately.
        void reportStopOnce({ id: grant.attemptId, csrf: grant.csrf });
        return;
      }
      attemptRef.current = { id: grant.attemptId, csrf: grant.csrf };
      // The server decides how long this conversation may last.
      // Anam's own plan sets the session length. The app uses it only to time
      // Myra's natural warnings; it never ends a conversation because of it.
      const providerSeconds = normalizeProviderSessionSeconds(grant.providerSessionSeconds);
      const client = createClient(grant.token, {
        // Session-start HTTP retry is disabled. Transport reconnection by the
        // SDK stays inside the same already-started session; it does not mint a
        // new token or create another billable session.
        api: { retry: { maxAttempts: 1 } },
        metrics: { disableClientMetrics: true },
      });
      clientRef.current = client;

      // These handlers only run if the owner-configured Anam persona exposes
      // the matching client tools. They queue an action for explicit user
      // confirmation; the tool never changes the page or a field by itself.
      if (typeof client.registerToolCallHandler === 'function') {
        toolActionGenerationRef.current += 1;
        const toolGeneration = toolActionGenerationRef.current;
        const queueAction = (request: LiveActionRequest): boolean => {
          if (
            toolGeneration !== toolActionGenerationRef.current ||
            generation !== generationRef.current ||
            !mountedRef.current ||
            pendingActionRef.current !== null ||
            // One question at a time: a step done outside the app may be waiting.
            outsideRef.current !== null
          ) {
            return false;
          }
          processedVoiceRef.current = new Map(
            historyRef.current.filter((caption) => caption.role === 'user').map((caption) => [caption.id, caption.text]),
          );
          setVoiceNotice(null);
          const bound = withDocumentBinding(request);
          pendingActionRef.current = bound;
          setPendingAction(bound);
          return true;
        };
        // Phase 2: while the person has authorised assistance these run without a
        // card each time (tier 0) and report only what the app verified; otherwise
        // they put the same confirm-first card on screen.
        const assistContext: Stage2ToolContext = {
          isCurrent: () =>
            toolGeneration === toolActionGenerationRef.current && generation === generationRef.current && mountedRef.current,
          auth: assist.auth,
          executor: assist.executor,
          workflows: assist.workflows,
          confirmationWaiting: () => pendingActionRef.current !== null || outsideRef.current !== null,
          queueConfirmation: queueAction,
        };
        // A new session starts with no memory of how an earlier tour ended.
        tour.reset();
        toolUnregisterRef.current.push(
          ...registerAssistTools(client, assistContext),
          ...registerTourTools(client, {
            isCurrent: assistContext.isCurrent,
            auth: assist.auth,
            tour,
            confirmationWaiting: assistContext.confirmationWaiting,
          }),
          ...registerStage2Tools(client, assistContext),
          ...registerCaseTools(client, assistContext),
          client.registerToolCallHandler('navigate_to_section', {
            onStart: async (payload) => {
              // Myra may name the page as the person said it ("Action Plan", "settings").
              const section = resolveSection(payload.arguments?.section);
              if (section === null) {
                console.warn('Myra asked for a page the app does not list:', String(payload.arguments?.section).slice(0, 60));
                return JSON.stringify({ status: 'rejected', reason: 'unsupported_section' });
              }
              const assisted = await tryAssistedNavigation(assistContext, section);
              if (assisted !== null) return assisted;
              const offered = pendingActionRef.current?.action;
              if (offered?.type === 'navigate' && offered.section === section) {
                return JSON.stringify({ status: 'awaiting_user_confirmation' });
              }
              const accepted = queueAction({
                action: { type: 'navigate', section },
                description: describeLiveAction({ type: 'navigate', section }),
              });
              return accepted
                ? JSON.stringify({ status: 'awaiting_user_confirmation' })
                : JSON.stringify({ status: 'rejected', reason: 'action_not_available' });
            },
          }),
          client.registerToolCallHandler('propose_draft_response', {
            onStart: async (payload) => {
              const text = payload.arguments?.text;
              // The same screen as every other proposed field: no passwords, ID or card numbers.
              const checked = validateFieldText(lookupField('employment.draft-response')!, text);
              if (!checked.ok) {
                return JSON.stringify({ status: 'rejected', reason: 'invalid_text' });
              }
              // The person's own words, already on offer, are not displaced.
              const offered = pendingActionRef.current;
              if (offered !== null && (offered.forDraft || offered.action.type === 'add-to-draft')) {
                return JSON.stringify({ status: 'awaiting_user_confirmation' });
              }
              const open = isDraftEditorOpen();
              const action = open
                ? { type: 'add-to-draft' as const, text: checked.value }
                : { type: 'navigate' as const, section: 'employment_notice' };
              const accepted = queueAction({
                action,
                description: describeLiveAction(action),
                ...(open ? {} : { forDraft: true }),
              });
              if (!accepted) return JSON.stringify({ status: 'rejected', reason: 'action_not_available' });
              return JSON.stringify(
                open
                  ? { status: 'awaiting_user_confirmation' }
                  : { status: 'awaiting_user_confirmation', note: 'draft_box_not_open_nothing_drafted' },
              );
            },
          }),
          client.registerToolCallHandler('propose_review_correction', {
            onStart: async (payload) => {
              const field = payload.arguments?.field;
              const text = payload.arguments?.text;
              const spec = REVIEW_CORRECTION_FIELDS.includes(field as (typeof REVIEW_CORRECTION_FIELDS)[number])
                ? lookupField(`review.${String(field)}`)
                : undefined;
              // The field's own limit and screen, so the box can hold and save what is offered.
              const checked = spec === undefined ? null : validateFieldText(spec, text);
              if (checked === null || !checked.ok) {
                return JSON.stringify({ status: 'rejected', reason: 'invalid_correction' });
              }
              const action = {
                type: 'prefill-review-correction' as const,
                field: field as (typeof REVIEW_CORRECTION_FIELDS)[number],
                text: checked.value,
              };
              const accepted = queueAction({ action, description: describeLiveAction(action) });
              return accepted
                ? JSON.stringify({ status: 'awaiting_user_confirmation' })
                : JSON.stringify({ status: 'rejected', reason: 'action_not_available' });
            },
          }),
        );
      }

      client.addListener(AnamEvent.CONNECTION_ESTABLISHED, () => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        if (startupTimerRef.current !== null) {
          window.clearTimeout(startupTimerRef.current);
          startupTimerRef.current = null;
        }
        startupPromiseRef.current = null;
        setPhase('live');
        if (AnamEvent.VIDEO_PLAY_STARTED !== undefined && !firstFrameSeenRef.current) {
          if (firstFrameTimerRef.current !== null) window.clearTimeout(firstFrameTimerRef.current);
          firstFrameTimerRef.current = window.setTimeout(() => {
            firstFrameTimerRef.current = null;
            if (generation !== generationRef.current || !mountedRef.current) return;
            setFirstFrameMissing(true);
          }, FIRST_FRAME_TIMEOUT_MS);
        }
        void reportAnamAttempt({ attemptId: grant.attemptId, action: 'started', csrf: grant.csrf });
        // Owner directive 2026-12-13: natural spoken warnings 60 s and 15 s
        // before Anam's own session length. There is no countdown and the app
        // never ends the call; Anam decides when the session expires.
        const warnBefore = (secondsBefore: number, kind: 'minuteLeft' | 'finalWarning'): void => {
          const delay = Math.max(0, (providerSeconds - secondsBefore) * 1000);
          const timer = window.setTimeout(() => {
            if (generation !== generationRef.current || !mountedRef.current) return;
            setNearEndNotice(kind);
            sayNearEnd(client, spokenRef.current[kind]);
          }, delay);
          warningTimersRef.current.push(timer);
        };
        if (providerSeconds > MINUTE_WARNING_BEFORE_SECONDS) {
          warnBefore(MINUTE_WARNING_BEFORE_SECONDS, 'minuteLeft');
        }
        if (providerSeconds > FINAL_WARNING_BEFORE_SECONDS) {
          warnBefore(FINAL_WARNING_BEFORE_SECONDS, 'finalWarning');
        }
      });
      if (AnamEvent.SESSION_READY !== undefined) {
        client.addListener(AnamEvent.SESSION_READY, () => {
          if (generation !== generationRef.current || !mountedRef.current) return;
          setSessionReady(true);
        });
      }
      if (AnamEvent.VIDEO_PLAY_STARTED !== undefined) {
        client.addListener(AnamEvent.VIDEO_PLAY_STARTED, () => {
          if (generation !== generationRef.current || !mountedRef.current) return;
          firstFrameSeenRef.current = true;
          if (firstFrameTimerRef.current !== null) {
            window.clearTimeout(firstFrameTimerRef.current);
            firstFrameTimerRef.current = null;
          }
          setFirstFrameMissing(false);
        });
      }
      // The SDK's own warning is kept for diagnosis only: no UI text, and it is
      // never sent to, or logged on, the server.
      if (AnamEvent.SERVER_WARNING !== undefined) {
        client.addListener(AnamEvent.SERVER_WARNING, (warning?: unknown) => {
          if (generation !== generationRef.current) return;
          setServerWarning(typeof warning === 'string' ? warning.slice(0, 200) : 'server-warning');
        });
      }
      if (AnamEvent.SESSION_READY !== undefined) {
        client.addListener(AnamEvent.SESSION_READY, () => {
          if (generation !== generationRef.current || !mountedRef.current) return;
          setSessionReady(true);
        });
      }
      // Only a close the app did not ask for reaches here (a local stop moves the generation on first).
      client.addListener(AnamEvent.CONNECTION_CLOSED, (code?: unknown, reason?: unknown) => {
        if (generation !== generationRef.current) return;
        const said = typeof reason === 'string' ? reason.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
        const why = String(code ?? '');
        console.warn('Live Myra connection closed:', why || '(no code)', said);
        if (mountedRef.current) {
          if (/WEBRTC_FAILURE|SIGNALLING_CLIENT_CONNECTION_FAILURE/.test(why)) setEndedBy('connection');
          else if (/SERVER_CLOSED_CONNECTION/.test(why)) setEndedBy('provider');
          // Anam closed at its own plan limit (or for another provider reason):
          // the plain ending message does not guess why.
          setNearEndNotice(null);
        }
        generationRef.current += 1;
        toolActionGenerationRef.current += 1;
        clearTimers();
        clearToolHandlers();
        forgetOutside();
        pendingActionRef.current = null;
        setPendingAction(null);
        const startup = startupPromiseRef.current;
        const attempt = { id: grant.attemptId, csrf: grant.csrf };
        if (mountedRef.current) {
          setPhase('stopped');
          setMuted(false);
          setConsented(false);
          // As on the local stop path: the guard, and Start, stay held until
          // teardown is positively confirmed. The same shared teardown survives
          // an unmount and keeps its 10-second bound.
          setGuardHeld(true);
          historyRef.current = [];
          processedVoiceRef.current = new Map();
        }
        // Started synchronously so an End pressed in the same moment joins this
        // teardown instead of finding no client and releasing the guard.
        const teardown = beginTeardown(client, attempt, startup);
        void teardown.then((confirmed) => {
          if (!mountedRef.current) return;
          if (!confirmed) {
            setGuardHeld(true);
            setError('closing');
            setPhase('error');
            return;
          }
          setGuardHeld(false);
        });
      });
      // The SDK reports every microphone failure with this event and passes the
      // browser's error text. Only a real refusal is called a permission denial.
      client.addListener(AnamEvent.MIC_PERMISSION_DENIED, (detail?: unknown) => {
        if (generation !== generationRef.current) return;
        const text = typeof detail === 'string' ? detail.trim().slice(0, 200) : '';
        console.warn('Live Myra microphone failure:', text || '(no detail)');
        const refused = text === '' || /permission (denied|dismissed)/i.test(text);
        if (mountedRef.current) setMicDetail(refused ? null : text);
        void stopInternal('error', refused ? 'micDenied' : 'micFailed');
      });
      client.addListener(AnamEvent.MESSAGE_HISTORY_UPDATED, (messages) => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        const next = messages
          .filter((message) => typeof message.content === 'string' && message.content.trim().length > 0)
          .map((message, index) => {
            const role = message.role === 'user' ? ('user' as const) : ('myra' as const);
            const content = message.content.trim();
            return {
              id: typeof message.id === 'string' && message.id.length > 0 ? message.id : `message-${index}`,
              role,
              text: (role === 'myra' ? withoutCue(content) : content).slice(0, MAX_CAPTION_TEXT),
            };
          })
          .filter((caption) => caption.text.length > 0);
        historyRef.current = next;
        for (const caption of next) {
          if (caption.role !== 'user') continue;
          // Checked first and on every wording of a message, which can grow while it is transcribed.
          const concern = detectUrgentConcern(caption.text);
          if (concern !== null) {
            offeredMessagesRef.current.add(caption.id);
            // History repeats old messages, so only new or longer words move what is on screen.
            const heardBefore = processedVoiceRef.current.get(caption.id) === caption.text;
            processedVoiceRef.current.set(caption.id, caption.text);
            if (!urgentHeardRef.current.has(caption.id)) {
              urgentHeardRef.current.add(caption.id);
              pauseForUrgent(concern, 'spoken');
            }
            // Housing links, on screen only, when the urgent words are about a home.
            if (!heardBefore && mentionsHome(caption.text)) setResourceTopics(['housing']);
            continue;
          }
          if (offeredMessagesRef.current.has(caption.id)) continue;
          const typed = typedHandledRef.current.indexOf(caption.text.toLowerCase());
          if (typed >= 0) {
            typedHandledRef.current.splice(typed, 1);
            offeredMessagesRef.current.add(caption.id);
            // Already answered when it was typed; it is not a spoken reply to the card.
            processedVoiceRef.current.set(caption.id, caption.text);
            continue;
          }
          if (offerFromMessage(caption.text, myraSaidBefore(next, caption.id))) offeredMessagesRef.current.add(caption.id);
        }
        noteActivity();
        setCaptions((current) => mergeCaptions(current, next));
      });
      // The history above arrives only when speech ends. These pieces arrive
      // while Myra talks, so captions keep up and speaking is not "quiet".
      client.addListener(AnamEvent.MESSAGE_STREAM_EVENT_RECEIVED, (piece) => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        noteActivity();
        if (piece?.role === 'user' || typeof piece?.id !== 'string' || typeof piece.content !== 'string') return;
        const spoken = ((streamedRef.current.get(piece.id) ?? '') + piece.content).slice(0, MAX_CAPTION_TEXT);
        streamedRef.current.set(piece.id, spoken);
        const shownText = withoutCue(spoken.trim());
        if (shownText.length === 0) return;
        setCaptions((current) => mergeCaptions(current, [{ id: piece.id, role: 'myra', text: shownText }]));
      });

      // This only initiates the connection. The panel does not claim "live"
      // until CONNECTION_ESTABLISHED fires; the startup timer above bounds it.
      const streamPromise = client.streamToVideoElement(videoId, verifiedMicrophone);
      startupPromiseRef.current = streamPromise;
      let streamFailed = false;
      let streamError: unknown = null;
      try {
        await streamPromise;
      } catch (caught) {
        streamFailed = true;
        streamError = caught;
      }
      if (startupPromiseRef.current === streamPromise) startupPromiseRef.current = null;

      if (generation !== generationRef.current) {
        // Cancellation happened while the SDK was creating its session. Join
        // the one shared teardown: it waits for this startup and reports only
        // once that teardown is confirmed. If it already finished, do not stop
        // the same client a second time.
        const activeTeardown = readTeardown(teardownRef);
        if (activeTeardown !== null) {
          await activeTeardown.promise;
        } else if (!teardownUnconfirmedRef.current && !reportedStopsRef.current.has(grant.attemptId)) {
          await beginTeardown(client, attemptRef.current, streamPromise);
        }
        return;
      }
      if (streamFailed) {
        await stopInternal('error', isProviderRefusal(streamError) ? 'providerRefused' : 'unavailable');
      }
    } catch (caught) {
      if (generation === generationRef.current) {
        const name = (caught as { name?: unknown } | null)?.name;
        if (name === 'AnamAuthError') {
          // A 401 from the token route is the same signed-out state, never a
          // generic error and never a token retry loop. Nothing will connect,
          // so clear the startup timer; otherwise it would turn the signed-out
          // panel into a late timeout error 25 seconds later.
          clearTimers();
          setSignIn('signed-out');
          setError(null);
          setConsented(false);
          setPhase('idle');
        } else if (name === 'AnamProviderRefusedError') {
          // No session was made, so the person's explicit consent stands. The
          // microphone is closed (Codex, e749338); Try again opens it again.
          releaseMicrophoneRef.current();
          clearTimers();
          if (mountedRef.current) {
            setGuardHeld(false);
            setError('providerRefused');
            setPhase('error');
          }
        } else {
          const failure: LiveError =
            name === 'AnamBusyError' ? 'busy' : isProviderRefusal(caught) ? 'providerRefused' : 'unavailable';
          await stopInternal('error', failure);
        }
      }
    } finally {
      startingRef.current = false;
    }
  }, [beginTeardown, clearTimers, consented, continuity, guardHeld, noteActivity, phase, reportStopOnce, stopInternal, videoId]);

  /**
   * Shows urgent help and stops sending the microphone. If it cannot be paused,
   * the call is ended instead, so the screen never claims a pause that did not
   * happen. Uses only refs and state setters, like the listener that calls it.
   */
  function pauseForUrgent(concern: UrgentConcern, how: 'spoken' | 'typed'): void {
    showUrgentHelp(concern);
    stopMicrophone(concern, how);
  }

  /** `tell` is false for words Myra was never sent: she is told nothing about them. */
  function stopMicrophone(concern: UrgentConcern, how: 'spoken' | 'typed', tell = how === 'spoken'): void {
    assist.auth.revoke('urgent');
    forgetOutside();
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(null);
    let paused = false;
    try {
      paused = clientRef.current?.muteInputAudio().isMuted === true;
    } catch {
      paused = false;
    }
    // Said whether or not the pause worked: the person needs to know what was sent.
    setUrgent({ how, concern });
    if (!paused) {
      void stopInternal('stopped');
      return;
    }
    setMuted(true);
    // A typed message was held back, so the provider is told nothing about it.
    if (tell) tellMyra(URGENT_CONTEXT);
  }

  /**
   * Urgent words written in the guide, which opens the help itself. A live call
   * stops sending the microphone. A call still starting is muted and ended, so it
   * never starts sending.
   */
  function onWrittenConcern(concern: UrgentConcern): void {
    assist.auth.revoke('urgent');
    const now = phaseRef.current;
    if (now === 'live') {
      // Words already spoken were sent; the notice keeps saying so.
      stopMicrophone(concern, urgentRef.current?.how === 'spoken' ? 'spoken' : 'typed', false);
      return;
    }
    if (now === 'connecting' || now === 'stopping') {
      try {
        clientRef.current?.muteInputAudio();
      } catch {
        // The call is being ended; if that fails too, the notice says what to do.
      }
      setUrgent({ how: 'typed', concern });
      if (now === 'connecting') void stopInternal('stopped');
      return;
    }
    // A call that would not close may still hold the microphone.
    if (guardHeldRef.current) setUrgent({ how: 'typed', concern });
  }
  const writtenConcernRef = useRef(onWrittenConcern);
  writtenConcernRef.current = onWrittenConcern;
  useEffect(() => subscribeWrittenConcern((concern) => writtenConcernRef.current(concern)), []);

  /** Tells Myra what the app did, so she does not claim something else. */
  function tellMyra(context: string): void {
    try {
      clientRef.current?.addContext?.(context);
    } catch {
      // What the person sees is correct whether or not Myra hears about it.
    }
  }

  // Stage 2: while guidance is on, Myra is told (compactly, without page text) which page is open.
  usePageAwareness(assistGranted && phase === 'live', tellMyra);

  // Turning guidance off withdraws a waiting field/save/walkthrough card; a pending
  // document-type card is the ask-first fallback for guidance being off, so it stays.
  const withdrawRef = useRef<() => void>(() => undefined);
  withdrawRef.current = () => {
    const waiting = pendingActionRef.current;
    if (waiting === null || waiting.action.type !== 'assist-card' || waiting.action.card.kind === 'select-document-type') return;
    pendingActionRef.current = null;
    setPendingAction(null);
    tellMyra(
      `The user declined this app action: ${waiting.description}. Nothing was changed. ${serializeResult(declinedCardResult(waiting.action.card, 'withdrawn'))}`,
    );
  };
  useEffect(
    () =>
      assist.auth.subscribe((change) => {
        if (!change.granted) withdrawRef.current();
      }),
    [assist],
  );

  // A walkthrough that ends (Stop, Escape, guidance off, the call ending) is told to Myra once.
  const walkingRef = useRef(workflow.status !== 'idle');
  useEffect(() => {
    const walking = workflow.status !== 'idle';
    if (walkingRef.current && !walking) {
      tellMyra('The guided walkthrough was stopped. Do not continue it or say it is still running. Nothing else changed.');
    }
    walkingRef.current = walking;
  }, [workflow.status]);

  /** A draft or correction proposal remembers which document it was made on. */
  function withDocumentBinding(request: LiveActionRequest): LiveActionRequest {
    return request.action.type === 'add-to-draft' || request.action.type === 'prefill-review-correction'
      ? { ...request, bind: documentKey(document, window.location.pathname) }
      : request;
  }

  /** Puts one proposal on screen. Nothing changes until Confirm is pressed. */
  function propose(request: LiveActionRequest, context: string): boolean {
    if (pendingActionRef.current !== null || outsideRef.current !== null) return false;
    setOutsideNotice(null);
    processedVoiceRef.current = new Map(
      historyRef.current.filter((caption) => caption.role === 'user').map((caption) => [caption.id, caption.text]),
    );
    setVoiceNotice(null);
    setAskForWords(false);
    const bound = withDocumentBinding(request);
    pendingActionRef.current = bound;
    setPendingAction(bound);
    tellMyra(context);
    return true;
  }

  /** Reads the plan first, then asks. Nothing is marked until Confirm. */
  function offerOutsideStep(step: OutsideStep): boolean {
    if (pendingActionRef.current !== null || outsideRef.current !== null) return false;
    outsideRef.current = 'checking';
    setOutsideNotice(null);
    setVoiceNotice(null);
    const generation = generationRef.current;
    void prepareOutsideStep(step).then((prepared) => {
      if (generation !== generationRef.current || !mountedRef.current || outsideRef.current !== 'checking') return;
      if (typeof prepared === 'string') {
        outsideRef.current = null;
        setOutsideNotice(prepared);
        tellMyra(`${OUTSIDE_CONTEXT[prepared]} Do not say it was recorded.`);
        return;
      }
      processedVoiceRef.current = new Map(
        historyRef.current.filter((caption) => caption.role === 'user').map((caption) => [caption.id, caption.text]),
      );
      outsideRef.current = prepared;
      setOutside(prepared);
      tellMyra(
        `The app is asking the user to confirm marking this step done: ${prepared.title.en}. Nothing is marked yet. Do not say it was recorded until the app says so.`,
      );
    });
    return true;
  }

  function confirmOutsideStep(): void {
    noteActivity();
    const ready = outsideRef.current;
    if (ready === null || ready === 'checking') return;
    outsideRef.current = null;
    setOutside(null);
    const generation = generationRef.current;
    void recordOutsideStep(ready).then((result) => {
      if (generation !== generationRef.current || !mountedRef.current) return;
      setOutsideNotice(result);
      tellMyra(
        result === 'saved'
          ? `The user confirmed, and the app marked this step done on their action plan: ${ready.title.en}.`
          : `${OUTSIDE_CONTEXT[result]} Do not say it was recorded.`,
      );
    });
  }

  function cancelOutsideStep(): void {
    noteActivity();
    forgetOutside();
    setVoiceNotice(null);
    tellMyra('The user declined to mark that step done. Nothing was changed.');
  }

  /**
   * Acts on what the person explicitly asked for: a draft or a page. Uses only
   * refs and state setters, so the copy captured by the SDK listener stays
   * correct.
   */
  function offerFromMessage(message: string, myraAsked = ''): boolean {
    const draft = detectDraftRequest(message);
    if (draft !== null) {
      if (!isDraftEditorOpen()) {
        const action = { type: 'navigate' as const, section: 'employment_notice' };
        return propose(
          { action, description: describeLiveAction(action), forDraft: true },
          'The user asked for a draft. No draft box is open, so nothing has been drafted. The app is offering to open Document assistance, where the draft box is at the last step. Do not say a draft exists.',
        );
      }
      if (draft.words === null) {
        setAskForWords(true);
        tellMyra(
          'The user asked for help drafting. The draft box is on screen and nothing has been added. Ask them to say or type "Add to my draft:" followed by their own words.',
        );
        return true;
      }
      const action = { type: 'add-to-draft' as const, text: draft.words };
      return propose(
        { action, description: describeLiveAction(action) },
        'The app is showing the user their words to add to the draft. Nothing has been added yet. Do not say it was added until the user confirms.',
      );
    }
    // Something they say they did, or a plain yes to Myra's own question about it.
    const step = detectOutsideStatement(message) ?? (isPlainYes(message) ? detectOutsideQuestion(myraAsked) : null);
    if (step !== null) return offerOutsideStep(step);
    const topics = detectResourceTopics(message);
    const [topic, also] = topics;
    if (topic !== undefined) {
      setResourceTopics(topics);
      tellMyra(
        `The app is showing these on screen, with links, what each does and its limits: ${resourceNames(topic, also).join('; ')}. Do not name other organisations or read out web addresses. You have not contacted anyone, cannot say whether they qualify, and must not give legal advice.${topic === 'child-support' ? CHILD_SUPPORT_CONTEXT : ''}`,
      );
      return true;
    }
    const section = detectNavigationRequest(message);
    if (section === null) return false;
    const action = { type: 'navigate' as const, section };
    const description = describeLiveAction(action);
    if (assist.auth.isGranted() && pendingActionRef.current === null && outsideRef.current === null) {
      // The person asked in their own words and turned guidance on: no card, but Myra
      // hears only what the app verified.
      const generation = generationRef.current;
      void assist.executor.run({ kind: 'navigate', section }, { granted: true, confirmed: false }).then((result) => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        tellMyra(`The user asked for this and guidance is on. ${result.detail}`);
      });
      return true;
    }
    return propose(
      { action, description },
      `The app is showing the user a confirmation for this: ${description}. Nothing has changed yet. Do not say the page is open until the user confirms.`,
    );
  }

  useEffect(() => {
    if (phase === 'live') tellMyra(`${LANGUAGE_CONTEXT[lang]} ${APP_FACTS}`);
    // tellMyra only touches the client ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, lang]);

  useEffect(() => {
    if (phase !== 'live') return undefined;
    const greet = () => {
      if (greetedRef.current) return;
      greetedRef.current = true;
      try {
        void clientRef.current?.talk?.(greetingRef.current)?.catch(() => undefined);
      } catch {
        // No greeting is better than a broken call; the person can simply speak.
      }
    };
    if (sessionReady) {
      greet();
      return undefined;
    }
    const timer = window.setTimeout(greet, GREETING_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [phase, sessionReady]);

  // Reloading or leaving the page cannot wait for the normal teardown, so the
  // stop is reported first; the stream closes with the page either way. The
  // shared teardown still runs and the report stays at most once per attempt.
  useEffect(() => {
    const onPageHide = () => {
      const attempt = attemptRef.current;
      if (clientRef.current === null || attempt === null) return;
      void reportStopOnce(attempt);
      void stopInternal('stopped');
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [reportStopOnce, stopInternal]);

  useEffect(() => {
    if (lowData && (phase === 'connecting' || phase === 'live')) void stopInternal('stopped');
  }, [lowData, phase, stopInternal]);

  const toggleMute = () => {
    const client = clientRef.current;
    if (client === null) return;
    noteActivity();
    const state = muted ? client.unmuteInputAudio() : client.muteInputAudio();
    setMuted(state.isMuted);
  };

  const sendText = (event: FormEvent) => {
    event.preventDefault();
    const value = text.trim();
    const client = clientRef.current;
    if (value.length === 0 || client === null || phase !== 'live') return;
    const concern = detectUrgentConcern(value);
    if (concern !== null) {
      setText('');
      noteActivity();
      pauseForUrgent(concern, 'typed');
      if (mentionsHome(value)) setResourceTopics(['housing']);
      return;
    }
    try {
      client.sendUserMessage(value);
      noteActivity();
      setCaptions((current) => mergeCaptions(current, [typedCaption(value, Date.now())]));
      setText('');
      const asked = myraSaidBefore(historyRef.current);
      if (offerFromMessage(value, asked)) typedHandledRef.current.push(value.slice(0, MAX_CAPTION_TEXT).toLowerCase());
    } catch {
      setError('sendFailed');
    }
  };

  useEffect(() => {
    if (pendingAction === null && outside === null) return;
    const newUserCaptions = historyRef.current.filter(
      (caption) => caption.role === 'user' && processedVoiceRef.current.get(caption.id) !== caption.text,
    );
    if (newUserCaptions.length === 0) return;
    let terminalIntent: 'cancel' | 'correction' | null = null;
    let confirmed = false;
    for (const caption of newUserCaptions) {
      processedVoiceRef.current.set(caption.id, caption.text);
      const intent = detectVerbalIntent(caption.text);
      if (intent === 'cancel' || intent === 'correction') {
        terminalIntent = intent;
        break;
      }
      if (intent === 'confirm') confirmed = true;
    }
    if (terminalIntent === null) {
      if (confirmed) setVoiceNotice('confirm');
      return;
    }
    // Cancellation/correction is safe to apply immediately because it changes
    // nothing. Myra is told what the user said so she can correct her proposal.
    forgetOutside();
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(terminalIntent);
    const client = clientRef.current;
    try {
      if (client !== null && typeof client.addContext === 'function') {
        client.addContext(
          terminalIntent === 'cancel'
            ? 'The user cancelled the pending app action by voice. Nothing was changed.'
            : 'The user asked to correct the pending app action by voice. Nothing was applied. Offer a corrected proposal and ask again.',
        );
      }
    } catch {
      // The pending action is already dismissed locally.
    }
  }, [captions, pendingAction, outside, forgetOutside]);

  const confirmPendingAction = () => {
    const request = pendingActionRef.current;
    if (request === null) return;
    noteActivity();
    pendingActionRef.current = null;
    setPendingAction(null);
    if (request.action.type === 'highlight-control' || request.action.type === 'press-control') {
      void carryOutConfirmedControl(request, request.action);
      return;
    }
    if (request.action.type === 'assist-card') {
      void carryOutConfirmedCard(request, request.action.card);
      return;
    }
    if (request.action.type === 'add-to-draft' || request.action.type === 'prefill-review-correction') {
      void carryOutConfirmedLegacyField(request, request.action);
      return;
    }
    const finishNavigation = request.action.type === 'navigate' ? assist.executor.expectNavigation(request.action.section) : null;
    const handled = dispatchLiveAction(request);
    const client = clientRef.current;
    if (handled && finishNavigation !== null) {
      // A section change is only reported done once the app has read back the new page.
      const generation = generationRef.current;
      tellMyra(
        `The user confirmed this app action: ${request.description}. The app is checking that it happened. Do not say it is open until the app says so.`,
      );
      void finishNavigation().then((result) => {
        if (generation !== generationRef.current || !mountedRef.current) return;
        tellMyra(
          result.status === 'done'
            ? `The user confirmed this app action: ${request.description}. It was applied in the application. ${result.detail}`
            : `The user confirmed this app action: ${request.description}. ${result.detail}`,
        );
      });
      return;
    }
    try {
      if (client !== null && typeof client.addContext === 'function') {
        client.addContext(
          handled
            ? `The user confirmed this app action: ${request.description}. It was applied in the application.`
            : `The user confirmed this app action, but it was not available on the current page: ${request.description}.`,
        );
      }
    } catch {
      // The visual confirmation already succeeded or failed independently.
    }
    if (!handled) {
      setError('actionUnavailable');
    }
  };

  /**
   * Adding to the response draft or prefilling a correction box. The app reads the box back before Myra is
   * told the words are there; a dispatch that merely returned true is not confirmation.
   */
  const carryOutConfirmedLegacyField = async (
    request: LiveActionRequest,
    action: Extract<LiveAction, { type: 'add-to-draft' | 'prefill-review-correction' }>,
  ): Promise<void> => {
    const generation = generationRef.current;
    if (request.bind !== undefined && request.bind !== documentKey(document, window.location.pathname)) {
      tellMyra(
        `The user confirmed this app action: ${request.description}. A different document is on screen than when these words were shown, so nothing was changed. Do not say they were added or filled in.`,
      );
      setError('actionUnavailable');
      return;
    }
    const handled = dispatchLiveAction(request);
    if (!handled) {
      tellMyra(`The user confirmed this app action, but it was not available on the current page: ${request.description}.`);
      setError('actionUnavailable');
      return;
    }
    const isDraft = action.type === 'add-to-draft';
    const control = isDraft ? 'employment.draft-text' : `review.input.${action.field}`;
    const words = action.text.trim();
    const holdsWords = (): boolean => {
      const box = document.querySelector(`[data-myra-control="${control}"]`) as HTMLInputElement | HTMLTextAreaElement | null;
      return box !== null && typeof box.value === 'string' && box.value.includes(words);
    };
    const deadline = Date.now() + 2000;
    while (!holdsWords() && Date.now() < deadline) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
      if (generation !== generationRef.current || !mountedRef.current) return;
    }
    if (generation !== generationRef.current || !mountedRef.current) return;
    if (holdsWords()) {
      tellMyra(
        isDraft
          ? `The user confirmed this app action: ${request.description}. It was applied in the application. The app read the draft box back and it holds the words. Nothing has been sent anywhere; the person can copy it after approving.`
          : `The user confirmed this app action: ${request.description}. It was applied in the application. The app read the correction box back and it holds the words. They are NOT saved yet.`,
      );
      return;
    }
    tellMyra(
      `The user confirmed this app action: ${request.description}. The app could not confirm the words are in the box. Do not say they were added; ask the person to check the screen. Nothing is confirmed.`,
    );
    setError('actionUnavailable');
  };

  /** Pointing at or pressing a control the person confirmed: Myra hears only what the app verified. */
  const carryOutConfirmedControl = async (
    request: LiveActionRequest,
    action: Extract<LiveAction, { type: 'highlight-control' | 'press-control' }>,
  ): Promise<void> => {
    const generation = generationRef.current;
    const result = await assist.executor.run(
      action.type === 'highlight-control'
        ? { kind: 'highlight', control: action.control }
        : { kind: 'press', control: action.control },
      { granted: assist.auth.isGranted(), confirmed: true },
    );
    if (generation !== generationRef.current || !mountedRef.current) return;
    tellMyra(`The user confirmed this app action: ${request.description}. ${result.detail}`);
    if (result.status !== 'done') setError('actionUnavailable');
  };

  /** A document type, field value, field save or walkthrough step the person confirmed: Myra hears only what the app verified. */
  const carryOutConfirmedCard = async (request: LiveActionRequest, card: AssistCard): Promise<void> => {
    const generation = generationRef.current;
    const grant = { granted: assist.auth.isGranted(), confirmed: true };
    let result: ActionResult;
    try {
      switch (card.kind) {
        case 'select-document-type':
          result = await assist.executor.run({ kind: 'select-document-type', type: card.type }, grant);
          break;
        case 'propose-field':
          result = await assist.executor.run({ kind: 'propose-field', field: card.field, text: card.text, bind: card.bind }, grant);
          break;
        case 'save-field':
          // `expect` is the words the person was shown; the app refuses to save anything else.
          result = await assist.executor.run({ kind: 'save-field', field: card.field, expect: card.text, bind: card.bind }, grant);
          break;
        case 'workflow-advance':
          result = await assist.workflows.next('person');
          break;
        case 'case-review-open':
          result = await assist.executor.run({ kind: 'case-open' }, grant);
          break;
      }
    } catch {
      if (generation !== generationRef.current || !mountedRef.current) return;
      tellMyra(`The user confirmed this app action: ${request.description}. The app hit a problem and could not confirm the result. Nothing is confirmed.`);
      setError('actionUnavailable');
      return;
    }
    if (generation !== generationRef.current || !mountedRef.current) return;
    tellMyra(`The user confirmed this app action: ${request.description}. ${result.detail}`);
    if (result.status !== 'done') setError('actionUnavailable');
  };

  /** The on-screen Next step button: the person's own click moves a walkthrough past a pause. */
  const nextWalkthroughStep = async (): Promise<void> => {
    if (walkBusy || pendingActionRef.current !== null || outsideRef.current !== null) return;
    noteActivity();
    const generation = generationRef.current;
    setWalkBusy(true);
    try {
      const result = await assist.workflows.next('person');
      if (generation !== generationRef.current || !mountedRef.current) return;
      tellMyra(`The person pressed Next step in the guided walkthrough. ${result.detail}`);
    } finally {
      if (mountedRef.current) setWalkBusy(false);
    }
  };

  const stopWalkthrough = (): void => {
    assist.workflows.stop('person');
  };

  const cancelPendingAction = () => {
    noteActivity();
    const request = pendingActionRef.current;
    pendingActionRef.current = null;
    setPendingAction(null);
    setVoiceNotice(null);
    const client = clientRef.current;
    try {
      if (client !== null && typeof client.addContext === 'function') {
        const card = request?.action.type === 'assist-card' ? request.action.card : null;
        client.addContext(
          `The user declined this app action: ${request?.description ?? 'the proposed action'}. Nothing was changed.` +
            (card === null ? '' : ` ${serializeResult(declinedCardResult(card, 'declined'))}`),
        );
      }
    } catch {
      // Cancellation is complete in the UI even if context delivery fails.
    }
  };

  /** The one local guide for this page: the companion's written guide or the Myra page form. */
  const openTextGuide = (): void => {
    setPrecallGuideOpen(true);
    if (onTypeInstead !== undefined) {
      onTypeInstead();
      return;
    }
    const guide =
      document.querySelector<HTMLElement>('[data-myra-text-guide]') ??
      document.querySelector<HTMLElement>('.assistant-chat input') ??
      document.querySelector<HTMLElement>('.myra-page textarea');
    guide?.focus();
  };

  const micMissing = !mic.heard || !isLiveStream(mic.stream);
  const startHint =
    signIn === 'signed-out' ||
    phase === 'live' ||
    phase === 'connecting' ||
    phase === 'stopping' ||
    phase === 'error' ||
    guardHeld
      ? null
      : micMissing
        ? t.live.startHintMic
        : !consented
          ? t.live.startHintConsent
          : null;
  const startHintId = `${videoId}-start-hint`;
  const listenText = [t.live.panelIntro, t.live.consent, t.live.urgentBefore].join(' ');
  const listenBlocked = phase === 'connecting' || phase === 'live' || phase === 'stopping' || guardHeld;

  const errorKind: 'providerRefused' | 'busy' | 'mic' | 'closing' | 'other' | 'unavailable' | null =
    error === null
      ? null
      : error === 'providerRefused'
        ? 'providerRefused'
        : error === 'busy'
          ? 'busy'
          : error === 'micDenied' || error === 'micFailed'
            ? 'mic'
            : guardHeld || error === 'closing' || error === 'previousClosing'
              ? 'closing'
              : error === 'sendFailed' || error === 'actionUnavailable'
                ? 'other'
                : 'unavailable';
  // Every live error is a catalog key, so show its own message (for example
  // the startup timeout); errorKind still decides which recovery actions appear.
  const errorMessage = error === null ? '' : t.live.errors[error];

  const inCall = phase === 'live' || phase === 'connecting' || phase === 'stopping';
  const pill = callState === 'pill';
  // Try again after a failed start. A start that failed closed the microphone,
  // so it is opened again and the person presses Start once it hears them.
  const retryStart = (): void => {
    if (isLiveStream(micStreamRef.current)) {
      void start();
      return;
    }
    setError(null);
    setPhase('idle');
    if (consented) void mic.enable();
  };
  const startDisabled =
    !consented ||
    !mic.heard ||
    !isLiveStream(mic.stream) ||
    phase === 'connecting' ||
    phase === 'stopping' ||
    phase === 'error' ||
    guardHeld;
  const cornerName = {
    'bottom-right': t.live.callCornerBottomRight,
    'bottom-left': t.live.callCornerBottomLeft,
    'top-left': t.live.callCornerTopLeft,
    'top-right': t.live.callCornerTopRight,
  }[corner];

  const providerDetails = (
    <>
      <p>{t.live.detailsAiLegal}</p>
      <p>{t.live.detailsSummary}</p>
      <ul>
        {t.live.detailsItems.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p>{t.live.detailsMic}</p>
      <p>{t.live.detailsSynthetic}</p>
      <p>{t.live.detailsCompanion}</p>
      <p>{t.live.detailsLocalGuide}</p>
      {t.live.voiceLanguageNote.length > 0 ? (
        // The live persona (Dana voice) speaks English only; never imply otherwise.
        <p className="anam-live-language-note">{t.live.voiceLanguageNote}</p>
      ) : null}
      {/* Anam's policies are published in English; hrefLang says so. */}
      <p>
        {t.live.policiesBefore}
        <a href={ANAM_PRIVACY_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
          {t.live.privacyPolicy}
        </a>
        {t.live.policiesBetweenFirst}
        <a href={ANAM_TERMS_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
          {t.live.terms}
        </a>
        {t.live.policiesBetweenSecond}
        <a href={ANAM_DPA_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
          {t.live.dpa}
        </a>
        {t.live.policiesAfter}
      </p>
    </>
  );

  const liveStage = (
    <div
      className={`anam-live-stage${inCall ? ' myra-call-stage' : ''}`}
      hidden={lowData && !faceOnly}
      style={{ '--myra-video-ratio': videoRatio, ...(inCall ? { aspectRatio: videoRatio } : {}) } as CSSProperties}
    >
      <video
        className="anam-live-video"
        id={videoId}
        autoPlay
        playsInline
        aria-label={t.live.videoLabel}
        style={{ aspectRatio: videoRatio }}
        onLoadedMetadata={(event) => {
          // W2: the stream's own ratio, read once metadata loads; 3:2 before.
          setVideoRatio(videoAspectRatio(event.currentTarget.videoWidth, event.currentTarget.videoHeight));
        }}
      />
      {phase !== 'live' ? (
        <div className="anam-live-placeholder">
          <img className="anam-live-placeholder-portrait" src="/myra-avatar.png" alt={t.companion.portraitLabel} />
          <span aria-hidden="true" hidden={faceOnly || precallCard}>
            {phase === 'connecting' && t.live.placeholderConnecting}
            {phase === 'stopping' && t.live.placeholderEnding}
            {(phase === 'idle' || phase === 'stopped' || phase === 'error') && t.live.placeholderIdle}
          </span>
        </div>
      ) : null}
      {phase === 'live' && !showConversation && captions.length > 0 ? (
        <div className="anam-live-captions anam-live-captions-overlay" aria-live="polite" aria-label={t.live.captionsLabel}>
          {captions.map((caption, index) => (
            <p
              key={`${caption.role}-${index}`}
              className={caption.role === 'user' ? 'anam-live-caption-user' : 'anam-live-caption-myra'}
              lang={caption.role === 'myra' ? lang : undefined}
            >
              <span className="visually-hidden" lang={lang}>
                {caption.role === 'user' ? t.live.captionYou : t.live.captionMyra}
              </span>
              {caption.text}
            </p>
          ))}
        </div>
      ) : null}
      {pill ? (
        <div className="myra-call-pill-meta">
          <span>{t.live.callHeader}</span>
          <span>{muted ? t.live.callMicrophoneOff : t.live.callMicrophoneOn}</span>
        </div>
      ) : null}
    </div>
  );

  const callStatus = (
    <p
      className="anam-live-status visually-hidden"
      role="status"
      aria-live="polite"
      hidden={pill}
    >
      {phase === 'connecting' && t.live.statusConnecting}
      {phase === 'stopping' && t.live.statusStopping}
      {phase === 'live' && format(t.live.statusLive, { mic: muted ? t.live.micMuted : t.live.micOn })}
    </p>
  );

  const errorNotice =
    error !== null ? (
      <div role="alert" className="anam-live-error" data-error-kind={errorKind ?? 'unavailable'}>
        <p>
          {errorMessage}
          {error === 'micFailed' && micDetail !== null ? ` (${micDetail})` : null}
        </p>
        <div className="anam-live-error-actions">
          {errorKind === 'busy' || errorKind === 'unavailable' || errorKind === 'providerRefused' ? (
            <button type="button" onClick={retryStart}>
              {t.live.mic.retry}
            </button>
          ) : null}
          {errorKind === 'mic' ? (
            <button
              type="button"
              className="anam-mic-link"
              aria-expanded={micHelpOpen}
              onClick={() => setMicHelpOpen((open) => !open)}
            >
              {t.live.mic.howToAllow}
            </button>
          ) : null}
          {errorKind !== 'other' ? (
            <button type="button" className="button-secondary" onClick={openTextGuide}>
              {t.live.typeInstead}
            </button>
          ) : null}
        </div>
        {errorKind === 'mic' && micHelpOpen ? <p className="anam-live-error-help">{t.live.mic.errors.denied}</p> : null}
      </div>
    ) : null;

  // After a call the dashboard shows the same approved welcome panel again (owner live test 2026-12-14).
  // An urgent notice keeps the full aftermath (its links and the text guide) in view.
  if (precallCard && (phase === 'idle' || (phase === 'stopped' && urgent === null)) && !guardHeld) {
    // Part 1: the approved hero. The portrait image is the picture before a
    // call; the video element is kept hidden only so the SDK has its target
    // when the person later starts. No video stage is drawn here.
    return (
      <section className="anam-live myra-precall" aria-label={t.live.regionLabel} data-anam-phase={phase} data-server-warning={serverWarning === null ? undefined : 'recorded'}>
        {/* Kept in the same first-child slot as the usual stage so navigation
            never remounts the video element. Hidden: the portrait is the
            pre-call picture, and no live stage is drawn. */}
        <div className="anam-live-stage myra-precall-video-anchor" hidden aria-hidden="true" style={{ display: 'none' }}>
          <video className="anam-live-video" id={videoId} autoPlay playsInline />
        </div>
        <img className="myra-precall-portrait" src="/myra-avatar.png" alt={t.companion.portraitLabel} />
        <div className={`myra-precall-copy myra-precall-panel${precallGuideOpen ? ' is-guide' : ''}`}>
            {precallGuideOpen ? (
              <>
                <button type="button" className="myra-precall-back" onClick={() => setPrecallGuideOpen(false)}>
                  {t.companion.precallBack}
                </button>
                <div className="myra-precall-guide" aria-label={t.live.typeInstead}>
                  <PageGuidance />
                  <LocalGuideDriver visible />
                  <div className="dash myra-site-dock-scope">
                    <AssistantPanel compact />
                  </div>
                </div>
              </>
            ) : (
              <>
                <h2 className="myra-precall-title">{t.companion.greeting}</h2>
                <p className="myra-precall-welcome">{t.companion.precallWelcome}</p>
                <p className="myra-precall-disclosure">{t.companion.disclosure}</p>
                {phase === 'stopped' ? (
                  // Says once why the call ended and that the text guide remains.
                  <p className="anam-live-status myra-precall-ended" role="status" aria-live="polite">
                    {endedBy === 'connection'
                      ? t.live.endedConnection
                      : endedBy === 'provider'
                        ? t.live.endedProvider
                        : t.live.statusStopped}
                  </p>
                ) : null}

                {signedOut || signIn === 'signed-out' ? (
                  <>
                    <p className="myra-precall-signedout">{t.companion.precallSignedOut}</p>
                    <div className="myra-precall-actions">
                      <a className="myra-precall-primary" href="/account?next=dashboard">
                        {t.companion.precallSignIn}
                      </a>
                      <button
                        type="button"
                        className="myra-precall-secondary"
                        onClick={() => {
                          setPrecallGuideOpen(true);
                          onTypeInstead?.();
                        }}
                      >
                        {t.live.typeInstead}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {precallStarted ? (
                      <div className="myra-precall-consent">
                        <div className="anam-live-consent">
                          <input
                            id={`${videoId}-precall-consent`}
                            ref={consentBoxRef}
                            type="checkbox"
                            checked={consented}
                            onChange={(event) => setConsented(event.target.checked)}
                          />
                          <label htmlFor={`${videoId}-precall-consent`}>{t.live.consent}</label>
                        </div>
                        <p className="anam-live-urgent-before">{t.live.urgentBefore}</p>
                        {startHint !== null ? <p className="anam-live-start-hint">{startHint}</p> : null}
                      </div>
                    ) : null}

                    <div className="myra-precall-actions">
                      {!lowDataNow ? (
                        <button
                          type="button"
                          className="myra-precall-primary"
                          onClick={() => {
                            if (!precallStarted) {
                              setPrecallStarted(true);
                              return;
                            }
                            if (!startDisabled) void start();
                          }}
                          disabled={precallStarted && startDisabled}
                          aria-describedby={precallStarted && startHint !== null ? startHintId : undefined}
                        >
                          {t.live.start}
                        </button>
                      ) : null}
                      {!precallStarted ? (
                        <button
                          type="button"
                          className="myra-precall-secondary"
                          onClick={() => {
                            setPrecallGuideOpen(true);
                            onTypeInstead?.();
                          }}
                        >
                          {t.live.typeInstead}
                        </button>
                      ) : null}
                    </div>

                    {lowDataNow ? <p className="myra-companion-textonly">{t.companion.textOnlyNote}</p> : null}

                    <div className="myra-precall-mic" role="status" aria-live="polite">
                      <span className="myra-precall-mic-icon" aria-hidden="true">
                        🎙
                      </span>
                      {mic.status === 'idle' ? (
                        <button type="button" className="myra-mic-link" onClick={() => void consentedMic.enable()}>
                          {t.companion.precallMicOff}
                        </button>
                      ) : null}
                      {mic.status === 'requesting' ? <span>{t.live.mic.requesting}</span> : null}
                      {mic.status === 'error' && mic.error !== null ? (
                        <span className="myra-precall-blocked">
                          {t.companion.precallMicBlocked}{' '}
                          <button
                            type="button"
                            className="myra-mic-link"
                            aria-expanded={micHelpOpen}
                            onClick={() => setMicHelpOpen((open) => !open)}
                          >
                            {t.live.mic.howToAllow}
                          </button>{' '}
                          <button type="button" className="myra-mic-link" onClick={() => void consentedMic.enable()}>
                            {t.live.mic.retry}
                          </button>
                        </span>
                      ) : null}
                      {mic.status === 'ready' ? (
                        <>
                          <span>{mic.heard ? t.companion.precallMicReady : t.companion.precallListening}</span>
                          {mic.devices.length > 1 ? (
                            <button
                              type="button"
                              className="myra-mic-link"
                              aria-expanded={micPickerOpen}
                              onClick={() => setMicPickerOpen((open) => !open)}
                            >
                              {t.live.mic.change}
                            </button>
                          ) : null}
                          {mic.devices.length > 1 && micPickerOpen ? (
                            <span className="myra-precall-picker">
                              <label htmlFor={`${videoId}-mic`}>{t.live.mic.choose}</label>{' '}
                              <select
                                id={`${videoId}-mic`}
                                value={mic.deviceId ?? ''}
                                onChange={(event) => void consentedMic.select(event.target.value)}
                              >
                                {mic.devices.map((device) => (
                                  <option key={device.id} value={device.id}>
                                    {device.label}
                                  </option>
                                ))}
                              </select>
                            </span>
                          ) : null}
                        </>
                      ) : null}
                      {mic.status === 'error' && micHelpOpen && mic.error !== null ? (
                        <span className="myra-precall-help">{t.live.mic.errors[mic.error.kind]}</span>
                      ) : null}
                    </div>
                  </>
                )}

                <div className="myra-precall-links">
                  <button
                    type="button"
                    className="myra-precall-link"
                    disabled={!speech.supported || listenBlocked}
                    onClick={() => {
                      if (speech.speaking) speech.stop();
                      else speech.speak(listenText);
                    }}
                  >
                    {t.companion.precallListen}
                  </button>
                  <button
                    type="button"
                    className="myra-precall-link"
                    aria-expanded={privacyOpen}
                    onClick={() => setPrivacyOpen((open) => !open)}
                  >
                    {t.companion.precallPrivacy}
                  </button>
                  <button
                    ref={voiceHelpButtonRef}
                    type="button"
                    className="myra-precall-link myra-precall-voice-button"
                    aria-expanded={voiceHelpOpen}
                    aria-controls={`${videoId}-voice-help`}
                    onClick={() => setVoiceHelpOpen((open) => !open)}
                  >
                    <span aria-hidden="true" className="myra-precall-voice-icon">
                      🎙<sup>?</sup>
                    </span>{' '}
                    {t.companion.precallVoiceHelp}
                  </button>
                </div>

                <details className="anam-live-details myra-precall-details" open={privacyOpen}>
                  <summary className="visually-hidden">{t.live.detailsHeading}</summary>
                  {providerDetails}
                  <p className="myra-precall-replay">
                    <a href="/dashboard?welcome=1">{t.myraIntro.replay}</a>
                  </p>
                  <label className="myra-precall-lowdata">
                    <input type="checkbox" checked={lowDataNow} onChange={(event) => chooseLowData(event.target.checked)} />
                    {t.companion.precallLowData}
                  </label>
                </details>
              </>
            )}
          </div>
          {voiceHelpOpen ? (
          <div
            id={`${videoId}-voice-help`}
            className="myra-precall-voice-popover"
            role="dialog"
            aria-modal="false"
            aria-label={t.companion.precallVoiceHelp}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              event.stopPropagation();
              setVoiceHelpOpen(false);
            }}
          >
            <button type="button" className="myra-precall-back" autoFocus onClick={() => setVoiceHelpOpen(false)}>
              {t.companion.precallCloseVoice}
            </button>
            <VoiceControl pageLabel={pageLabel} />
          </div>
          ) : null}
      </section>
    );
  }

  if (inCall) {
    const confirm = (pendingAction !== null || outside !== null) && (
      <div className="myra-call-notices" aria-label={t.live.callNoticesLabel}>
        <div
          className="myra-call-confirm"
          data-myra-popover="confirm"
          ref={confirmRef}
          role="dialog"
          aria-modal="true"
          aria-label={t.live.callConfirmLabel}
          onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            const focusable = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
            ).filter((element) => !element.hasAttribute('disabled'));
            if (focusable.length === 0) return;
            const first = focusable[0]!;
            const last = focusable[focusable.length - 1]!;
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }}
        >
          {pendingAction !== null ? (
            <section className="anam-live-action" aria-labelledby="anam-live-action-heading">
              <h3 id="anam-live-action-heading">{t.live.actionHeading}</h3>
              {pendingAction.forDraft ? (
                <>
                  <p>{t.live.openDraftDescription}.</p>
                  <p>{t.live.draftNotOpenNote}</p>
                </>
              ) : pendingAction.action.type === 'add-to-draft' ? (
                <>
                  <p>{t.live.addToDraftDescription}:</p>
                  <blockquote className="anam-live-action-preview">{pendingAction.action.text}</blockquote>
                </>
              ) : pendingAction.action.type === 'assist-card' ? (
                <>
                  <p lang={lang}>{describeAssistCard(pendingAction.action.card, lang)}.</p>
                  {pendingAction.action.card.kind === 'propose-field' || pendingAction.action.card.kind === 'save-field' ? (
                    <blockquote className="anam-live-action-preview">{pendingAction.action.card.text}</blockquote>
                  ) : null}
                  <p className="anam-live-action-note">
                    {pendingAction.action.card.kind === 'propose-field'
                      ? t.live.assistFieldNote
                      : pendingAction.action.card.kind === 'save-field'
                        ? t.live.assistSaveNote
                        : pendingAction.action.card.kind === 'workflow-advance'
                          ? t.live.assistNextNote
                          : pendingAction.action.card.kind === 'case-review-open'
                            ? t.live.assistCaseOpenNote
                            : null}
                  </p>
                </>
              ) : lang === 'es' && pendingAction.action.type === 'navigate' ? (
                <p>{`Abrir: ${PAGE_NAMES_ES[pendingAction.action.section]}`}</p>
              ) : lang === 'es' &&
                (pendingAction.action.type === 'highlight-control' || pendingAction.action.type === 'press-control') ? (
                <p>{describeAssistAction(pendingAction.action, 'es')}.</p>
              ) : pendingAction.action.type === 'prefill-review-correction' ? (
                <p lang={lang}>{describeCorrectionCard(pendingAction.action.field, lang)}.</p>
              ) : (
                <p lang="en">{pendingAction.description}.</p>
              )}
              {pendingAction.action.type === 'prefill-review-correction' ? (
                <blockquote className="anam-live-action-preview">{pendingAction.action.text}</blockquote>
              ) : null}
              <p className="anam-live-action-note">{t.live.actionNote}</p>
              <div className="anam-live-action-buttons">
                <button type="button" className="button-secondary" onClick={cancelPendingAction}>
                  {t.live.actionCancel}
                </button>
                <button type="button" onClick={confirmPendingAction}>
                  {t.live.actionConfirm}
                </button>
              </div>
            </section>
          ) : null}
          {outside !== null ? (
            <section className="anam-live-action" aria-labelledby="anam-live-outside-heading">
              <h3 id="anam-live-outside-heading">{t.live.actionHeading}</h3>
              <p>{t.live.outsideDescription}:</p>
              <blockquote className="anam-live-action-preview">{outside.title[lang]}</blockquote>
              <p className="anam-live-action-note">{t.live.outsideNote}</p>
              <div className="anam-live-action-buttons">
                <button type="button" className="button-secondary" onClick={cancelOutsideStep}>
                  {t.live.actionCancel}
                </button>
                <button type="button" onClick={confirmOutsideStep}>
                  {t.live.actionConfirm}
                </button>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    );

    return (
      <section
        className={`anam-live myra-call${pill ? ' is-pill' : ''}`}
        aria-label={t.live.regionLabel}
        data-anam-phase={phase}
        data-myra-call=""
        data-server-warning={serverWarning === null ? undefined : 'recorded'}
        data-call-state={callState}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && closePopovers()) {
            event.stopPropagation();
            event.preventDefault();
          }
        }}
      >
        {liveStage}
        {callStatus}

        {!pill ? (
          <div className="myra-call-controls" role="group" aria-label={t.live.callControlLabel}>
            <button
              type="button"
              className="myra-call-button"
              aria-label={muted ? t.live.callMicrophoneOff : t.live.callMicrophoneOn}
              aria-pressed={muted}
              title={muted ? t.live.unmute : t.live.mute}
              onClick={toggleMute}
            >
              <span aria-hidden="true">{muted ? '🔇' : '🎙'}</span>
            </button>
            <button
              type="button"
              className="myra-call-button myra-call-end"
              aria-label={t.live.end}
              title={t.live.end}
              onClick={() => void stopInternal('stopped')}
            >
              <span aria-hidden="true">☎</span>
            </button>
            <button
              type="button"
              className={`myra-call-button${tourMenuOpen ? ' is-open' : ''}`}
              aria-label={
                tourState.phase !== 'idle' && tourState.tour !== null
                  ? `${t.live.callTour} · ${format(t.live.callTourProgress, { current: tourState.index + 1, total: tourState.total })}`
                  : assistGranted
                    ? `${t.live.callTour} · ${t.live.callGuideOn}`
                    : t.live.callTour
              }
              aria-expanded={tourMenuOpen}
              title={t.live.callTour}
              onClick={() => setTourMenuOpen((open) => !open)}
            >
              <span aria-hidden="true">🧭</span>
              {tourState.phase !== 'idle' || assistGranted ? (
                <span className="myra-call-chip">
                  {tourState.phase !== 'idle' && tourState.tour !== null
                    ? format(t.live.callTourProgress, { current: tourState.index + 1, total: tourState.total })
                    : t.live.callGuideOn}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              className={`myra-call-button${showConversation ? ' is-open' : ''}`}
              aria-label={t.live.callConversation}
              aria-expanded={showConversation}
              title={t.live.callConversation}
              onClick={toggleConversation}
            >
              <span aria-hidden="true">💬</span>
            </button>
          </div>
        ) : (
          <div className="myra-call-pill-actions">
            <button
              type="button"
              className="myra-call-button"
              aria-label={muted ? t.live.callMicrophoneOff : t.live.callMicrophoneOn}
              aria-pressed={muted}
              title={muted ? t.live.unmute : t.live.mute}
              onClick={toggleMute}
            >
              <span aria-hidden="true">{muted ? '🔇' : '🎙'}</span>
            </button>
            <button
              type="button"
              className="myra-call-button myra-call-end"
              aria-label={t.live.end}
              title={t.live.end}
              onClick={() => void stopInternal('stopped')}
            >
              <span aria-hidden="true">☎</span>
            </button>
          </div>
        )}

        {/* Owner directive 2026-12-14: everything shown above the floating
            window (menus, then notices nearest the window) is one stack, so
            nothing overlaps and it stays below the page's top bar. */}
        <div className="myra-call-above">
        {!pill ? (
          <div
            className="myra-call-popover myra-conversation-panel"
            data-myra-popover={showConversation || callState === 'expanded' ? 'conversation' : undefined}
            role="region"
            aria-label={t.live.callConversationLabel}
            style={{ display: showConversation || callState === 'expanded' ? undefined : 'none' }}
          >
            {showConversation || callState === 'expanded' ? (
              <div
                className="anam-live-captions anam-live-conversation"
                aria-live="polite"
                aria-label={t.live.captionsLabel}
              >
                {captions.map((caption, index) => (
                  <p
                    key={`${caption.role}-${index}`}
                    className={caption.role === 'user' ? 'anam-live-caption-user' : 'anam-live-caption-myra'}
                    lang={caption.role === 'myra' ? lang : undefined}
                  >
                    <span className="visually-hidden" lang={lang}>
                      {caption.role === 'user' ? t.live.captionYou : t.live.captionMyra}
                    </span>
                    {caption.text}
                  </p>
                ))}
              </div>
            ) : null}
            {phase === 'live' ? (
              <form className="anam-live-text" aria-label={t.live.textFormLabel} onSubmit={sendText}>
                <label htmlFor={`${videoId}-text`}>{t.live.textLabel}</label>
                <div className="anam-live-text-row">
                  <input
                    id={`${videoId}-text`}
                    value={text}
                    maxLength={500}
                    autoComplete="off"
                    placeholder={t.live.textPlaceholder}
                    onChange={(event) => setText(event.target.value)}
                  />
                  <button type="submit" disabled={text.trim().length === 0}>
                    {t.live.send}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        ) : null}

        {!pill ? (
          <div
            className={`myra-call-popover myra-tour-menu${tourMenuOpen ? '' : ' is-closed'}`}
            data-myra-popover={tourMenuOpen ? 'tour' : undefined}
            role="region"
            aria-label={t.live.callTourMenuLabel}
          >
            <AssistToggle
              brief={false}
              granted={assistGranted}
              onChange={(next) => {
                if (next) assist.auth.grant();
                else assist.auth.revoke('user');
              }}
            />
            {tourMenuOpen || pointing !== null ? <PointingNotice pointing={pointing} /> : null}
            {assistGranted || tourState.ended !== null ? (
              <TourPanel tour={tour} state={tourState} brief={false} />
            ) : null}
            {workflow.status !== 'idle' || workflowEnded !== null ? (
              <WorkflowBar
                state={workflow}
                ended={workflowEnded}
                onNext={() => void nextWalkthroughStep()}
                onStop={stopWalkthrough}
                nextDisabled={walkBusy || pendingAction !== null || outside !== null}
              />
            ) : null}
            {tourMenuOpen ? (
              <details className="myra-tour-written-guide">
                <summary>{t.companion.precallWrittenGuide}</summary>
                {/* The page guidance and local tour stay in the Type instead view;
                    this keeps the live Tour menu to one written guide. */}
                <div className="dash myra-site-dock-scope">
                  <AssistantPanel compact />
                </div>
              </details>
            ) : null}
            <label className="myra-tour-lowdata">
              <input
                type="checkbox"
                checked={lowDataNow}
                onChange={(event) => chooseLowData(event.target.checked)}
              />
              {t.companion.precallLowData}
            </label>
            <button
              type="button"
              className="myra-call-move"
              onClick={onCycleCorner}
              aria-label={format(t.live.callMoveTo, { corner: cornerName })}
            >
              {t.live.callMove} · {cornerName}
            </button>
          </div>
        ) : null}

        <div className="myra-call-notices" aria-label={t.live.callNoticesLabel}>
          {phase === 'live' && firstFrameMissing ? (
            <div role="alert" className="anam-live-error" data-first-frame="missing">
              <p>{t.live.firstFrameMissing}</p>
              <div className="anam-live-error-actions">
                <button type="button" className="button-secondary" onClick={openTextGuide}>
                  {t.live.typeInstead}
                </button>
                <button type="button" onClick={() => void stopInternal('stopped')}>
                  {t.live.end}
                </button>
              </div>
            </div>
          ) : null}
          {phase === 'live' && nearEndNotice !== null ? (
            <p className="anam-live-time-warning" role="status" aria-live="polite">
              {t.live.spoken[nearEndNotice]}
            </p>
          ) : null}
          {keepAliveNotice && (phase === 'connecting' || phase === 'live') ? (
            // The call continues; this is only a sign-in notice.
            <p className="anam-live-keepalive" role="status" aria-live="polite">
              {t.live.keepAliveEnded}
            </p>
          ) : null}
          {errorNotice}
          {outsideNotice !== null ? (
            <p className="anam-live-action-note myra-call-transient" role="status">
              {t.live[OUTSIDE_MESSAGES[outsideNotice]]}
            </p>
          ) : null}
          {phase === 'live' && askForWords ? (
            <p className="anam-live-action-note" role="status">
              {t.live.draftAskWords}
            </p>
          ) : null}
          {(phase === 'live' || urgent !== null) && resourceTopics[0] !== undefined ? (
            <MyraResources topic={resourceTopics[0]} also={resourceTopics[1]} />
          ) : null}
          {urgent !== null ? (
            <div className="anam-live-urgent" role="status">
              <p>
                {phase !== 'live'
                  ? urgent.how === 'spoken'
                    ? t.live.endedSpoken
                    : t.live.endedTyped
                  : muted
                    ? urgent.how === 'spoken'
                      ? t.live.pausedSpoken
                      : t.live.pausedTyped
                    : urgent.how === 'spoken'
                      ? t.live.resumedSpoken
                      : t.live.resumedTyped}
              </p>
              <button type="button" onClick={() => showUrgentHelp(urgent.concern)}>
                {t.live.showUrgent}
              </button>
            </div>
          ) : null}
          {phase === 'live' && voiceNotice !== null ? (
            <p className="anam-live-voice-notice myra-call-transient" role="status" aria-live="polite">
              {voiceNotice === 'confirm'
                ? t.live.voiceConfirm
                : voiceNotice === 'cancel'
                  ? t.live.voiceCancel
                  : t.live.voiceCorrection}
            </p>
          ) : null}
          {confirm}
        </div>
        </div>

        {/* Her face is the only part in the pill; the call keeps running. */}
        {pill ? null : (
          <details className="anam-live-details" hidden>
            <summary>{t.live.detailsHeading}</summary>
            {providerDetails}
          </details>
        )}
      </section>
    );
  }

  // W12: the local text guide stays reachable after a call, with the same
  // bounded guide view and no second stack of controls.
  if (precallGuideOpen) {
    return (
      <section className="anam-live myra-precall-guide-only" aria-label={t.live.regionLabel} data-anam-phase={phase}>
        {/* Kept first, as in the other branches, so opening the written guide
            never detaches the video element the SDK attached its stream to. */}
        <div className="anam-live-stage myra-precall-video-anchor" hidden aria-hidden="true" style={{ display: 'none' }}>
          <video className="anam-live-video" id={videoId} autoPlay playsInline />
        </div>
        <button type="button" className="myra-precall-back" onClick={() => setPrecallGuideOpen(false)}>
          {t.companion.precallBack}
        </button>
        {errorNotice}
        {urgent !== null ? (
          <div className="anam-live-urgent" role="status">
            <p>{urgent.how === 'spoken' ? t.live.endedSpoken : t.live.endedTyped}</p>
            {phase === 'error' && guardHeld ? <p>{t.live.urgentUnclosed}</p> : null}
            <button type="button" onClick={() => showUrgentHelp(urgent.concern)}>
              {t.live.showUrgent}
            </button>
          </div>
        ) : null}
        <div className="myra-precall-guide">
          <PageGuidance />
          <LocalGuideDriver visible />
          <div className="dash myra-site-dock-scope">
            <AssistantPanel compact />
          </div>
        </div>
      </section>
    );
  }

  // The call and pre-call branches above have returned. Taking the phase as a
  // parameter keeps the established non-call markup and its tests unchanged.
  const renderRest = (phase: Phase) => (
    <section className="anam-live" aria-label={t.live.regionLabel} data-anam-phase={phase} data-server-warning={serverWarning === null ? undefined : 'recorded'}>
      {/* Myra comes first: her approved portrait or live video is the welcome. */}
      <div className="anam-live-stage" hidden={lowData && !faceOnly}>
        <video
          className="anam-live-video"
          id={videoId}
          autoPlay
          playsInline
          aria-label={t.live.videoLabel}
        />
        {phase !== 'live' ? (
          <div className="anam-live-placeholder">
            <img className="anam-live-placeholder-portrait" src="/myra-avatar.png" alt={t.companion.portraitLabel} />
            <span aria-hidden="true" hidden={faceOnly}>
              {phase === 'connecting' && t.live.placeholderConnecting}
              {phase === 'stopping' && t.live.placeholderEnding}
              {(phase === 'idle' || phase === 'stopped' || phase === 'error') && t.live.placeholderIdle}
            </span>
          </div>
        ) : null}
        {phase === 'live' && !showConversation && captions.length > 0 ? (
          <div
            className="anam-live-captions anam-live-captions-overlay"
            aria-live="polite"
            aria-label={t.live.captionsLabel}
          >
            {captions.map((caption, index) => (
              <p
                key={`${caption.role}-${index}`}
                className={caption.role === 'user' ? 'anam-live-caption-user' : 'anam-live-caption-myra'}
                lang={caption.role === 'myra' ? lang : undefined}
              >
                <span className="visually-hidden" lang={lang}>
                  {caption.role === 'user' ? t.live.captionYou : t.live.captionMyra}
                </span>
                {caption.text}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {!faceOnly && !lowData && signIn !== 'signed-out' ? (
        <div className="anam-live-intro-row">
          <p className="anam-live-intro">{t.live.panelIntro}</p>
          {speech.supported ? (
            <button
              type="button"
              className="anam-live-listen"
              disabled={listenBlocked}
              onClick={() => {
                if (speech.speaking) speech.stop();
                else speech.speak(listenText);
              }}
            >
              {t.live.listen}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Consent sits with the disclosure it answers, so the gate and Start are in
          view before the longer provider details; nothing starts without both. */}
      <div className="anam-live-gate">
        {signIn === 'signed-out' ? (
          // Owner directive 2026-12-13: a signed-out visitor sees only how to
          // sign in or type. No microphone step, consent or Start is rendered.
          <div className="anam-live-signed-out">
            <p>{t.live.signedOut}</p>
            <div className="anam-live-primary-actions">
              <a className="anam-live-start" href="/account?next=dashboard">
                {t.live.signIn}
              </a>
              <button type="button" className="button-secondary anam-live-type-instead" onClick={openTextGuide}>
                {t.live.typeInstead}
              </button>
            </div>
          </div>
        ) : null}

        {signIn !== 'signed-out' &&
        phase !== 'live' &&
        phase !== 'connecting' &&
        phase !== 'stopping' &&
        phase !== 'error' ? (
          <div hidden={faceOnly || lowData}>
            <MicrophoneSetup check={consentedMic} />
          </div>
        ) : null}

        {signIn !== 'signed-out' && phase !== 'live' && phase !== 'connecting' && phase !== 'stopping' ? (
          <div className="anam-live-consent-block" hidden={faceOnly || lowData}>
            <div className="anam-live-consent">
              <input
                id={`${videoId}-consent`}
                ref={consentBoxRef}
                type="checkbox"
                checked={consented}
                onChange={(event) => setConsented(event.target.checked)}
              />
              <label htmlFor={`${videoId}-consent`}>{t.live.consent}</label>
            </div>
            <p className="anam-live-urgent-before">{t.live.urgentBefore}</p>
          </div>
        ) : null}

        {phase === 'live' ? (
          <div className="anam-live-call-actions" hidden={faceOnly || lowData}>
            <button
              type="button"
              className="button-secondary"
              aria-expanded={showConversation}
              onClick={() => setShowConversation((shown) => !shown)}
            >
              {showConversation ? t.live.hideConversation : t.live.showConversation}
            </button>
            <button
              type="button"
              className="button-secondary"
              aria-expanded={showTyping}
              onClick={() => setShowTyping((shown) => !shown)}
            >
              {t.live.type}
            </button>
          </div>
        ) : null}

        {phase === 'live' ? (
          <div className="anam-live-controls" hidden={lowData}>
            <button type="button" className="button-secondary" onClick={toggleMute}>
              {muted ? t.live.unmute : t.live.mute}
            </button>
            <button type="button" onClick={() => void stopInternal('stopped')}>
              {t.live.end}
            </button>
          </div>
        ) : signIn === 'signed-out' ? null : (
          <div className="anam-live-primary-actions" hidden={faceOnly || lowData}>
            <div className="anam-live-start-wrap">
              <button
                type="button"
                className="anam-live-start"
                onClick={() => void start()}
                aria-describedby={startHint === null ? undefined : startHintId}
                disabled={
                  !consented ||
                  !mic.heard ||
                  !isLiveStream(mic.stream) ||
                  phase === 'connecting' ||
                  phase === 'stopping' ||
                  guardHeld
                }
              >
                {phase === 'connecting'
                  ? t.live.connecting
                  : phase === 'stopping'
                    ? t.live.ending
                    : phase === 'error' || phase === 'stopped'
                      ? t.live.startNew
                      : t.live.start}
              </button>
              {startHint !== null ? (
                <p id={startHintId} className="anam-live-start-hint">
                  {startHint}
                </p>
              ) : null}
            </div>
            <button type="button" className="button-secondary anam-live-type-instead" onClick={openTextGuide}>
              {t.live.typeInstead}
            </button>
          </div>
        )}

        {signIn !== 'signed-out' ? (
          <p className="anam-live-status" role="status" aria-live="polite" hidden={faceOnly || (lowData && phase === 'idle')}>
            {phase === 'idle' && t.live.statusIdle}
            {phase === 'connecting' && t.live.statusConnecting}
            {phase === 'live' && format(t.live.statusLive, { mic: muted ? t.live.micMuted : t.live.micOn })}
            {phase === 'stopping' && t.live.statusStopping}
            {phase === 'stopped' &&
              (endedBy === 'connection'
                ? t.live.endedConnection
                : endedBy === 'provider'
                  ? t.live.endedProvider
                  : t.live.statusStopped)}
          </p>
        ) : null}

        {phase === 'live' ? (
          <>
            <AssistToggle
              brief={faceOnly}
              granted={assistGranted}
              onChange={(next) => {
                // Only the person's own click reaches here; nothing Myra sends can.
                if (next) assist.auth.grant();
                else assist.auth.revoke('user');
              }}
            />
            <PointingNotice pointing={pointing} />
            {assistGranted || tourState.ended !== null ? (
              <TourPanel tour={tour} state={tourState} brief={faceOnly || !assistGranted} />
            ) : null}
            <WorkflowBar
              state={workflow}
              ended={workflowEnded}
              onNext={() => void nextWalkthroughStep()}
              onStop={stopWalkthrough}
              nextDisabled={walkBusy || pendingAction !== null || outside !== null}
            />
          </>
        ) : null}

        {phase === 'live' && nearEndNotice !== null ? (
          <p className="anam-live-time-warning" role="status" aria-live="polite">
            {t.live.spoken[nearEndNotice]}
          </p>
        ) : null}

        {keepAliveNotice && (phase === 'connecting' || phase === 'live') ? (
          // The call continues; this is only a sign-in notice.
          <p className="anam-live-keepalive" role="status" aria-live="polite">
            {t.live.keepAliveEnded}
          </p>
        ) : null}

        {phase === 'stopped' && urgent === null && !guardHeld && !faceOnly && !lowData ? (
          <ContinueWithMyra continuity={continuity} />
        ) : null}

        {error !== null ? (
          <div role="alert" className="anam-live-error" data-error-kind={errorKind ?? 'unavailable'}>
            <p>
              {errorMessage}
              {error === 'micFailed' && micDetail !== null ? ` (${micDetail})` : null}
            </p>
            <div className="anam-live-error-actions">
              {errorKind === 'busy' || errorKind === 'unavailable' || errorKind === 'providerRefused' ? (
                <button type="button" onClick={retryStart}>
                  {t.live.mic.retry}
                </button>
              ) : null}
              {errorKind === 'mic' ? (
                <button
                  type="button"
                  className="anam-mic-link"
                  aria-expanded={micHelpOpen}
                  onClick={() => setMicHelpOpen((open) => !open)}
                >
                  {t.live.mic.howToAllow}
                </button>
              ) : null}
              {errorKind !== 'other' ? (
                <button type="button" className="button-secondary" onClick={openTextGuide}>
                  {t.live.typeInstead}
                </button>
              ) : null}
            </div>
            {errorKind === 'mic' && micHelpOpen ? (
              <p className="anam-live-error-help">{t.live.mic.errors.denied}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <details className="anam-live-details" hidden={faceOnly || lowData || signIn === 'signed-out'}>
        <summary>{t.live.detailsHeading}</summary>
        <p>{t.live.detailsAiLegal}</p>
        <p>{t.live.detailsSummary}</p>
        <ul>
          {t.live.detailsItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>{t.live.detailsMic}</p>
        <p>{t.live.detailsSynthetic}</p>
        <p>{t.live.detailsCompanion}</p>
        <p>{t.live.detailsLocalGuide}</p>
        {t.live.voiceLanguageNote.length > 0 ? (
          // The live persona (Dana voice) speaks English only; never imply otherwise.
          <p className="anam-live-language-note">{t.live.voiceLanguageNote}</p>
        ) : null}
        {/* Anam's policies are published in English; hrefLang says so. */}
        <p>
          {t.live.policiesBefore}
          <a href={ANAM_PRIVACY_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
            {t.live.privacyPolicy}
          </a>
          {t.live.policiesBetweenFirst}
          <a href={ANAM_TERMS_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
            {t.live.terms}
          </a>
          {t.live.policiesBetweenSecond}
          <a href={ANAM_DPA_URL} hrefLang="en" rel="noreferrer noopener" target="_blank">
            {t.live.dpa}
          </a>
          {t.live.policiesAfter}
        </p>
      </details>

      {phase === 'live' ? (
        <form className="anam-live-text" aria-label={t.live.textFormLabel} onSubmit={sendText} hidden={faceOnly || !showTyping}>
          <label htmlFor={`${videoId}-text`}>{t.live.textLabel}</label>
          <div className="anam-live-text-row">
            <input
              id={`${videoId}-text`}
              value={text}
              maxLength={500}
              autoComplete="off"
              placeholder={t.live.textPlaceholder}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" disabled={text.trim().length === 0}>{t.live.send}</button>
          </div>
        </form>
      ) : null}

      {phase === 'live' && pendingAction !== null ? (
        <section className="anam-live-action" aria-labelledby="anam-live-action-heading">
          <h3 id="anam-live-action-heading">{t.live.actionHeading}</h3>
          {/* The description is also what Myra is told, so it stays English; a page name is shown translated. */}
          {pendingAction.forDraft ? (
            <>
              <p>{t.live.openDraftDescription}.</p>
              <p>{t.live.draftNotOpenNote}</p>
            </>
          ) : pendingAction.action.type === 'add-to-draft' ? (
            <>
              <p>{t.live.addToDraftDescription}:</p>
              <blockquote className="anam-live-action-preview">{pendingAction.action.text}</blockquote>
            </>
          ) : pendingAction.action.type === 'assist-card' ? (
            <>
              <p lang={lang}>{describeAssistCard(pendingAction.action.card, lang)}.</p>
              {pendingAction.action.card.kind === 'propose-field' || pendingAction.action.card.kind === 'save-field' ? (
                // The exact words, as the person gave them; not translated or reworded.
                <blockquote className="anam-live-action-preview">{pendingAction.action.card.text}</blockquote>
              ) : null}
              <p className="anam-live-action-note">
                {pendingAction.action.card.kind === 'propose-field'
                  ? t.live.assistFieldNote
                  : pendingAction.action.card.kind === 'save-field'
                    ? t.live.assistSaveNote
                    : pendingAction.action.card.kind === 'workflow-advance'
                      ? t.live.assistNextNote
                      : pendingAction.action.card.kind === 'case-review-open'
                        ? t.live.assistCaseOpenNote
                        : null}
              </p>
            </>
          ) : lang === 'es' && pendingAction.action.type === 'navigate' ? (
            <p>{`Abrir: ${PAGE_NAMES_ES[pendingAction.action.section]}`}</p>
          ) : lang === 'es' &&
            (pendingAction.action.type === 'highlight-control' || pendingAction.action.type === 'press-control') ? (
            <p>{describeAssistAction(pendingAction.action, 'es')}.</p>
          ) : pendingAction.action.type === 'prefill-review-correction' ? (
            <p lang={lang}>{describeCorrectionCard(pendingAction.action.field, lang)}.</p>
          ) : (
            <p lang="en">{pendingAction.description}.</p>
          )}
          {pendingAction.action.type === 'prefill-review-correction' ? (
            // The person's own words, not translated.
            <blockquote className="anam-live-action-preview">
              {pendingAction.action.text}
            </blockquote>
          ) : null}
          <p className="anam-live-action-note">{t.live.actionNote}</p>
          <div className="anam-live-action-buttons">
            <button type="button" className="button-secondary" onClick={cancelPendingAction}>
              {t.live.actionCancel}
            </button>
            <button type="button" onClick={confirmPendingAction}>
              {t.live.actionConfirm}
            </button>
          </div>
        </section>
      ) : null}

      {phase === 'live' && outside !== null ? (
        <section className="anam-live-action" aria-labelledby="anam-live-outside-heading">
          <h3 id="anam-live-outside-heading">{t.live.actionHeading}</h3>
          <p>{t.live.outsideDescription}:</p>
          <blockquote className="anam-live-action-preview">{outside.title[lang]}</blockquote>
          <p className="anam-live-action-note">{t.live.outsideNote}</p>
          <div className="anam-live-action-buttons">
            <button type="button" className="button-secondary" onClick={cancelOutsideStep}>
              {t.live.actionCancel}
            </button>
            <button type="button" onClick={confirmOutsideStep}>
              {t.live.actionConfirm}
            </button>
          </div>
        </section>
      ) : null}

      {phase === 'live' && outsideNotice !== null ? (
        <p className="anam-live-action-note" role="status">
          {t.live[OUTSIDE_MESSAGES[outsideNotice]]}
        </p>
      ) : null}

      {/* After something urgent the links outlast the call. */}
      {(phase === 'live' || urgent !== null) && resourceTopics[0] !== undefined ? (
        <MyraResources topic={resourceTopics[0]} also={resourceTopics[1]} />
      ) : null}

      {phase === 'live' && askForWords ? (
        <p className="anam-live-action-note" role="status">
          {t.live.draftAskWords}
        </p>
      ) : null}

      {urgent !== null ? (
        <div className="anam-live-urgent" role="status">
          {/* Says what is true now: the person may have turned the microphone on again, or ended the call. */}
          <p>
            {phase !== 'live'
              ? urgent.how === 'spoken'
                ? t.live.endedSpoken
                : t.live.endedTyped
              : muted
                ? urgent.how === 'spoken'
                  ? t.live.pausedSpoken
                  : t.live.pausedTyped
                : urgent.how === 'spoken'
                  ? t.live.resumedSpoken
                  : t.live.resumedTyped}
          </p>
          {phase === 'error' && guardHeld ? <p>{t.live.urgentUnclosed}</p> : null}
          <button type="button" onClick={() => showUrgentHelp(urgent.concern)}>
            {t.live.showUrgent}
          </button>
        </div>
      ) : null}

      {phase === 'live' && voiceNotice !== null ? (
        <p className="anam-live-voice-notice" role="status" aria-live="polite">
          {voiceNotice === 'confirm'
            ? t.live.voiceConfirm
            : voiceNotice === 'cancel'
              ? t.live.voiceCancel
              : t.live.voiceCorrection}
        </p>
      ) : null}

      {captions.length > 0 && !(phase === 'live' && !showConversation) ? (
        <>
          <div
            className={`anam-live-captions${phase === 'live' ? ' anam-live-conversation' : ''}`}
            aria-live="polite"
            aria-label={t.live.captionsLabel}
            hidden={faceOnly && phase !== 'live'}
            style={phase === 'live' ? { maxHeight: '12rem', overflowY: 'auto' } : undefined}
          >
            {captions.map((caption, index) => (
              // Myra is asked to answer in the app's language; what the user typed or said is shown as given.
              <p
                key={`${caption.role}-${index}`}
                className={caption.role === 'user' ? 'anam-live-caption-user' : 'anam-live-caption-myra'}
                lang={caption.role === 'myra' ? lang : undefined}
              >
                <span className="visually-hidden" lang={lang}>
                  {caption.role === 'user' ? t.live.captionYou : t.live.captionMyra}
                </span>
                {caption.text}
              </p>
            ))}
          </div>
          {phase !== 'live' ? (
            <button type="button" className="button-quiet" onClick={() => setCaptions([])} hidden={faceOnly}>
              {t.live.clearTranscript}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
  return renderRest(phase as Phase);
}
