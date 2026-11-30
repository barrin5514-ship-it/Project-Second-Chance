// Parent-side launcher helpers for the contained extraction child (ADR-0005; contract Â§12.2, Â§14.1).
// This module never parses document bytes. Lifecycle, precedence and settlement belong to CP-5.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export const LAUNCHER_PATH = join(here, 'extractionLauncher', 'launcher.ps1');
/** SHA-256 of the committed launcher.ps1; verified before every spawn. Update deliberately with the script. */
export const LAUNCHER_SHA256 = '1f61842739a49940e8cda47e9da3cb2ee008bd0f34c2822f7bca35f05c865193';

/**
 * Names libuv always injects into a spawned child's environment on Windows (measured; ADR-0005).
 * Passing them explicitly keeps the effective launcher environment exactly this set. Values are copied
 * by name from the server process and never logged.
 */
export const LAUNCHER_ENV_ALLOWLIST: readonly string[] = Object.freeze([
  'HOMEDRIVE', 'HOMEPATH', 'LOGONSERVER', 'PATH', 'SYSTEMDRIVE', 'SYSTEMROOT', 'TEMP', 'USERDOMAIN', 'USERNAME', 'USERPROFILE', 'WINDIR',
]);

export type LauncherTestFault = 'none' | 'create' | 'set' | 'readback' | 'assign' | 'resume' | 'compile';

/** Closed launcher exit codes (contract Â§12.2). Any other code means termination unconfirmed. */
export const LAUNCHER_EXIT = Object.freeze({
  ok: 0, containmentSetup: 10, spawnFailed: 11, memoryLimit: 12, childNonZero: 13, terminated: 14, descendant: 15, invalidArguments: 16,
});

export function powershellPath(): string {
  const root = process.env.SystemRoot ?? process.env.SYSTEMROOT ?? 'C:\\Windows';
  return join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

export function buildLauncherEnv(source: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const byUpper = new Map<string, string>();
  for (const [k, v] of Object.entries(source)) if (typeof v === 'string') byUpper.set(k.toUpperCase(), v);
  const env: Record<string, string> = {};
  for (const name of LAUNCHER_ENV_ALLOWLIST) {
    const v = byUpper.get(name);
    if (v !== undefined) env[name] = v;
  }
  return env;
}

export function buildLauncherArgs(opts: { launcherPath: string; nodePath: string; childScript: string; testFault: LauncherTestFault }): string[] {
  return ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', opts.launcherPath,
    '-NodePath', opts.nodePath, '-ChildScript', opts.childScript, '-TestFault', opts.testFault];
}

export function verifyLauncher(path: string, expectedSha256: string): boolean {
  try {
    return /^[0-9a-f]{64}$/.test(expectedSha256) && createHash('sha256').update(readFileSync(path)).digest('hex') === expectedSha256;
  } catch {
    return false;
  }
}

export type SpawnContainedResult = { ok: true; proc: ChildProcess } | { ok: false; reason: 'launcher-unavailable' };

/**
 * Verifies the launcher pin, then spawns powershell.exe â†’ launcher â†’ contained child.
 * stdio: [stdin â†’ child input, stdout â† child result, stderr ignored, control pipe].
 * `launcherPath`/`expectedSha256` overrides exist for tests; CP-5 uses the committed defaults.
 * A synchronous spawn throw is reported as launcher-unavailable (contract Â§13.3).
 */
export function spawnContained(opts: { nodePath: string; childScript: string; testFault?: LauncherTestFault; launcherPath?: string; expectedSha256?: string }): SpawnContainedResult {
  const launcherPath = opts.launcherPath ?? LAUNCHER_PATH;
  if (!verifyLauncher(launcherPath, opts.expectedSha256 ?? LAUNCHER_SHA256)) return { ok: false, reason: 'launcher-unavailable' };
  try {
    const proc = spawn(powershellPath(), buildLauncherArgs({ launcherPath, nodePath: opts.nodePath, childScript: opts.childScript, testFault: opts.testFault ?? 'none' }), {
      stdio: ['pipe', 'pipe', 'ignore', 'pipe'], windowsHide: true, shell: false, env: buildLauncherEnv(),
    });
    return { ok: true, proc };
  } catch {
    return { ok: false, reason: 'launcher-unavailable' };
  }
}
