import { useCallback, useEffect, useId, useRef, useState } from 'react';
import DashIcon from '../dashboard/DashIcon';
import {
  parseVoiceCommand,
  VOICE_HELP,
  type GuidanceMode,
  type HighlightTarget,
  type SpeechCommand,
  type VoiceCommand,
} from './voiceCommands';
import { rememberVoicePath, voiceBackTarget } from './voiceHistory';
import { navigateApp } from '../shell/appNavigation';
import {
  BROWSER_READ_ALOUD_BLOCKED,
  cancelBrowserSpeech,
  isMyraSpeechActive,
  pauseBrowserSpeech,
  resumeBrowserSpeech,
  useBrowserSpeech,
} from './browserSpeech';
import BrowserSpeechNote from './BrowserSpeechNote';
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

function pageExplanation(): string {
  if (typeof document === 'undefined') return 'This page is loading.';
  const heading = document.querySelector('h1')?.textContent?.trim() ?? 'This page';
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
      if (paused) setStatus('Guidance is paused from your last choice. Press Resume guidance when you want page announcements again.');
    } catch {
      // Storage can be unavailable in hardened/private modes.
    }
  }, []);

  useEffect(() => {
    if (!listenForOpenSignal) return;
    const onOpen = () => {
      setExpanded(true);
      setError(false);
      setStatus('Voice help is open. Press Start listening when you are ready; the microphone is not on yet.');
      requestAnimationFrame(() => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        if (anchorId) document.getElementById(anchorId)?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
        if (startButtonRef.current && !startButtonRef.current.disabled) startButtonRef.current.focus();
        else headingRef.current?.focus();
      });
    };
    window.addEventListener('psc-open-voice-help', onOpen);
    return () => window.removeEventListener('psc-open-voice-help', onOpen);
  }, [anchorId, listenForOpenSignal]);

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
      else if (isMyraSpeechActive()) showStatus(BROWSER_READ_ALOUD_BLOCKED, true);
      else showStatus('Browser read-aloud is not available here. The page text is still on screen.', true);
    },
    [showStatus, speak],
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
    showStatus('Listening stopped. Nothing is being recorded.');
  }, [showStatus]);

  const highlight = useCallback(
    (target: HighlightTarget) => {
      clearHighlight();
      const matches = visibleTargets(target);
      if (matches.length === 0) {
        showStatus(`I could not find any visible ${target} to highlight on this page.`, true);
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
        showStatus('Highlight cleared.');
      }, HIGHLIGHT_MS);
      showStatus(`Highlighting ${label}. This is a visual pointer only; nothing was clicked.`);
    },
    [clearHighlight, showStatus],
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
          `${pageLabel ? `${pageLabel}. ` : ''}${pageExplanation()}`,
          'Guided mode requested. The browser voice will read the page and the step guide stays available.',
        );
      } else {
        showStatus('On-demand mode requested. Voice help and the page guide are available when you ask.');
      }
    },
    [pageLabel, readAloud, showStatus, stopSpeech],
  );

  useEffect(() => {
    if (previousPageLabelRef.current === pageLabel) return;
    previousPageLabelRef.current = pageLabel;
    if (!guidedModeRef.current || guidancePaused) return;
    const timer = setTimeout(() => {
      speak(`${pageLabel ? `${pageLabel}. ` : ''}${pageExplanation()}`);
    }, 450);
    return () => clearTimeout(timer);
  }, [guidancePaused, pageLabel, speak]);

  const runSpeech = useCallback(
    (command: SpeechCommand) => {
      if (command === 'stop') {
        // A spoken "stop reading" stops any local read-aloud, not only this panel's.
        cancelBrowserSpeech();
        showStatus('Reading stopped.');
        return;
      }
      if (command === 'pause') {
        pauseBrowserSpeech();
        showStatus('Reading paused. Say “resume” to continue.');
        return;
      }
      if (command === 'resume') {
        resumeBrowserSpeech();
        showStatus('Reading resumed.');
        return;
      }
      if (command === 'repeat') {
        if (lastSpokenRef.current.length === 0) {
          showStatus('There is nothing to repeat yet. Say “read this page”.', true);
          return;
        }
        readAloud(lastSpokenRef.current, 'Repeating the last reading.');
      }
    },
    [readAloud, showStatus],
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
          showStatus(`Opening ${command.destination.label}.`);
          navigateApp(command.destination.path);
          return;
        case 'back': {
          clearHighlight();
          const target = voiceBackTarget(window.location.pathname, document.referrer);
          if (target === null) {
            showStatus('I can only go back to a supported Project Second Chance page. Use the visible navigation controls instead.', true);
            return;
          }
          showStatus('Going back to the previous supported page.');
          navigateApp(target);
          return;
        }
        case 'read-page': {
          const text = pageText(1800);
          readAloud(text.length > 0 ? text : 'There is no readable page text yet.', 'Reading the visible page content aloud with the browser voice.');
          return;
        }
        case 'explain-page':
          readAloud(pageExplanation(), 'Explaining this page aloud with the browser voice.');
          return;
        case 'scroll': {
          const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
          const amount = Math.max(280, Math.round(window.innerHeight * 0.75));
          window.scrollBy({ top: command.direction === 'down' ? amount : -amount, behavior: reduced ? 'auto' : 'smooth' });
          showStatus(`Scrolled ${command.direction}.`);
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
          speak(VOICE_HELP);
          showStatus(VOICE_HELP);
          return;
        default:
          speak(command.message);
          showStatus(command.message, true);
      }
    },
    [clearHighlight, highlight, readAloud, runGuidance, runSpeech, showStatus, speak, stopListening],
  );

  const handlePhrase = useCallback(
    (phrase: string) => {
      setTranscript(phrase);
      const command = parseVoiceCommand(phrase);
      execute(command);
    },
    [execute],
  );

  const startListening = () => {
    const Recognition = recognitionConstructor();
    if (Recognition === null) {
      showStatus('This browser does not provide speech recognition. Use the typed command box or the manual controls.', true);
      return;
    }
    if (listening) return;
    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.onstart = () => {
        setListening(true);
        listeningRef.current = true;
        showStatus('Listening with the browser speech service. Your browser vendor may process the audio; no Anam or app provider session is started. Say “help” for commands, or press Stop listening at any time.');
      };
      recognition.onresult = (event) => {
        const finals: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result?.isFinal) finals.push(result[0].transcript);
        }
        const phrase = finals.join(' ').trim();
        if (phrase.length > 0) handlePhrase(phrase);
      };
      recognition.onerror = (event) => {
        listeningRef.current = false;
        setListening(false);
        const reason = event.error ?? 'unknown';
        if (reason === 'not-allowed' || reason === 'service-not-allowed') {
          showStatus('The microphone is blocked. Allow microphone access in the browser, or use the typed command box.', true);
        } else if (reason === 'no-speech') {
          showStatus('I did not hear speech. Press Start listening to try again.', true);
        } else {
          showStatus('The browser could not continue listening. Use the typed command box or try again.', true);
        }
      };
      recognition.onend = () => {
        listeningRef.current = false;
        setListening(false);
        if (status.length === 0) showStatus('Listening stopped.');
      };
      recognitionRef.current = recognition;
      setError(false);
      setStatus('Requesting microphone access for the browser speech service...');
      recognition.start();
    } catch {
      showStatus('Voice listening could not start. Use the typed command box or the manual controls.', true);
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
      <section id={anchorId} className="voice-control voice-control--collapsed" aria-labelledby={titleId}>
        <div className="voice-control-compact">
          <div className="voice-control-head">
            <span className="voice-control-icon" aria-hidden="true">
              <DashIcon name="mic" size={22} />
            </span>
            <div>
              <h3 id={titleId} ref={headingRef} tabIndex={-1}>Voice help</h3>
              <p>Voice help uses this browser’s speech services to navigate and read this page. It is not Myra. Start only when you choose; browser speech may be processed by the browser vendor. No Anam or live session.</p>
            </div>
          </div>
          <button type="button" className="voice-control-primary" onClick={() => setExpanded(true)}>
            Start voice help
          </button>
        </div>
      </section>
    ) : (
    <section id={anchorId} className="voice-control" aria-labelledby={titleId}>
      <div className="voice-control-head">
        <span className="voice-control-icon" aria-hidden="true">
          <DashIcon name="mic" size={22} />
        </span>
        <div>
          <h3 id={titleId} ref={headingRef} tabIndex={-1}>Voice help</h3>
          <p>Browser speech service. Your browser vendor may process audio; no Anam or Project Second Chance provider session.</p>
        </div>
      </div>

      <p className="voice-control-note">
        {pageLabel ? `You are on: ${pageLabel}. ` : ''}
        Start listening only when you choose. You can stop at any time. The browser speech service may send this microphone audio to the browser vendor for processing; Project Second Chance does not send it to Anam or its application server. Typed commands stay in this browser. Read-aloud uses the browser’s speech-synthesis service, which may use a remote voice depending on the browser. Never say passwords, sign-in codes, account numbers, government identifiers or other secrets. Voice help cannot submit, delete, pay, file or enter passwords.
      </p>

      <div className="voice-control-actions">
        {!listening ? (
          <button ref={startButtonRef} type="button" className="voice-control-primary" onClick={startListening} disabled={!supported}>
            Start listening
          </button>
        ) : (
          <button type="button" className="voice-control-stop" onClick={stopListening}>
            Stop listening
          </button>
        )}
        <button
          type="button"
          className="voice-control-secondary"
          onClick={() => {
            if (speaking) {
              stopSpeech();
              showStatus('Reading stopped.');
            } else {
              readAloud(pageText(1800) || 'There is no readable page text yet.', 'Reading the visible page content aloud with the browser voice.');
            }
          }}
          disabled={!speechSupported || (myraSpeaking && !speaking)}
          aria-describedby={noteId}
        >
          {speaking ? 'Stop reading' : 'Read this page with the browser voice'}
        </button>
        <button type="button" className="voice-control-secondary" onClick={() => execute({ type: 'help' })}>
          What can I say?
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
              showStatus('Guidance resumed. Use Read this page or say “guide me” when you want help.');
            } else {
              stopListening();
              stopSpeech();
              setGuidancePaused(true);
              try {
                localStorage.setItem('psc.voice.paused', 'true');
              } catch {
                // Preference persistence is optional.
              }
              showStatus('Guidance paused. Listening and automatic page announcements are stopped. Press Resume guidance whenever you want.');
            }
          }}
        >
          {guidancePaused ? 'Resume guidance' : 'Pause guidance'}
        </button>
      </div>

      <BrowserSpeechNote id={noteId} className="voice-control-speech-note" myraSpeaking={myraSpeaking} />

      {!supported ? (
        <p className="voice-control-warning">
          Speech recognition is not available in this browser. Use the typed command box below or the visible controls.
        </p>
      ) : null}

      <p className="voice-control-status" role="status" aria-live="polite" aria-atomic="true" data-error={error ? 'true' : undefined}>
        {listening ? (
          <span className="voice-control-listening">
            <span className="voice-control-dot" aria-hidden="true" />
            Listening. Press Stop listening to stop.
          </span>
        ) : null}
        {status}
      </p>

      <div className="voice-control-form" role="group" aria-label="Typed voice command">
        <label htmlFor={transcriptId}>Type a command if you prefer not to use the microphone</label>
        <div className="voice-control-form-row">
          <input
            id={transcriptId}
            value={typedCommand}
            onChange={(event) => setTypedCommand(event.target.value)}
            placeholder="For example: read this page"
            maxLength={500}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                runTyped();
              }
            }}
          />
          <button type="button" className="voice-control-secondary" onClick={runTyped}>
            Run command
          </button>
        </div>
      </div>

      <p className="voice-control-hint">
        Try “read this page”, “scroll down”, “highlight the buttons”, “open the dashboard”, “guide me”, “on demand” or
        “stop reading”.
      </p>
      {transcript.length > 0 ? (
        <p className="voice-control-transcript">
          <strong>Heard:</strong> {transcript}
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
            Pointing at {pointer.label}. Nothing was clicked.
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
          Close voice help
        </button>
      ) : null}
    </section>
    )
  );
}
