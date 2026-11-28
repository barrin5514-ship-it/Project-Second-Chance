/**
 * Windows test-process supervisor.
 *
 * Requirements:
 * - only positively identified descendants of a specific test execution;
 * - process start time checked before every termination (PID-reuse guard);
 * - fail closed when process/port inspection is unavailable;
 * - bounded commands and bounded cleanup;
 * - the test exit code is never converted into PASS by cleanup;
 * - no taskkill /T recursive kill of unverified processes.
 *
 * The project supports Windows. Other platforms are rejected explicitly.
 */
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const IS_WINDOWS = process.platform === 'win32';
const COMMAND_TIMEOUT = 10_000;

function exec(command, args) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    timeout: COMMAND_TIMEOUT,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  }).trim();
}

function powershell(script) {
  return exec('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    script,
  ]);
}

function snapshotProcesses() {
  if (!IS_WINDOWS) throw new Error('test-process supervisor supports Windows only');
  const raw = powershell(
    'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CreationDate | ConvertTo-Json -Compress -Depth 3',
  );
  if (!raw) throw new Error('process inspection returned no data');
  const parsed = JSON.parse(raw);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const map = new Map();
  for (const row of rows) {
    const pid = Number(row.ProcessId);
    const ppid = Number(row.ParentProcessId);
    const start = String(row.CreationDate ?? '');
    // Protected/system rows can lack creation time. They can never be used to
    // prove ownership; skip them and fail closed if a needed PID is absent.
    if (!start) continue;
    if (!Number.isInteger(pid) || pid <= 0) continue;
    map.set(pid, { pid, ppid, start });
  }
  return map;
}

function processStart(pid) {
  const snapshot = snapshotProcesses();
  const row = snapshot.get(pid);
  if (!row) return null;
  return row.start;
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function listeners(port) {
  if (!IS_WINDOWS) throw new Error('test-process supervisor supports Windows only');
  let raw;
  try {
    raw = exec('netstat', ['-ano', '-p', 'tcp']);
  } catch (error) {
    throw new Error(`port inspection failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const owners = [];
  for (const line of raw.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    if (!/LISTENING/i.test(line)) continue;
    if (!parts[1].endsWith(`:${port}`)) continue;
    const pid = Number(parts[parts.length - 1]);
    if (Number.isInteger(pid) && pid > 0) owners.push(pid);
  }
  return owners;
}

export class TestProcessManager {
  constructor({ ports = [], timeoutMs = 15 * 60_000, label = 'test' } = {}) {
    if (!IS_WINDOWS) throw new Error('test-process supervisor requires Windows');
    this.ports = [...ports];
    this.timeoutMs = timeoutMs;
    this.label = label;
    this.runId = randomUUID();
    this.owned = new Map();
    this.children = new Set();
    this.timer = null;
    this.cleaning = false;
    this.warnings = [];
    this.trackError = null;
  }

  track() {
    if (!this.children.size) return;
    let snapshot;
    try {
      snapshot = snapshotProcesses();
    } catch (error) {
      this.trackError = error instanceof Error ? error.message : String(error);
      return;
    }
    const byParent = new Map();
    for (const row of snapshot.values()) {
      if (!byParent.has(row.ppid)) byParent.set(row.ppid, []);
      byParent.get(row.ppid).push(row);
    }
    for (const root of this.children) {
      const rootPid = root.pid;
      if (!rootPid || root.exitCode !== null) continue;
      const rootRow = snapshot.get(rootPid);
      const rootRecord = this.owned.get(rootPid);
      if (!rootRow || !rootRecord) continue;
      if (rootRecord.start !== rootRow.start) {
        this.warnings.push(`root PID ${rootPid} was reused; not tracking it`);
        continue;
      }
      const queue = [{ pid: rootPid, depth: 0 }];
      while (queue.length) {
        const parent = queue.shift();
        const parentRow = snapshot.get(parent.pid);
        const parentRecord = this.owned.get(parent.pid);
        if (!parentRow || !parentRecord || parentRow.start !== parentRecord.start) continue;
        for (const child of byParent.get(parent.pid) ?? []) {
          const existing = this.owned.get(child.pid);
          if (existing && existing.start !== child.start) {
            this.warnings.push(`child PID ${child.pid} was reused; not tracking it`);
            continue;
          }
          this.owned.set(child.pid, { pid: child.pid, start: child.start, depth: parent.depth + 1 });
          queue.push({ pid: child.pid, depth: parent.depth + 1 });
        }
      }
    }
  }

  assertPortsFree() {
    for (const port of this.ports) {
      const owners = listeners(port);
      if (owners.length) throw new Error(`port ${port} is in use by PID(s) ${owners.join(',')}; refusing to start`);
    }
  }

  spawn(file, args, options = {}) {
    const child = spawn(file, args, {
      ...options,
      env: { ...(options.env ?? process.env), PSC_TEST_RUN_ID: this.runId },
      windowsHide: true,
    });
    if (!child.pid) throw new Error('test process did not produce a pid');
    this.children.add(child);
    child.once('error', (error) => { this.trackError = error.message; });
    try {
      let start = null;
      for (let attempt = 0; attempt < 20 && !start; attempt += 1) {
        if (attempt) sleepSync(100);
        start = processStart(child.pid);
      }
      if (!start) throw new Error('process identity unavailable');
      this.owned.set(child.pid, { pid: child.pid, start, depth: 0 });
    } catch (error) {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      throw new Error(`could not establish process identity: ${error instanceof Error ? error.message : String(error)}`);
    }
    this.timer = setInterval(() => this.track(), 500);
    return child;
  }

  wait(child) {
    if (child.exitCode !== null) return Promise.resolve({ code: child.exitCode ?? 1, signal: child.signalCode });
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`test process timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
      child.once('exit', (code, signal) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ code: code ?? 1, signal });
      });
      child.once('error', (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  async cleanup() {
    if (this.cleaning) return { ok: false, errors: ['cleanup already in progress'], runId: this.runId };
    this.cleaning = true;
    if (this.timer) clearInterval(this.timer);
    const errors = [];
    if (this.trackError) errors.push(`process inspection failed: ${this.trackError}`);
    for (const record of this.owned.values()) {
      if (!record.child && record.start === 'stale') errors.push(`stale ownership record: ${record.pid}`);
    }
    let snapshot;
    try { snapshot = snapshotProcesses(); } catch (error) {
      return { ok: false, errors: [`process inspection failed: ${error instanceof Error ? error.message : String(error)}`], warnings: this.warnings, runId: this.runId };
    }
    // Final discovery: add only descendants whose parent identity is verified.
    const byParent = new Map();
    for (const row of snapshot.values()) {
      if (!byParent.has(row.ppid)) byParent.set(row.ppid, []);
      byParent.get(row.ppid).push(row);
    }
    const queue = [...this.owned.values()].map((record) => ({ pid: record.pid, depth: record.depth ?? 0 }));
    const seen = new Set(queue.map((entry) => entry.pid));
    while (queue.length) {
      const parent = queue.shift();
      const parentRow = snapshot.get(parent.pid);
      const parentRecord = this.owned.get(parent.pid);
      if (!parentRow || !parentRecord || parentRow.start !== parentRecord.start) continue;
      for (const child of byParent.get(parent.pid) ?? []) {
        const existing = this.owned.get(child.pid);
        if (existing && existing.start !== child.start) {
          this.warnings.push(`child PID ${child.pid} was reused; not tracking it`);
          continue;
        }
        this.owned.set(child.pid, { pid: child.pid, start: child.start, depth: parent.depth + 1 });
        if (!seen.has(child.pid)) {
          seen.add(child.pid);
          queue.push({ pid: child.pid, depth: parent.depth + 1 });
        }
      }
    }
    // Verify identity before every signal; never taskkill /T.
    const ordered = [...this.owned.values()].sort((a, b) => (b.depth ?? 0) - (a.depth ?? 0) || b.pid - a.pid);
    const mismatched = new Set();
    for (const record of ordered) {
      const current = snapshot.get(record.pid);
      if (!current) continue;
      if (current.start !== record.start) {
        mismatched.add(record.pid);
        this.warnings.push(`PID ${record.pid} was reused; refusing to signal it`);
        continue;
      }
      try { process.kill(record.pid, 'SIGTERM'); } catch { /* verify below */ }
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1_500));
    try { snapshot = snapshotProcesses(); } catch (error) {
      errors.push(`process inspection failed: ${error instanceof Error ? error.message : String(error)}`);
      return { ok: false, errors, warnings: this.warnings, runId: this.runId };
    }
    for (const record of ordered) {
      const current = snapshot.get(record.pid);
      if (!current) continue;
      if (current.start !== record.start) {
        mismatched.add(record.pid);
        this.warnings.push(`PID ${record.pid} was reused; refusing to signal it`);
        continue;
      }
      try { process.kill(record.pid, 'SIGKILL'); } catch { /* verify below */ }
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 2_000));
    try { snapshot = snapshotProcesses(); } catch (error) {
      errors.push(`process inspection failed: ${error instanceof Error ? error.message : String(error)}`);
      return { ok: false, errors, warnings: this.warnings, runId: this.runId };
    }
    for (const record of ordered) {
      const current = snapshot.get(record.pid);
      if (!current) continue;
      if (mismatched.has(record.pid) || current.start !== record.start) {
        this.warnings.push(`PID ${record.pid} was reused; refusing to signal it`);
      } else {
        errors.push(`test process still alive: PID ${record.pid}`);
      }
    }
    for (const port of this.ports) {
      try {
        const owners = listeners(port);
        if (owners.length) errors.push(`listener remains on test port ${port}: PID(s) ${owners.join(',')}`);
      } catch (error) {
        errors.push(`port inspection failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return { ok: errors.length === 0, errors, warnings: this.warnings, runId: this.runId };
  }
}
