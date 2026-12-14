import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadAnamConfig, readAnamApiKey, MYRA_ANAM_SYSTEM_PROMPT } from './anamConfig';
import { buildAnamSessionRequestBody, mintAnamSessionToken } from './anamGateway';
import { createAnamService } from './anamService';

const TOKEN = 'st_' + 'a'.repeat(40);
const KEY = 'anam_test_key_do_not_print';
const NO_ENV_ROOT = join(tmpdir(), 'psc-anam-test-root-without-env-file');
const OWNER_PERSONA = 'e2e06a71-3bef-40c6-abe3-629c212c01e8';
const OWNER_AVATAR = 'e9d42cb2-cfb1-479e-ada5-2b45150d024e';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('Anam configuration', () => {
  it('reads only the key from the configured env file and never includes it in config', () => {
    const env = { ANAM_API_KEY: KEY };
    const config = loadAnamConfig({ env, rootDir: NO_ENV_ROOT });
    expect(config.hasApiKey).toBe(true);
    expect(JSON.stringify(config)).not.toContain(KEY);
    expect(readAnamApiKey({ env })).toBe(KEY);
  });

  it('uses the Myra ephemeral defaults and privacy-preserving session options', () => {
    const config = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT });
    expect(config.hasApiKey).toBe(false);
    expect(config.persona.name).toBe('Myra');
    expect(config.persona.systemPrompt).toBe(MYRA_ANAM_SYSTEM_PROMPT);
    expect(config.persona).not.toHaveProperty('maxSessionLengthSeconds');

    const body = buildAnamSessionRequestBody(config.persona);
    expect(body.maxSessions).toBe(1);
    expect(body.expiresInSeconds).toBe(300);
    expect(body.sessionOptions.showAIAvatarDisclosure).toBe(true);
    expect(body.sessionOptions.dataRetention).toEqual({ recording: false, transcripts: false });
    expect(body.personaConfig['name']).toBe('Myra');
  });

  it('does not send an application-chosen session length in stateless mode', () => {
    const config = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT });
    expect(config.persona).not.toHaveProperty('maxSessionLengthSeconds');
    const body = buildAnamSessionRequestBody(config.persona);
    expect(body.personaConfig).not.toHaveProperty('maxSessionLengthSeconds');
    // Anam's own default session length applies; the rest of the stateless
    // persona contract is unchanged.
    expect(body.personaConfig['name']).toBe('Myra');
  });

  it('ignores a leftover ANAM_MAX_SESSION_SECONDS setting', () => {
    const config = loadAnamConfig({ env: { ANAM_MAX_SESSION_SECONDS: '5' }, rootDir: NO_ENV_ROOT });
    expect(config.persona).not.toHaveProperty('maxSessionLengthSeconds');
    expect(buildAnamSessionRequestBody(config.persona).personaConfig).not.toHaveProperty(
      'maxSessionLengthSeconds',
    );
  });

  it('reads the provider session length for warnings, defaulting to 300 and rejecting invalid values', () => {
    const read = (env: Record<string, string>): unknown =>
      (loadAnamConfig({ env, rootDir: NO_ENV_ROOT }) as unknown as { providerSessionSeconds?: unknown })
        .providerSessionSeconds;
    expect(read({})).toBe(300);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: '600' })).toBe(600);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: '60' })).toBe(60);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: '7200' })).toBe(7200);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: '45' })).toBe(300);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: '7201' })).toBe(300);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: 'soon' })).toBe(300);
    expect(read({ ANAM_PROVIDER_SESSION_SECONDS: '300.5' })).toBe(300);
  });

  it('does not read the key when E2E no-provider mode disables credential loading', () => {
    const config = loadAnamConfig({ env: { ANAM_API_KEY: KEY }, allowKeyRead: false, rootDir: NO_ENV_ROOT });
    expect(config.hasApiKey).toBe(false);
    expect(config.keySource).toBe('none');
  });

  it('uses the final owner-selected saved persona for Myra', () => {
    const config = loadAnamConfig({ env: { ANAM_PERSONA_ID: OWNER_PERSONA }, rootDir: NO_ENV_ROOT });
    expect(config.persona.mode).toBe('persona');
    expect(config.persona.personaId).toBe(OWNER_PERSONA);
    expect(buildAnamSessionRequestBody(config.persona).personaConfig).toEqual({
      personaId: OWNER_PERSONA,
    });
  });

  it('reads persona and avatar settings from ANAM_ENV_PATH, not only the key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-anam-config-'));
    const envPath = join(dir, 'owner.env');
    try {
      writeFileSync(
        envPath,
        [
          'ANAM_API_KEY=anam_test_file_key',
          'ANAM_PERSONA_ID=e2e06a71-3bef-40c6-abe3-629c212c01e8',
          'ANAM_AVATAR_ID=e9d42cb2-cfb1-479e-ada5-2b45150d024e',
          'ANAM_VOICE_ID=voice-dana-test',
          'ANAM_LLM_ID=llm-test',
        ].join('\n'),
      );
      const config = loadAnamConfig({ env: { ANAM_ENV_PATH: envPath }, rootDir: dir });
      expect(config.persona.mode).toBe('persona');
      expect(config.persona.personaId).toBe(OWNER_PERSONA);
      expect(config.persona.avatarId).toBe(OWNER_AVATAR);
      expect(config.persona.voiceId).toBe('voice-dana-test');
      expect(config.persona.llmId).toBe('llm-test');
      expect(config.persona).not.toHaveProperty('maxSessionLengthSeconds');
      expect(JSON.stringify(config)).not.toContain('anam_test_file_key');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('lets the process environment win over env-file persona settings', () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-anam-config-'));
    const envPath = join(dir, 'owner.env');
    try {
      writeFileSync(envPath, 'ANAM_PERSONA_ID=file-persona\n');
      const config = loadAnamConfig({
        env: { ANAM_ENV_PATH: envPath, ANAM_PERSONA_ID: 'env-persona' },
        rootDir: dir,
      });
      expect(config.persona.personaId).toBe('env-persona');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not read env-file provider settings when credential loading is disabled', () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-anam-config-'));
    const envPath = join(dir, 'owner.env');
    try {
      writeFileSync(
        envPath,
        'ANAM_API_KEY=anam_test_file_key\nANAM_PERSONA_ID=e2e06a71-3bef-40c6-abe3-629c212c01e8\n',
      );
      const config = loadAnamConfig({
        env: { ANAM_ENV_PATH: envPath },
        rootDir: dir,
        allowKeyRead: false,
      });
      expect(config.hasApiKey).toBe(false);
      expect(config.persona.mode).toBe('ephemeral');
      expect(config.persona.personaId).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails closed instead of silently using stock when an owner env file has no persona', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'psc-anam-config-'));
    const envPath = join(dir, 'owner.env');
    try {
      writeFileSync(envPath, 'ANAM_API_KEY=anam_test_file_key\nANAM_AVATAR_ID=e9d42cb2-cfb1-479e-ada5-2b45150d024e\n');
      const config = loadAnamConfig({ env: { ANAM_ENV_PATH: envPath }, rootDir: dir });
      expect(config.requiresSavedPersona).toBe(true);
      expect(config.configurationError).toBe('missing-saved-persona');
      expect(config.persona.mode).toBe('ephemeral');
      const service = createAnamService({ config, apiKey: 'anam_test_file_key' });
      expect(service.available).toBe(false);
      await expect(service.mint('test')).resolves.toMatchObject({ ok: false, reason: 'provider-unavailable' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not require a saved persona for non-owner/ephemeral development mode', () => {
    const config = loadAnamConfig({ env: { ANAM_API_KEY: 'anam_test_key' }, rootDir: NO_ENV_ROOT });
    expect(config.requiresSavedPersona).toBe(false);
    expect(config.configurationError).toBeNull();
    expect(config.persona.mode).toBe('ephemeral');
  });

  it('uses configured stock avatar/voice/LLM ids for the ephemeral persona', () => {
    const custom = loadAnamConfig({
      env: {
        ANAM_AVATAR_ID: 'avatar-123',
        ANAM_VOICE_ID: 'voice-123',
        ANAM_LLM_ID: 'llm-123',
      },
      rootDir: NO_ENV_ROOT,
    });
    expect(custom.persona.avatarId).toBe('avatar-123');
    expect(custom.persona.voiceId).toBe('voice-123');
    expect(custom.persona.llmId).toBe('llm-123');
    expect(buildAnamSessionRequestBody(custom.persona).personaConfig['name']).toBe('Myra');
  });
});

describe('Anam session token gateway', () => {
  it('sends one token-start request with the key only in the Authorization header', async () => {
    let captured: { input: RequestInfo | URL; init?: RequestInit } | undefined;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      captured = { input, init };
      return jsonResponse({ sessionToken: TOKEN });
    }) as unknown as typeof fetch;
    const persona = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT }).persona;

    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl });
    expect(result).toEqual({ ok: true, token: TOKEN });
    expect(captured?.input).toBe('https://api.anam.ai/v1/auth/session-token');
    expect((captured?.init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(String(captured?.init?.body)).not.toContain(KEY);
    const body = JSON.parse(String(captured?.init?.body));
    expect(body.maxSessions).toBe(1);
    expect(body.personaConfig.name).toBe('Myra');
  });

  it('returns a generic provider error without echoing the provider body', async () => {
    const fetchImpl = (async () => jsonResponse({ error: 'secret provider detail' }, 400)) as unknown as typeof fetch;
    const persona = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT }).persona;
    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('provider-error');
    expect(JSON.stringify(result)).not.toContain('secret provider detail');
    expect(JSON.stringify(result)).not.toContain(KEY);
  });

  it.each([402, 403, 429])('keeps the provider refusal status %s for the route', async (status) => {
    const fetchImpl = (async () =>
      jsonResponse({ error: 'secret provider detail', token: 'st_secret' }, status)) as unknown as typeof fetch;
    const persona = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT }).persona;
    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl });
    expect(result).toMatchObject({ ok: false, reason: 'provider-refused', status });
    expect(JSON.stringify(result)).not.toContain('secret provider detail');
    expect(JSON.stringify(result)).not.toContain(KEY);
  });

  it('rejects a malformed provider response instead of returning an unusable token', async () => {
    const fetchImpl = (async () => jsonResponse({ sessionToken: '' })) as unknown as typeof fetch;
    const persona = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT }).persona;
    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl });
    expect(result).toMatchObject({ ok: false, reason: 'provider-malformed' });
  });
});

describe('recording why Anam refused a session', () => {
  const persona = loadAnamConfig({ env: {}, rootDir: NO_ENV_ROOT }).persona;
  const ask = async (answer: () => Promise<Response>) => {
    const lines: string[] = [];
    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl: answer, log: (line) => lines.push(line) });
    expect(result.ok).toBe(false);
    return lines;
  };

  it('records the status, and nothing from the answer', async () => {
    const lines = await ask(async () => jsonResponse({ error: 'USAGE_LIMIT_REACHED', message: `details for ${KEY}` }, 429));
    expect(lines).toEqual(['[api] Anam refused the live session request: HTTP 429']);
  });

  it.each([
    ['the key itself', KEY],
    ['something with digits', 'token st_12345abcde'],
    ['a very long text', 'word '.repeat(40).trim()],
  ])('records the status only when the answer carries %s', async (_name, code) => {
    const lines = await ask(async () => jsonResponse({ code, error: code }, 401));
    expect(lines).toEqual(['[api] Anam refused the live session request: HTTP 401']);
  });

  // Review finding F1: words alone do not make a value safe, so none of the body is logged.
  it.each([
    ['a message', 'secret provider detail'],
    ['a letters-only token', 'abcdefghijklmnopqrstuvwx'],
    ['a persona identifier', 'private-persona'],
    ['an account identifier', 'private-account'],
  ])('records nothing from the answer when its code field holds %s', async (_name, value) => {
    for (const field of ['code', 'error']) {
      const lines = await ask(async () => jsonResponse({ [field]: value }, 403));
      expect(lines).toEqual(['[api] Anam refused the live session request: HTTP 403']);
    }
  });

  it('records that there was no answer, without the error text', async () => {
    const lines = await ask(async () => {
      throw new Error(`socket failed for ${KEY}`);
    });
    expect(lines).toEqual(['[api] Anam live session request got no usable answer (network or timeout).']);
  });
});
