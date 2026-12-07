import { useCallback, useEffect, useId, useRef, useState } from 'react';
import DashIcon from '../dashboard/DashIcon';
import {
  parseVoiceCommand,
  voiceHelp,
  type GuidanceMode,
  type HighlightTarget,
  type SpeechCommand,
  type VoiceCommand,
} from './voiceCommands';
import { rememberVoicePath, voiceBackTarget } from './voiceHistory';
import { navigateApp } from '../shell/appNavigation';
import { subscribeSessionChange } from '../session/sessionSignal';
import {
  cancelBrowserSpeech,
  isMyraSpeechActive,
  pauseBrowserSpeech,
  resumeBrowserSpeech,
  useBrowserSpeech,
} from './browserSpeech';
import BrowserSpeechNote from './BrowserSpeechNote';
import { SPEECH_TAGS, useI18n } from '../i18n/useI18n';
import { VOICE_CONTROL_COPY } from './voiceControlCopy';
import './voice.css';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
  readonly length: number;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorLike {
  readonly error?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface VoiceControlProps {
  readonly pageLabel?: string;
  /** Keep the landing page compact until the visitor asks for voice help. */
  readonly startCollapsed?: boolean;
  /** Listen for a landing-page microphone trigger that opens and focuses voice help. */
  readonly listenForOpenSignal?: boolean;
  readonly anchorId?: string;
}

interface PointerState {
  readonly x: number;
  readonly y: number;
  readonly label: string;
}

const HIGHLIGHT_CLASS = 'voice-target-highlight';
const HIGHLIGHT_MS = 6000;

function recognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return candidate.SpeechRecognition ?? candidate.webkitSpeechRecognition ?? null;
}

function pageText(limit: number): string {
  if (typeof document === 'undefined') return '';
  const main = document.querySelector('main');
  const source = main instanceof HTMLElement ? main.innerText || main.textContent || '' : document.body.innerText || '';
  return source.replace(/\s+/g, ' ').trim().slice(0, limit);
}

function pageExplanation(fallback: { readonly loading: string; readonly thisPage: string }): string {
  if (typeof document === 'undefined') return fallback.loading;
  const heading = document.querySelector('h1')?.textContent?.trim() ?? fallback.thisPage;
  const paragraphs = Array.from(document.querySelectorAll('main p'))
    .slice(0, 3)
    .map((element) => element.textContent?.trim() ?? '')
    .filter((text) => text.length > 0)
    .join(' ');
  return `${heading}. ${paragraphs}`.slice(0, 900);
}

function isVisible(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  const rect = element.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

function visibleTargets(target: HighlightTarget): HTMLElement[] {
  const selector =
    target === 'fields'
      ? 'input:not([type="hidden"]), select, textarea'
      : target === 'navigation'
        ? 'nav a[href], .dash-sidebar a[href], .landing-header-nav a[href]'
        : target === 'buttons'
          ? 'button, [role="button"], a.button, .dash-button, .page-guidance-button'
          : 'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea';
  const matches = Array.from(document.querySelectorAll<HTMLElement>(selector));
  return matches.filter((element) => !element.closest('.voice-control') && isVisible(element) && !element.hasAttribute('disabled'));
}

/**
 * Local application voice control. It uses the browser's speech-recognition
 * service only after an explicit Start action. The browser vendor may process
 * microphone audio; Project Second Chance does not send it to Anam or its
 * application server. It never enters passwords and only performs allowlisted
 * accessibility and navigation actions. It is deliberately not a live
 * Myra/Anam session, and its read-aloud is the local browser voice, never
 * Myra; it is cancelled and refused while Myra is speaking.
 */
export default function VoiceControl({ pageLabel, startCollapsed = false, listenForOpenSignal = false, anchorId }: VoiceControlProps): JSX.Element {
  const titleId = useId();
  const transcriptId = useId();
  const { lang } = useI18n();
  const copy = VOICE_CONTROL_COPY[lang];
  const previousLangRef = useRef(lang);
  const [expanded, setExpanded] = useState(!startCollapsed);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);
  const noteId = useId();
  const lastSpokenRef = useRef('');
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [supported, setSupported] = useState(false);
  const {
    supported: speechSupported,
    speaking,
    myraSpeaking,
    speak: speakInBrowser,
    stop: stopSpeech,
  } = useBrowserSpeech();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);
  const [typedCommand, setTypedCommand] = useState('');
  const [pointer, setPointer] = useState<PointerState | null>(null);
  const [guidancePaused, setGuidancePaused] = useState(false);
  const guidedModeRef = useRef(false);
  const startButtonRef = useRef<HTMLButtonElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const previousPageLabelRef = useRef(pageLabel);

  useEffect(() => {
    if (typeof window !== 'undefined') rememberVoicePath(window.location.pathname);
    setSupported(recognitionConstructor() !== null);
    return () => {
      listeningRef.current = false;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      document.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((element) => element.classList.remove(HIGHLIGHT_CLASS));
      if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
      if (pointerTimerRef.current !== null) clearTimeout(pointerTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try {
      const paused = localStorage.getItem('psc.voice.paused') === 'true';
      const savedMode = localStorage.getItem('psc.voice.mode');
      setGuidancePaused(paused);
      guidedModeRef.current = savedMode === 'guided';
      if (paused) setStatus(copy.pausedFromBefore);
    } catch {
      // Storage can be unavailable in hardened/private modes.
    }
    // Read once on arrival; a later language change clears the message below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recognition is bound to one language when it starts, so a language change
  // ends listening and drops messages written in the previous language.
  useEffect(() => {
    if (previousLangRef.current === lang) return;
    previousLangRef.current = lang;
    listeningRef.current = false;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
    setStatus('');
    setError(false);
    setTranscript('');
  }, [lang]);

  useEffect(() => {
    if (!listenForOpenSignal) return;
    const onOpen = () => {
      setExpanded(true);
      setError(false);
      setStatus(copy.opened);
      requestAnimationFrame(() => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        if (anchorId) document.getElementById(anchorId)?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
        if (startButtonRef.current && !startButtonRef.current.disabled) startButtonRef.current.focus();
        else headingRef.current?.focus();
      });
    };
    window.addEventListener('psc-open-voice-help', onOpen);
    return () => window.removeEventListener('psc-open-voice-help', onOpen);
  }, [anchorId, copy, listenForOpenSignal]);

  const clearHighlight = useCallback(() => {
    document.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((element) => element.classList.remove(HIGHLIGHT_CLASS));
    setPointer(null);
    if (highlightTimerRef.current !== null) {
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    if (pointerTimerRef.current !== null) {
      clearTimeout(pointerTimerRef.current);
      pointerTimerRef.current = null;
    }
  }, []);

  // This control outlives page changes, so a new sign-in must not find what the
  // last one typed, said or had read out. The live Myra session ends itself.
  useEffect(
    () =>
      subscribeSessionChange(() => {
        listeningRef.current = false;
        recognitionRef.current?.abort();
        recognitionRef.current = null;
        lastSpokenRef.current = '';
        cancelBrowserSpeech();
        clearHighlight();
        setListening(false);
        setTranscript('');
        setTypedCommand('');
        setStatus('');
        setError(false);
      }),
    [clearHighlight],
  );

  const speak = useCallback(
    (text: string) => {
      if (text.trim().length === 0) return false;
      lastSpokenRef.current = text;
      return speakInBrowser(text);
    },
    [speakInBrowser],
  );

  const showStatus = useCallback((message: string, isError = false) => {
    setStatus(message);
    setError(isError);
  }, []);

  /** Read with the browser voice and report what happened; Myra always takes precedence. */
  const readAloud = useCallback(
    (text: string, message: string) => {
      if (speak(text)) showStatus(message);
      else if (isMyraSpeechActive()) showStatus(copy.blockedByMyra, true);
      else showStatus(copy.noReadAloud, true);
    },
    [copy, showStatus, speak],
  );

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition !== null) {
      try {
        recognition.stop();
      } catch {
        // The browser may already have stopped after silence.
      }
    }
    setListening(false);
    showStatus(copy.stopped);
  }, [copy, showStatus]);

  const highlight = useCallback(
    (target: HighlightTarget) => {
      clearHighlight();
      const matches = visibleTargets(target);
      if (matches.length === 0) {
        showStatus(copy.nothingToHighlight(copy.targets[target]), true);
        return;
      }
      for (const element of matches) element.classList.add(HIGHLIGHT_CLASS);
      const first = matches[0]!;
      const label = (first.getAttribute('aria-label') ?? first.textContent ?? target).trim().replace(/\s+/g, ' ').slice(0, 80) || target;
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      first.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      const place = () => {
        const rect = first.getBoundingClientRect();
        setPointer({
          x: Math.max(8, Math.min(window.innerWidth - 36, rect.left + rect.width / 2)),
          y: Math.max(8, Math.min(window.innerHeight - 36, rect.top + rect.height / 2)),
          label,
        });
      };
      place();
      if (reduced) {
        // No animated delay needed.
      } else {
        pointerTimerRef.current = setTimeout(place, 350);
      }
      highlightTimerRef.current = setTimeout(() => {
        clearHighlight();
        showStatus(copy.highlightCleared);
      }, HIGHLIGHT_MS);
      showStatus(copy.highlighting(label));
    },
    [clearHighlight, copy, showStatus],
  );

  const runGuidance = useCallback(
    (mode: GuidanceMode) => {
      stopSpeech();
      guidedModeRef.current = mode === 'guided';
      setGuidancePaused(false);
      try {
        localStorage.setItem('psc.voice.mode', mode);
        localStorage.removeItem('psc.voice.paused');
      } catch {
        // Preference persistence is optional.
      }
      window.dispatchEvent(new CustomEvent('psc-guidance-mode', { detail: { mode } }));
      if (mode === 'guided') {
        readAloud(
          `${pageLabel ? `${pageLabel}. ` : ''}${pageExplanation(copy)}`,
          copy.guidedRequested,
        );
      } else {
        showStatus(copy.onDemandRequested);
      }
    },
    [copy, pageLabel, readAloud, showStatus, stopSpeech],
  );

  useEffect(() => {
    if (previousPageLabelRef.current === pageLabel) return;
    previousPageLabelRef.current = pageLabel;
    if (!guidedModeRef.current || guidancePaused) return;
    const timer = setTimeout(() => {
      speak(`${pageLabel ? `${pageLabel}. ` : ''}${pageExplanation(copy)}`);
    }, 450);
    return () => clearTimeout(timer);
  }, [copy, guidancePaused, pageLabel, speak]);

  const runSpeech = useCallback(
    (command: SpeechCommand) => {
      if (command === 'stop') {
        // A spoken "stop reading" stops any local read-aloud, not only this panel's.
        cancelBrowserSpeech();
        showStatus(copy.readingStopped);
        return;
      }
      if (command === 'pause') {
        pauseBrowserSpeech();
        showStatus(copy.readingPaused);
        return;
      }
      if (command === 'resume') {
        resumeBrowserSpeech();
        showStatus(copy.readingResumed);
        return;
      }
      if (command === 'repeat') {
        if (lastSpokenRef.current.length === 0) {
          showStatus(copy.nothingToRepeat, true);
          return;
        }
        readAloud(lastSpokenRef.current, copy.repeating);
      }
    },
    [copy, readAloud, showStatus],
  );

  const execute = useCallback(
    (command: VoiceCommand) => {
      switch (command.type) {
        case 'stop-listening':
          stopListening();
          return;
        case 'navigate':
          clearHighlight();
          rememberVoicePath(window.location.pathname);
          showStatus(copy.opening(command.destination.label));
          navigateApp(command.destination.path);
          return;
        case 'back': {
          clearHighlight();
          const target = voiceBackTarget(window.location.pathname, document.referrer);
          if (target === null) {
            showStatus(copy.backOnly, true);
            return;
          }
          showStatus(copy.goingBack);
          navigateApp(target);
          return;
        }
        case 'read-page': {
          const text = pageText(1800);
          readAloud(text.length > 0 ? text : copy.noPageText, copy.readingPage);
          return;
        }
        case 'explain-page':
          readAloud(pageExplanation(copy), copy.explaining);
          return;
        case 'scroll': {
          const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
          const amount = Math.max(280, Math.round(window.innerHeight * 0.75));
          window.scrollBy({ top: command.direction === 'down' ? amount : -amount, behavior: reduced ? 'auto' : 'smooth' });
          showStatus(copy.scrolled(command.direction));
          return;
        }
        case 'highlight':
          highlight(command.target);
          return;
        case 'guidance':
          runGuidance(command.mode);
          return;
        case 'speech':
          runSpeech(command.command);
          return;
        case 'help':
          speak(voiceHelp(lang));
          showStatus(voiceHelp(lang));
          return;
        default:
          speak(command.message);
          showStatus(command.message, true);
      }
    },
    [clearHighlight, copy, highlight, lang, readAloud, runGuidance, runSpeech, showStatus, speak, stopListening],
  );

  const handlePhrase = useCallback(
    (phrase: string) => {
      setTranscript(phrase);
      const command = parseVoiceCommand(phrase, lang);
      execute(command);
    },
    [execute, lang],
  );

  const startListening = () => {
    const Recognition = recognitionConstructor();
    if (Recognition === null) {
      showStatus(copy.recognitionMissing, true);
      return;
    }
    if (listening) return;
    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = SPEECH_TAGS[lang];
      // Browsers can still deliver events after abort. Only the recognizer in
      // use may change anything, so one dropped at a sign-in change is ignored.
      const inUse = () => recognitionRef.current === recognition;
      recognition.onstart = () => {
        if (!inUse()) return;
        setListening(true);
        listeningRef.current = true;
        showStatus(copy.listeningStatus);
      };
      recognition.onresult = (event) => {
        if (!inUse()) return;
        const finals: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result?.isFinal) finals.push(result[0].transcript);
        }
        const phrase = finals.join(' ').trim();
        if (phrase.length > 0) handlePhrase(phrase);
      };
      recognition.onerror = (event) => {
        if (!inUse()) return;
        listeningRef.current = false;
        setListening(false);
        const reason = event.error ?? 'unknown';
        if (reason === 'not-allowed' || reason === 'service-not-allowed') {
          showStatus(copy.micBlocked, true);
        } else if (reason === 'no-speech') {
          showStatus(copy.noSpeech, true);
        } else {
          showStatus(copy.couldNotContinue, true);
        }
      };
      recognition.onend = () => {
        if (!inUse()) return;
        listeningRef.current = false;
        setListening(false);
        if (status.length === 0) showStatus(copy.listeningEnded);
      };
      recognitionRef.current = recognition;
      setError(false);
      setStatus(copy.requesting);
      recognition.start();
    } catch {
      showStatus(copy.couldNotStart, true);
    }
  };

  const runTyped = () => {
    const value = typedCommand.trim();
    if (value.length === 0) return;
    setTypedCommand('');
    handlePhrase(value);
  };

  return (
    startCollapsed && !expanded ? (
      <section id={anchorId} className="voice-control voice-control--collapsed" aria-labelledby={titleId} lang={lang}>
        <div className="voice-control-compact">
          <div className="voice-control-head">
            <span className="voice-control-icon" aria-hidden="true">
              <DashIcon name="mic" size={22} />
            </span>
            <div>
              <h3 id={titleId} ref={headingRef} tabIndex={-1}>{copy.title}</h3>
              <p>{copy.compactNote}</p>
            </div>
          </div>
          <button type="button" className="voice-control-primary" onClick={() => setExpanded(true)}>
            {copy.startVoiceHelp}
          </button>
        </div>
      </section>
    ) : (
    <section id={anchorId} className="voice-control" aria-labelledby={titleId} lang={lang}>
      <div className="voice-control-head">
        <span className="voice-control-icon" aria-hidden="true">
          <DashIcon name="mic" size={22} />
        </span>
        <div>
          <h3 id={titleId} ref={headingRef} tabIndex={-1}>{copy.title}</h3>
          <p>{copy.shortNote}</p>
        </div>
      </div>

      <p className="voice-control-note">
        {pageLabel ? copy.youAreOn(pageLabel) : ''}
        {copy.longNote}
      </p>

      <div className="voice-control-actions">
        {!listening ? (
          <button ref={startButtonRef} type="button" className="voice-control-primary" onClick={startListening} disabled={!supported}>
            {copy.startListening}
          </button>
        ) : (
          <button type="button" className="voice-control-stop" onClick={stopListening}>
            {copy.stopListening}
          </button>
        )}
        <button
          type="button"
          className="voice-control-secondary"
          onClick={() => {
            if (speaking) {
              stopSpeech();
              showStatus(copy.readingStopped);
            } else {
              readAloud(pageText(1800) || copy.noPageText, copy.readingPage);
            }
          }}
          disabled={!speechSupported || (myraSpeaking && !speaking)}
          aria-describedby={noteId}
        >
          {speaking ? copy.stopReading : copy.readPage}
        </button>
        <button type="button" className="voice-control-secondary" onClick={() => execute({ type: 'help' })}>
          {copy.whatCanISay}
        </button>
        <button
          type="button"
          className="voice-control-secondary"
          aria-pressed={guidancePaused}
          onClick={() => {
            if (guidancePaused) {
              setGuidancePaused(false);
              try {
                localStorage.removeItem('psc.voice.paused');
              } catch {
                // Preference persistence is optional.
              }
              showStatus(copy.guidanceResumed);
            } else {
              stopListening();
              stopSpeech();
              setGuidancePaused(true);
              try {
                localStorage.setItem('psc.voice.paused', 'true');
              } catch {
                // Preference persistence is optional.
              }
              showStatus(copy.guidancePausedNow);
            }
          }}
        >
          {guidancePaused ? copy.resumeGuidance : copy.pauseGuidance}
        </button>
      </div>

      <BrowserSpeechNote id={noteId} className="voice-control-speech-note" myraSpeaking={myraSpeaking} />

      {!supported ? (
        <p className="voice-control-warning">
          {copy.noRecognition}
        </p>
      ) : null}

      <p className="voice-control-status" role="status" aria-live="polite" aria-atomic="true" data-error={error ? 'true' : undefined}>
        {listening ? (
          <span className="voice-control-listening">
            <span className="voice-control-dot" aria-hidden="true" />
            {copy.listeningNow}
          </span>
        ) : null}
        {status}
      </p>

      <div className="voice-control-form" role="group" aria-label={copy.typedGroup}>
        <label htmlFor={transcriptId}>{copy.typedLabel}</label>
        <div className="voice-control-form-row">
          <input
            id={transcriptId}
            value={typedCommand}
            onChange={(event) => setTypedCommand(event.target.value)}
            placeholder={copy.placeholder}
            maxLength={500}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                runTyped();
              }
            }}
          />
          <button type="button" className="voice-control-secondary" onClick={runTyped}>
            {copy.run}
          </button>
        </div>
      </div>

      <p className="voice-control-hint">{copy.hint}</p>
      {transcript.length > 0 ? (
        <p className="voice-control-transcript">
          <strong>{copy.heard}</strong> {transcript}
        </p>
      ) : null}

      {pointer !== null ? (
        <>
          <span
            className="voice-pointer"
            style={{ left: pointer.x, top: pointer.y }}
            aria-hidden="true"
          >
            <span className="voice-pointer-arrow" />
          </span>
          <span className="visually-hidden" role="status">
            {copy.pointing(pointer.label)}
          </span>
        </>
      ) : null}
      {startCollapsed ? (
        <button
          type="button"
          className="voice-control-secondary voice-control-collapse"
          onClick={() => {
            stopListening();
            stopSpeech();
            clearHighlight();
            setExpanded(false);
          }}
        >
          {copy.close}
        </button>
      ) : null}
    </section>
    )
  );
}
