/**
 * Pure parser for the local voice-control bridge.
 *
 * It only produces allowlisted navigation and local accessibility actions.
 * It never submits forms, clicks deletion/submission controls, enters
 * passwords, or dispatches provider/live-avatar requests. Unsupported or
 * sensitive requests return a safe explanation instead of an action.
 */

import type { Language } from '../i18n/languages';
import { parseSpanishVoiceCommand, VOICE_HELP_ES } from './voiceCommandsEs';

export interface NavigationDestination {
  readonly label: string;
  readonly path: string;
}

export const VOICE_DESTINATIONS: readonly NavigationDestination[] = [
  { label: 'dashboard', path: '/dashboard' },
  { label: 'document review', path: '/dashboard/review' },
  { label: 'employment resources', path: '/dashboard/employment-notice' },
  { label: 'Legal Support Center', path: '/dashboard/legal-support' },
  { label: 'action plan', path: '/dashboard/action-plan' },
  { label: 'privacy and my data', path: '/dashboard/privacy' },
  { label: 'Myra assistant', path: '/dashboard/assistant' },
  { label: 'private cases', path: '/cases' },
  { label: 'account and sign in', path: '/account' },
  { label: 'legal information', path: '/legal' },
  { label: 'landing page', path: '/' },
] as const;

export type GuidanceMode = 'guided' | 'independent';
export type HighlightTarget = 'buttons' | 'fields' | 'navigation' | 'all';
export type SpeechCommand = 'pause' | 'resume' | 'repeat' | 'stop';

export type VoiceCommand =
  | { readonly type: 'stop-listening' }
  | { readonly type: 'navigate'; readonly destination: NavigationDestination }
  | { readonly type: 'back' }
  | { readonly type: 'read-page' }
  | { readonly type: 'explain-page' }
  | { readonly type: 'scroll'; readonly direction: 'up' | 'down' }
  | { readonly type: 'highlight'; readonly target: HighlightTarget }
  | { readonly type: 'guidance'; readonly mode: GuidanceMode }
  | { readonly type: 'speech'; readonly command: SpeechCommand }
  | { readonly type: 'help' }
  | { readonly type: 'unsupported'; readonly message: string };

const NAVIGATION_PATTERNS: readonly { readonly tester: RegExp; readonly destination: NavigationDestination }[] = [
  { tester: /\b(document|documents)\s+(review|page)\b|\breview\s+(a\s+)?document\b|\bopen\s+(the\s+)?review\b/, destination: { label: 'document review', path: '/dashboard/review' } },
  { tester: /\bemployment\b|\bjob\b|\bnotice\b/, destination: { label: 'employment resources', path: '/dashboard/employment-notice' } },
  { tester: /\blegal\s+support\b|\blegal\s+aid\b|\bfind\s+(a\s+)?lawyer\b|\bhuman\s+help\b/, destination: { label: 'Legal Support Center', path: '/dashboard/legal-support' } },
  { tester: /\baction\s+plan\b|\bnext\s+steps\b|\bmy\s+plan\b/, destination: { label: 'action plan', path: '/dashboard/action-plan' } },
  { tester: /\bprivacy\b|\bmy\s+data\b|\bdata\s+controls\b/, destination: { label: 'privacy and my data', path: '/dashboard/privacy' } },
  { tester: /\bmyra\s+assistant\b|\bassistant\s+page\b/, destination: { label: 'Myra assistant', path: '/dashboard/assistant' } },
  { tester: /\bprivate\s+cases?\b|\bmy\s+cases?\b|\bcase\s+list\b/, destination: { label: 'private cases', path: '/cases' } },
  { tester: /\baccount\b|\bsign\s+in\b|\blog\s+in\b|\bsign\s+up\b|\bregister\b/, destination: { label: 'account and sign in', path: '/account' } },
  { tester: /\blegal\s+information\b|\blegal\s+help\b/, destination: { label: 'legal information', path: '/legal' } },
  { tester: /\blanding\s+page\b|\bwelcome\s+page\b|\bmain\s+page\b/, destination: { label: 'landing page', path: '/' } },
  { tester: /\bdashboard\b|\bhome\s+page\b|\boverview\b/, destination: { label: 'dashboard', path: '/dashboard' } },
] as const;

const NAVIGATION_VERBS = /\b(open|go\s+to|take\s+me|show\s+me|navigate|bring\s+me|switch\s+to|visit)\b/i;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function unsupported(message: string): VoiceCommand {
  return { type: 'unsupported', message };
}

export function parseVoiceCommand(input: string, lang: Language = 'en'): VoiceCommand {
  if (lang === 'es') return parseSpanishVoiceCommand(input);
  const text = normalize(input);
  if (text.length === 0) {
    return unsupported('I did not hear a command. Try “read this page” or “open the dashboard”.');
  }

  if (/\b(stop listening|stop the microphone|turn off the microphone|stop voice control)\b/.test(text)) {
    return { type: 'stop-listening' };
  }

  if (/\b(delete|remove|erase|submit|send|file|sign\s+and\s+file|pay|purchase|password|passcode|log\s+in\s+as|enter\s+my\s+password)\b/.test(text)) {
    return unsupported(
      'I cannot delete, submit, send, file, pay, or handle passwords by voice. Use the visible manual control and read the confirmation carefully. Myra will never ask for a password.',
    );
  }

  if (/\b(what\s+does\b.+\bmean|explain\s+(the\s+)?(word|term|legal\s+term)|definition\s+of)\b/.test(text)) {
    return unsupported(
      'I can explain this page and its steps, but I will not invent a definition of a legal term. Use the plain-language explanation on the page or ask a qualified human.',
    );
  }

  if (/\bhelp\b|\bwhat\s+can\s+i\s+say\b|\bcommands?\b/.test(text)) {
    return { type: 'help' };
  }

  if (/\b(stop\s+reading|stop\s+guidance|stop\s+the\s+guidance|stop\s+speaking|be\s+quiet)\b/.test(text)) {
    return { type: 'speech', command: 'stop' };
  }

  if (/\b(pause|hold\s+on|wait)\b/.test(text)) return { type: 'speech', command: 'pause' };
  if (/\b(resume|continue|carry\s+on)\b/.test(text)) return { type: 'speech', command: 'resume' };
  if (/\b(repeat|say\s+again|say\s+that\s+again|read\s+that\s+again)\b/.test(text)) return { type: 'speech', command: 'repeat' };

  if (/\b(guided|guide\s+me|guide\s+me\s+step\s+by\s+step|step\s+by\s+step|start\s+guidance|walk\s+me\s+through)\b/.test(text)) {
    return { type: 'guidance', mode: 'guided' };
  }
  if (/\b(on\s+demand|independent|explore\s+on\s+my\s+own|do\s+it\s+myself|no\s+guidance)\b/.test(text)) {
    return { type: 'guidance', mode: 'independent' };
  }

  if (/\b(scroll|go|move|page)\s+down\b|\bdown\s+the\s+page\b/.test(text)) {
    return { type: 'scroll', direction: 'down' };
  }
  if (/\b(scroll|go|move|page)\s+up\b|\bup\s+the\s+page\b/.test(text)) {
    return { type: 'scroll', direction: 'up' };
  }

  if (/\b(read|read\s+this\s+page|read\s+the\s+page|read\s+it\s+to\s+me|read\s+aloud)\b/.test(text)) {
    return { type: 'read-page' };
  }
  if (/\b(explain|what\s+is\s+this\s+page|where\s+am\s+i|what\s+can\s+i\s+do\s+here|help\s+me\s+understand)\b/.test(text)) {
    return { type: 'explain-page' };
  }

  if (/\b(go\s+back|back|previous\s+page)\b/.test(text)) return { type: 'back' };

  if (NAVIGATION_VERBS.test(text)) {
    for (const pattern of NAVIGATION_PATTERNS) {
      if (pattern.tester.test(text)) return { type: 'navigate', destination: pattern.destination };
    }
  }

  if (/\b(highlight|show\s+me|point\s+to|where\s+is|find\s+the)\b/.test(text)) {
    if (/\b(fields?|inputs?|boxes?|forms?|questions?)\b/.test(text)) return { type: 'highlight', target: 'fields' };
    if (/\b(menus?|navigation|nav|sidebar|links?)\b/.test(text)) return { type: 'highlight', target: 'navigation' };
    if (/\b(buttons?|controls?|actions?)\b/.test(text)) return { type: 'highlight', target: 'buttons' };
    return { type: 'highlight', target: 'all' };
  }

  // A short destination phrase alone (“privacy”, “sign in”, “my cases”) is
  // enough to navigate; longer unknown phrases fall through to recovery.
  if (text.split(' ').length <= 4) {
    for (const pattern of NAVIGATION_PATTERNS) {
      if (pattern.tester.test(text)) return { type: 'navigate', destination: pattern.destination };
    }
  }

  // “home” alone means the dashboard; “landing” is explicit above.
  if (/\bhome\b/.test(text)) return { type: 'navigate', destination: { label: 'dashboard', path: '/dashboard' } };

  return unsupported(
    'I did not recognize that request. Try “read this page”, “explain this page”, “scroll down”, “highlight the buttons”, “open the dashboard”, “guide me” or “on demand”.',
  );
}

export const VOICE_HELP =
  'You can say: read this page, explain this page, scroll down, scroll up, highlight the buttons, highlight the fields, open the dashboard, open document review, open the action plan, open Legal Support, open privacy, go back, guide me, on demand, pause, resume, repeat, stop reading, or stop listening. I cannot delete, submit, pay, file, or handle passwords by voice.';

export function voiceHelp(lang: Language): string {
  return lang === 'es' ? VOICE_HELP_ES : VOICE_HELP;
}
