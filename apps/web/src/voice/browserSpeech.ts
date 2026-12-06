import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { getLanguage } from '../i18n/languageStore';
import { en } from '../i18n/messages/en';
import { SPEECH_TAGS } from '../i18n/useI18n';

/**
 * Shared local browser read-aloud.
 *
 * Every read-aloud control in the web app uses the browser's own
 * speech-synthesis voice. That voice is never Myra: Myra speaks only through
 * the consent-gated live Anam session (and her prerecorded introduction).
 * While Myra is speaking, browser read-aloud is cancelled and refused so the
 * two voices never overlap.
 */

/** Visible label shown beside every browser read-aloud control. */
export const BROWSER_READ_ALOUD_NOTE = en.speech.note;

/** Shown when a read-aloud request is refused because Myra is speaking. */
export const BROWSER_READ_ALOUD_BLOCKED = en.speech.blocked;

type Listener = () => void;

let activeUtterance: SpeechSynthesisUtterance | null = null;
const myraSources = new Set<string>();
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of Array.from(listeners)) listener();
}

function hasSynthesis(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isBrowserSpeechSupported(): boolean {
  return hasSynthesis() && typeof SpeechSynthesisUtterance === 'function';
}

export function isMyraSpeechActive(): boolean {
  return myraSources.size > 0;
}

/** Stop any browser read-aloud, whichever control started it. */
export function cancelBrowserSpeech(): void {
  if (hasSynthesis()) window.speechSynthesis.cancel();
  if (activeUtterance !== null) {
    activeUtterance = null;
    notify();
  }
}

/**
 * Mark a Myra speech source (live session, prerecorded introduction) as
 * active or finished. Activating any source cancels browser read-aloud.
 */
export function setMyraSpeechActive(source: string, active: boolean): void {
  const before = myraSources.size > 0;
  if (active) {
    myraSources.add(source);
    cancelBrowserSpeech();
  } else {
    myraSources.delete(source);
  }
  if (before !== myraSources.size > 0) notify();
}

/**
 * Test-only: forget every Myra source and active utterance. A source whose
 * teardown was never confirmed is intentionally held for the page lifetime,
 * so tests reset this module state between cases. Outside a Vitest run it
 * throws, so production code cannot clear the gate while Myra may be speaking.
 */
export function resetBrowserSpeechStateForTests(): void {
  if (typeof process === 'undefined' || process.env['VITEST'] !== 'true') {
    throw new Error('resetBrowserSpeechStateForTests is only available in tests.');
  }
  myraSources.clear();
  activeUtterance = null;
}

/** An installed browser voice for the selected language, if the browser offers one. */
function voiceFor(language: string): SpeechSynthesisVoice | null {
  try {
    const voices = typeof window.speechSynthesis.getVoices === 'function' ? window.speechSynthesis.getVoices() : [];
    return voices.find((voice) => voice.lang.toLowerCase().split(/[-_]/)[0] === language) ?? null;
  } catch {
    return null;
  }
}

/**
 * Speak with the browser voice in the selected interface language. Returns null
 * when unsupported, empty or Myra is speaking.
 */
export function speakInBrowser(text: string): SpeechSynthesisUtterance | null {
  if (!isBrowserSpeechSupported() || text.trim().length === 0 || isMyraSpeechActive()) return null;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.94;
  const language = getLanguage();
  utterance.lang = SPEECH_TAGS[language];
  const voice = voiceFor(language);
  if (voice !== null) utterance.voice = voice;
  const finish = () => {
    if (activeUtterance !== utterance) return;
    activeUtterance = null;
    notify();
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  activeUtterance = utterance;
  notify();
  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function pauseBrowserSpeech(): void {
  if (hasSynthesis()) window.speechSynthesis.pause();
}

export function resumeBrowserSpeech(): void {
  if (hasSynthesis() && !isMyraSpeechActive()) window.speechSynthesis.resume();
}

export interface BrowserSpeech {
  readonly supported: boolean;
  /** True while speech started by this component is playing. */
  readonly speaking: boolean;
  readonly myraSpeaking: boolean;
  speak(text: string): boolean;
  stop(): void;
}

/**
 * Per-component browser read-aloud. Speech this component started is
 * cancelled when the component unmounts or calls stop(); speech started by
 * another control is left alone.
 */
export function useBrowserSpeech(): BrowserSpeech {
  const [supported, setSupported] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const ownRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    setSupported(isBrowserSpeechSupported());
    listeners.add(rerender);
    return () => {
      listeners.delete(rerender);
      if (ownRef.current !== null && ownRef.current === activeUtterance) cancelBrowserSpeech();
      ownRef.current = null;
    };
  }, []);

  const speak = useCallback((text: string) => {
    const utterance = speakInBrowser(text);
    ownRef.current = utterance;
    return utterance !== null;
  }, []);

  const stop = useCallback(() => {
    if (ownRef.current !== null && ownRef.current === activeUtterance) cancelBrowserSpeech();
    ownRef.current = null;
    rerender();
  }, []);

  return {
    supported,
    speaking: ownRef.current !== null && ownRef.current === activeUtterance,
    myraSpeaking: isMyraSpeechActive(),
    speak,
    stop,
  };
}
