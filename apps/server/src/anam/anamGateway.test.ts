import { describe, expect, it } from 'vitest';
import { loadAnamConfig, readAnamApiKey, MYRA_ANAM_SYSTEM_PROMPT } from './anamConfig';
import { buildAnamSessionRequestBody, mintAnamSessionToken } from './anamGateway';

const TOKEN = 'st_' + 'a'.repeat(40);
const KEY = 'anam_test_key_do_not_print';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('Anam configuration', () => {
  it('reads only the key from the configured env file and never includes it in config', () => {
    const env = { ANAM_API_KEY: KEY };
    const config = loadAnamConfig({ env });
    expect(config.hasApiKey).toBe(true);
    expect(JSON.stringify(config)).not.toContain(KEY);
    expect(readAnamApiKey({ env })).toBe(KEY);
  });

  it('uses the Myra ephemeral defaults and privacy-preserving session options', () => {
    const config = loadAnamConfig({ env: {} });
    expect(config.hasApiKey).toBe(false);
    expect(config.persona.name).toBe('Myra');
    expect(config.persona.systemPrompt).toBe(MYRA_ANAM_SYSTEM_PROMPT);
    expect(config.persona.maxSessionLengthSeconds).toBe(150);

    const body = buildAnamSessionRequestBody(config.persona);
    expect(body.maxSessions).toBe(1);
    expect(body.expiresInSeconds).toBe(300);
    expect(body.sessionOptions.showAIAvatarDisclosure).toBe(true);
    expect(body.sessionOptions.dataRetention).toEqual({ recording: false, transcripts: false });
    expect(body.personaConfig['name']).toBe('Myra');
  });

  it('clamps the session cap to 150 seconds even when configured higher', () => {
    const config = loadAnamConfig({ env: { ANAM_MAX_SESSION_SECONDS: '180' } });
    expect(config.persona.maxSessionLengthSeconds).toBe(150);
    expect(buildAnamSessionRequestBody(config.persona).personaConfig['maxSessionLengthSeconds']).toBe(150);
  });

  it('does not read the key when E2E no-provider mode disables credential loading', () => {
    const config = loadAnamConfig({ env: { ANAM_API_KEY: KEY }, allowKeyRead: false });
    expect(config.hasApiKey).toBe(false);
    expect(config.keySource).toBe('none');
  });

  it('uses the owner-supplied saved persona for the configured Mina/Dana Myra', () => {
    const config = loadAnamConfig({ env: { ANAM_PERSONA_ID: '902c2ef8-5ce2-422d-be19-370b12b40e9e' } });
    expect(config.persona.mode).toBe('persona');
    expect(config.persona.personaId).toBe('902c2ef8-5ce2-422d-be19-370b12b40e9e');
    expect(buildAnamSessionRequestBody(config.persona).personaConfig).toEqual({
      personaId: '902c2ef8-5ce2-422d-be19-370b12b40e9e',
    });
  });

  it('uses configured stock avatar/voice/LLM ids for the ephemeral persona', () => {
    const custom = loadAnamConfig({
      env: {
        ANAM_AVATAR_ID: 'avatar-123',
        ANAM_VOICE_ID: 'voice-123',
        ANAM_LLM_ID: 'llm-123',
      },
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
    const persona = loadAnamConfig({ env: {} }).persona;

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
    const persona = loadAnamConfig({ env: {} }).persona;
    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('provider-error');
    expect(JSON.stringify(result)).not.toContain('secret provider detail');
    expect(JSON.stringify(result)).not.toContain(KEY);
  });

  it('rejects a malformed provider response instead of returning an unusable token', async () => {
    const fetchImpl = (async () => jsonResponse({ sessionToken: '' })) as unknown as typeof fetch;
    const persona = loadAnamConfig({ env: {} }).persona;
    const result = await mintAnamSessionToken({ apiKey: KEY, persona, fetchImpl });
    expect(result).toMatchObject({ ok: false, reason: 'provider-malformed' });
  });
});
