/**
 * Reusable test-process supervisor.
 *
 * It records the process tree it starts, verifies a stable process start time
 * before acting, refuses to kill unrelated processes, and reports cleanup
 * separately from the test exit code.
 */
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

function exec(command, args) {
  return execFileSync(command, args, { encoding: 'utf8', windowsHide: true }).trim();
}

function startTicks(pid) {
  if (!Number.isInteger(pid) || pid <= 0) throw new Error('invalid pid');
  if (process.platform === 'win32') {
    return exec('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().Ticks`,
    ]);
  }
  return exec('ps', ['-o', 'lstart=', '-p', String(pid)]);
}

function descendants(pid) {
  if (process.platform !== 'win32') return [];
  const raw = exec('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `$root=${pid}; $all=Get-CimInstance Win32_Process; $out=@(); $queue=@($root); while($queue.Count){$p=$queue[0];$queue=$queue[1..($queue.Count)]; foreach($c in $all | Where-Object ParentProcessId -eq $p){$out+=$c.ProcessId;$queue+=$c.ProcessId}}; $out`,
  ]);
  return raw.split(/\r?\n/).map((value) => Number(value)).filter(Number.isInteger);
}

function listeners(port) {
  if (process.platform !== 'win32') return [];
  let raw = '';
  try {
    raw = exec('netstat', ['-ano', '-p', 'tcp']);
  } catch {
    return [];
  }
  const matches = [];
  for (const line of raw.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    const local = parts[1];
    const pid = Number(parts[parts.length - 1]);
    if (/LISTENING/i.test(line) && local.endsWith(`:${port}`)) matches.push(pid);
  }
  return matches;
}

export class TestProcessManager {
  constructor({ ports = [], timeoutMs = 15 * 60_000, label = 'test' } = {}) {
    this.ports = [...ports];
    this.timeoutMs = timeoutMs;
    this.label = label;
    this.runId = randomUUID();
    this.records = new Map();
    this.children = new Set();
  }

  assertPortsFree() {
    for (const port of this.ports) {
      const owners = listeners(port);
      if (owners.length > 0) {
        throw new Error(`port ${port} is already in use by PID(s) ${owners.join(',')}; refusing to start`);
      }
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
    this.records.set(child.pid, { pid: child.pid, start: startTicks(child.pid), child });
    return child;
  }

  wait(child) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`test process timed out after ${this.timeoutMs}ms`));
      }, this.timeoutMs);
      child.once('exit', (code, signal) => {
        clearTimeout(timer);
        resolve({ code: code ?? 1, signal });
      });
      child.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  async cleanup() {
    const errors = [];
    for (const record of this.records.values()) {
      if (!Number.isInteger(record.pid) || record.pid <= 0 || !record.start) {
        errors.push(`stale ownership record: ${String(record.pid)}`);
        continue;
      }
      if (!record.child) {
        try { startTicks(record.pid); } catch {
          errors.push(`stale ownership record: ${record.pid}`);
        }
      }
    }
    const owned = [...this.records.values()];
    const tree = new Map();
    for (const record of owned) {
      tree.set(record.pid, record);
      try {
        for (const pid of descendants(record.pid)) {
          try { tree.set(pid, { pid, start: startTicks(pid) }); } catch { /* already gone */ }
        }
      } catch { /* root already gone */ }
    }
    for (const record of tree.values()) {
      if (!this.records.has(record.pid)) this.records.set(record.pid, record);
    }
    // Graceful first: terminate tracked roots only.
    for (const record of owned) {
      try { record.child?.kill('SIGTERM'); } catch { /* already gone */ }
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1_500));
    for (const record of this.records.values()) {
      let current;
      try { current = startTicks(record.pid); } catch { continue; }
      if (current !== record.start) {
        errors.push(`refusing to signal PID ${record.pid}: ownership start time changed`);
        continue;
      }
      try {
        if (process.platform === 'win32') {
          exec('taskkill', ['/PID', String(record.pid), '/T', '/F']);
        } else {
          process.kill(record.pid, 'SIGTERM');
        }
      } catch {
        // It may have exited between verification and termination; verify below.
      }
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 500));
    for (const record of this.records.values()) {
      try { startTicks(record.pid); errors.push(`test process still alive: PID ${record.pid}`); } catch { /* gone */ }
    }
    for (const port of this.ports) {
      const owners = listeners(port);
      const ownedPids = new Set(this.records.keys());
      if (owners.some((pid) => ownedPids.has(pid))) {
        errors.push(`test-owned listener remains on port ${port}`);
      }
    }
    return { ok: errors.length === 0, errors, runId: this.runId };
  }
}
