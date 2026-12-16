import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// render.yaml is configuration, not application code; no YAML parser is a
// project dependency, so these checks read the envVars entries line by line.
const blueprintPath = resolve(__dirname, '../../../../render.yaml');
const lines = readFileSync(blueprintPath, 'utf8').replace(/\r\n/g, '\n').split('\n');

/** The lines of one envVars entry: from "- key: NAME" to the next "- key:" or the end. */
function envEntry(key: string): string[] {
  const start = lines.findIndex((line) => line.trim() === `- key: ${key}`);
  if (start < 0) return [];
  const entry = [lines[start]!.trim()];
  for (let i = start + 1; i < lines.length; i += 1) {
    const trimmed = lines[i]!.trim();
    if (trimmed.startsWith('- key:') || trimmed.startsWith('#') || trimmed === '') break;
    entry.push(trimmed);
  }
  return entry;
}

const OWNER_TYPED_KEYS = [
  'PSC_ALLOWED_EMAILS',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'ANAM_API_KEY',
  'ANAM_PERSONA_ID',
  'ANAM_AVATAR_ID',
  'ANAM_AVATAR_MODEL',
  'ANAM_VOICE_ID',
  'ANAM_LLM_ID',
];

describe('Render Blueprint (render.yaml)', () => {
  it('sets PSC_PUBLIC_ORIGIN automatically from the service\'s own RENDER_EXTERNAL_URL', () => {
    expect(envEntry('PSC_PUBLIC_ORIGIN')).toEqual([
      '- key: PSC_PUBLIC_ORIGIN',
      'fromService:',
      'type: web',
      'name: project-second-chance',
      'envVarKey: RENDER_EXTERNAL_URL',
    ]);
  });

  it('self-references the service by the name it is declared with', () => {
    expect(lines).toContain('    name: project-second-chance');
    expect(lines).toContain('  - type: web');
  });

  it('keeps the free plan, main branch and automatic deploys off', () => {
    expect(lines).toContain('    plan: free');
    expect(lines).toContain('    branch: main');
    expect(lines).toContain('    autoDeployTrigger: "off"');
    expect(lines).toContain('    buildCommand: npm ci && npm run build');
    expect(lines).toContain('    startCommand: npm run start:hosted');
    expect(lines).toContain('    healthCheckPath: /api/health');
  });

  it('keeps every credential and the Anam persona as owner-typed placeholders with no value', () => {
    for (const key of OWNER_TYPED_KEYS) {
      expect(envEntry(key), key).toEqual([`- key: ${key}`, 'sync: false']);
    }
  });

  it('keeps the generated session secret and fixed hosted settings', () => {
    expect(envEntry('PSC_SESSION_SECRET')).toEqual(['- key: PSC_SESSION_SECRET', 'generateValue: true']);
    expect(envEntry('PSC_HOSTED')).toEqual(['- key: PSC_HOSTED', 'value: "1"']);
    expect(envEntry('NODE_VERSION')).toEqual(['- key: NODE_VERSION', 'value: "22"']);
  });

  it('adds no spending caps or conversation time limits', () => {
    const text = lines.join('\n');
    for (const key of ['PSC_ANAM_DAILY_SECONDS', 'PSC_ANAM_MONTHLY_SECONDS', 'ANAM_MAX_SESSION_SECONDS']) {
      expect(text).not.toContain(key);
    }
  });
});
