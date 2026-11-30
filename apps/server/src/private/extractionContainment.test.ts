import { beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-expect-error -- plain .mjs build helper without type declarations
import { buildLauncher } from './extractionLauncher/buildLauncher.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => join(here, 'testFixtures', 'containment', name);
const windowsOnly = process.platform === 'win32' ? describe : describe.skip;

type Run = { code: number | null; stdout: Buffer };

function runLauncher(launcher: string, child: string, input: Buffer, extraArgs: string[] = [], control?: (pipe: NodeJS.WritableStream) => void): Promise<Run> {
  return new Promise((resolveRun, reject) => {
    const proc = spawn(launcher, [process.execPath, child, ...extraArgs], {
      stdio: ['pipe', 'pipe', 'ignore', 'pipe'],
      windowsHide: true,
      shell: false,
      env: {},
    });
    const out: Buffer[] = [];
    proc.stdout!.on('data', (c: Buffer) => out.push(c));
    proc.on('error', reject);
    proc.on('exit', (code) => resolveRun({ code, stdout: Buffer.concat(out) }));
    proc.stdin!.end(input);
    if (control) control(proc.stdio[3] as NodeJS.WritableStream);
  });
}

windowsOnly('Job Object launcher (T-C)', () => {
  let launcher: string;
  beforeAll(() => {
    launcher = buildLauncher().exePath;
  }, 120_000);

  it('T-C-2 runs a child under the limit, passes stdin/stdout through and exits 0', async () => {
    const run = await runLauncher(launcher, fixture('hello.mjs'), Buffer.alloc(1234, 7));
    expect(run.code).toBe(0);
    expect(JSON.parse(run.stdout.toString('utf8')).inputBytes).toBe(1234);
  }, 30_000);
});
