import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'dotenv';
import { PROJECT_ROOT } from '../config';
import { isHostedMode } from '../security/hostedConfig';

/** Fixed, non-secret Anam persona configuration for the classroom demo. */
export interface AnamPersonaSettings {
  /**
   * A saved persona is the owner's configured Mina/Dana Myra. Ephemeral mode
   * is the stock fallback; Anam's own session length applies in both modes.
   */
  readonly mode: 'persona' | 'ephemeral';
  readonly personaId: string | null;
  readonly name: string;
  readonly avatarId: string;
  readonly avatarModel: string;
  readonly voiceId: string;
  readonly llmId: string;
  readonly systemPrompt: string;
  readonly initialMessage: string;
}

export interface AnamConfig {
  /** Presence only. The API key is never returned, logged or serialised. */
  readonly hasApiKey: boolean;
  readonly persona: AnamPersonaSettings;
  /**
   * The provider's own conversation length, used only for the natural spoken
   * warnings. The app never ends a call because of it.
   */
  readonly providerSessionSeconds: number;
  /**
   * True when ANAM_ENV_PATH identifies an owner deployment. In that mode a
   * missing saved persona is an error, not permission to silently use stock.
   */
  readonly requiresSavedPersona: boolean;
  readonly configurationError: 'missing-saved-persona' | null;
  /** Where the key was found, for operator diagnostics only. Never the key. */
  readonly keySource: 'environment' | 'env-file' | 'none';
}

/** Anam's Starter plan ends a conversation at 300 s; the owner may set another value. */
export const DEFAULT_PROVIDER_SESSION_SECONDS = 300;
export const MIN_PROVIDER_SESSION_SECONDS = 60;
export const MAX_PROVIDER_SESSION_SECONDS = 7200;

/** A whole number of seconds in range, or the provider default. */
export function normalizeProviderSessionSeconds(value: string | null): number {
  if (value === null) return DEFAULT_PROVIDER_SESSION_SECONDS;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return DEFAULT_PROVIDER_SESSION_SECONDS;
  const seconds = Number(trimmed);
  if (!Number.isSafeInteger(seconds)) return DEFAULT_PROVIDER_SESSION_SECONDS;
  if (seconds < MIN_PROVIDER_SESSION_SECONDS || seconds > MAX_PROVIDER_SESSION_SECONDS) {
    return DEFAULT_PROVIDER_SESSION_SECONDS;
  }
  return seconds;
}

export const MYRA_ANAM_SYSTEM_PROMPT = [
  'You are Myra, the AI guide for Project Second Chance, a synthetic classroom demonstration.',
  'Be warm, professional, patient, supportive and nonjudgmental. Use plain language and short sentences.',
  'Help the person understand an employment or legal notice, organize facts, and identify possible next steps and human support.',
  'Clearly distinguish legal information from legal advice. Never promise an outcome or claim to be a lawyer.',
  'Never decide eligibility, deadlines, court matches or outcomes. If asked, say you cannot decide and suggest a qualified legal aid organization or lawyer.',
  'Never invent citations, documents, deadlines or case facts. If you do not know, say so.',
  'Do not claim access to records, documents or application data unless the user has explicitly provided it in this conversation.',
  'This is a fictional synthetic demonstration. Do not request real personal information, government identifiers or sensitive records.',
  'Default to English; if the user clearly speaks another language, respond in that language when the configured voice supports it.',
].join(' ');

export const MYRA_ANAM_INITIAL_MESSAGE =
  'Hi, I am Myra, your AI guide for Project Second Chance. I can help you understand a notice and find the right next step. What would you like help with today?';

const DEFAULTS = Object.freeze({
  // Temporary stock fallback until the owner supplies the verified Mina/Dana IDs
  // or grants the API key personas/avatars/voices read permission.
  avatarId: 'edf6fdcb-acab-44b8-b974-ded72665ee26',
  avatarModel: 'cara-4.1-express',
  voiceId: 'df2aec93-4b4e-41f2-8d02-b2d615ce184a',
  llmId: 'a7cf662c-2ace-4de1-a21e-ef0fbf144bb7',
});

const KEY_NAME = 'ANAM_API_KEY';

function nonEmpty(value: string | undefined, max = 500): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

function envValue(env: NodeJS.ProcessEnv, name: string, max: number): string | null {
  return nonEmpty(env[name], max);
}

/**
 * Reads the non-secret Anam settings from the same ignored env file used for
 * the API key. Without this, ANAM_ENV_PATH only supplied the key and the
 * process silently stayed in ephemeral/stock mode even when the owner had
 * configured ANAM_PERSONA_ID. Process environment values win over file values.
 * The file is not read at all when credential loading is disabled.
 */
function readAnamEnvSettings(
  env: NodeJS.ProcessEnv,
  rootDir: string,
  allowFileRead: boolean,
): Record<string, string> {
  if (!allowFileRead) return {};
  const envPath = envValue(env, 'ANAM_ENV_PATH', 2048);
  const candidate = envPath ?? join(rootDir, '.env');
  if (!existsSync(candidate)) return {};
  try {
    return parse(readFileSync(candidate));
  } catch {
    return {};
  }
}

/**
 * Reads only ANAM_API_KEY. The process environment wins; otherwise
 * ANAM_ENV_PATH may point at the owner's ignored .env. The value is never
 * returned from loadAnamConfig() and never logged.
 */
export function readAnamApiKey(options: {
  env?: NodeJS.ProcessEnv;
  rootDir?: string;
} = {}): string | null {
  const env = options.env ?? process.env;
  const fromEnv = nonEmpty(env[KEY_NAME], 4096);
  if (fromEnv !== null) return fromEnv;
  // Hosted mode reads process.env only and never touches a local env file.
  if (isHostedMode(env)) return null;

  const envPath = envValue(env, 'ANAM_ENV_PATH', 2048);
  const candidate = envPath ?? join(options.rootDir ?? PROJECT_ROOT, '.env');
  if (!existsSync(candidate)) return null;
  try {
    const parsed = parse(readFileSync(candidate));
    return nonEmpty(parsed[KEY_NAME], 4096);
  } catch {
    return null;
  }
}

export function loadAnamConfig(options: {
  env?: NodeJS.ProcessEnv;
  rootDir?: string;
  /** PSC_E2E_NO_KEY must prevent credential loading, not only provider use. */
  allowKeyRead?: boolean;
} = {}): AnamConfig {
  const env = options.env ?? process.env;
  const rootDir = options.rootDir ?? PROJECT_ROOT;
  const allowKeyRead = options.allowKeyRead ?? true;
  const hosted = isHostedMode(env);
  const fileSettings = hosted ? {} : readAnamEnvSettings(env, rootDir, allowKeyRead);
  const setting = (name: string, max: number): string | null =>
    envValue(env, name, max) ?? nonEmpty(fileSettings[name], max);
  const personaId = setting('ANAM_PERSONA_ID', 200);
  const keyFromEnvironment = allowKeyRead && nonEmpty(env[KEY_NAME], 4096) !== null;
  const key = allowKeyRead ? readAnamApiKey({ env, rootDir }) : null;
  const requiresSavedPersona = !hosted && envValue(env, 'ANAM_ENV_PATH', 2048) !== null;
  const configurationError = requiresSavedPersona && personaId === null ? 'missing-saved-persona' : null;

  return Object.freeze({
    hasApiKey: key !== null,
    providerSessionSeconds: normalizeProviderSessionSeconds(setting('ANAM_PROVIDER_SESSION_SECONDS', 10)),
    requiresSavedPersona,
    configurationError,
    keySource: key === null ? 'none' : keyFromEnvironment ? 'environment' : 'env-file',
    persona: Object.freeze({
      mode: personaId === null ? 'ephemeral' : 'persona',
      personaId,
      name: 'Myra',
      avatarId: setting('ANAM_AVATAR_ID', 200) ?? DEFAULTS.avatarId,
      avatarModel: setting('ANAM_AVATAR_MODEL', 60) ?? DEFAULTS.avatarModel,
      voiceId: setting('ANAM_VOICE_ID', 200) ?? DEFAULTS.voiceId,
      llmId: setting('ANAM_LLM_ID', 200) ?? DEFAULTS.llmId,
      systemPrompt: MYRA_ANAM_SYSTEM_PROMPT,
      initialMessage: MYRA_ANAM_INITIAL_MESSAGE,
    }),
  });
}
