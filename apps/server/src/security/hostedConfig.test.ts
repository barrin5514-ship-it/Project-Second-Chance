import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isHostedMode,
  parseAllowedEmails,
  parsePublicOrigin,
  prepareHostedDataDirs,
  resolveHostedDataDir,
  resolveListenTarget,
  resolveWebRoot,
  loadHostedRuntime,
} from './hostedConfig';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('hosted mode flag', () => {
  it('is enabled only by the exact value 1', () => {
    expect(isHostedMode({})).toBe(false);
    expect(isHostedMode({ PSC_HOSTED: '0' })).toBe(false);
    expect(isHostedMode({ PSC_HOSTED: 'true' })).toBe(false);
    expect(isHostedMode({ PSC_HOSTED: '1' })).toBe(true);
  });

  it('keeps loopback listening when PSC_HOSTED is absent or not 1', () => {
    expect(resolveListenTarget({ PORT: '3100' })).toEqual({ host: '127.0.0.1', port: 3100 });
    expect(resolveListenTarget({ PORT: '3100', PSC_HOSTED: 'true' })).toEqual({
      host: '127.0.0.1',
      port: 3100,
    });
    expect(resolveListenTarget({ PORT: '3100', PSC_HOSTED: '1' })).toEqual({
      host: '0.0.0.0',
      port: 3100,
    });
  });
});

describe('exact public origin', () => {
  it('accepts a bare https origin', () => {
    expect(parsePublicOrigin('https://psc-demo.onrender.com')).toEqual({
      ok: true,
      origin: 'https://psc-demo.onrender.com',
    });
  });

  it.each([
    ['missing', undefined, 'missing-public-origin'],
    ['blank', '   ', 'missing-public-origin'],
    ['http scheme', 'http://psc-demo.onrender.com', 'invalid-public-origin'],
    ['path', 'https://psc-demo.onrender.com/dashboard', 'invalid-public-origin'],
    ['trailing slash', 'https://psc-demo.onrender.com/', 'invalid-public-origin'],
    ['query', 'https://psc-demo.onrender.com?x=1', 'invalid-public-origin'],
    ['fragment', 'https://psc-demo.onrender.com#x', 'invalid-public-origin'],
    ['credentials', 'https://user:pass@psc-demo.onrender.com', 'invalid-public-origin'],
    ['explicit default port', 'https://psc-demo.onrender.com:443', 'invalid-public-origin'],
    ['uppercase host', 'https://PSC-Demo.onrender.com', 'invalid-public-origin'],
    ['not a url', 'not-a-url', 'invalid-public-origin'],
  ])('rejects %s with a category only', (_label, value, reason) => {
    expect(parsePublicOrigin(value)).toEqual({ ok: false, reason });
  });
});

describe('allowed email list', () => {
  it('splits on commas and compares case-insensitively', () => {
    const allowed = parseAllowedEmails(' Owner@Example.TEST , , second@example.test ');
    expect(isHostedEmail('owner@example.test', allowed)).toBe(true);
    expect(isHostedEmail('SECOND@EXAMPLE.TEST', allowed)).toBe(true);
    expect(isHostedEmail('other@example.test', allowed)).toBe(false);
    expect(parseAllowedEmails(undefined).size).toBe(0);
  });
});

function isHostedEmail(email: string, allowed: ReadonlySet<string>): boolean {
  return allowed.has(email.trim().toLowerCase());
}

describe('hosted storage directories', () => {
  it('puts data and keys under PSC_DATA_DIR, creating them', () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-dirs-'));
    dirs.push(root);
    const dataDir = join(root, 'hosted-data');
    const prepared = prepareHostedDataDirs(dataDir);
    expect(prepared).toEqual({
      dataDir,
      privateDir: join(dataDir, 'private'),
      keyDir: join(dataDir, 'keys'),
    });
    expect(existsSync(join(dataDir, 'private'))).toBe(true);
    expect(existsSync(join(dataDir, 'keys'))).toBe(true);
  });

  it('defaults under the OS temp directory, not the repository', () => {
    const dir = resolveHostedDataDir({});
    expect(dir.startsWith(tmpdir())).toBe(true);
    expect(dir).not.toContain(process.cwd());
  });
});

describe('hosted web root', () => {
  it('uses dist/web only when its index.html exists', () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-web-root-'));
    dirs.push(root);
    mkdirSync(join(root, 'dist', 'web'), { recursive: true });
    writeFileSync(join(root, 'dist', 'web', 'index.html'), '<!doctype html>', 'utf8');
    writeFileSync(join(root, 'dist', 'outside.txt'), 'outside-marker', 'utf8');
    expect(resolveWebRoot(root)).toBe(join(root, 'dist', 'web'));
  });

  it('returns null instead of falling back to dist when dist/web/index.html is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'psc-hosted-web-root-missing-'));
    dirs.push(root);
    mkdirSync(join(root, 'dist'), { recursive: true });
    writeFileSync(join(root, 'dist', 'index.html'), '<!doctype html><title>fallback</title>', 'utf8');
    writeFileSync(join(root, 'dist', 'outside.txt'), 'outside-marker', 'utf8');
    expect(resolveWebRoot(root)).toBeNull();
  });
});

describe('hosted runtime loader', () => {
  it('reports local mode unchanged when the flag is absent', () => {
    expect(loadHostedRuntime({})).toEqual({ kind: 'local' });
  });

  it('reports the category when the public origin is invalid', () => {
    expect(loadHostedRuntime({ PSC_HOSTED: '1', PSC_PUBLIC_ORIGIN: 'http://bad.example' })).toEqual({
      kind: 'invalid',
      reason: 'invalid-public-origin',
    });
  });
});
