// Reproducibly compiles the committed launcher source with the in-box .NET Framework
// C# compiler. The executable is build output (gitignored) and is never committed.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const LAUNCHER_SOURCE = join(here, 'JobLauncher.cs');
export const CSC_PATH = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';

export function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// Output is keyed by the source hash, so a stale executable is never reused.
export function buildLauncher(outRoot = resolve(here, '../../../../../build/extraction-launcher')) {
  const sourceSha256 = sha256File(LAUNCHER_SOURCE);
  const outDir = join(outRoot, sourceSha256.slice(0, 16));
  const exePath = join(outDir, 'JobLauncher.exe');
  if (!existsSync(exePath)) {
    mkdirSync(outDir, { recursive: true });
    execFileSync(CSC_PATH, ['/nologo', '/optimize+', '/platform:x64', '/target:exe', `/out:${exePath}`, LAUNCHER_SOURCE], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  }
  return { exePath, sourceSha256, exeSha256: sha256File(exePath) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(buildLauncher()));
}
