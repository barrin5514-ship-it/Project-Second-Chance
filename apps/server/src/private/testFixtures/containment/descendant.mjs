// Synthetic containment fixture: attempts to start a descendant process.
// The launcher must observe the Job Object active-process-limit notification and
// return 15. Keep the guarded child alive briefly so the launcher can classify
// the notification before the child's own exit becomes a plain code 13.
import { spawn } from 'node:child_process';
const keepAlive = setInterval(() => {}, 1000);
setTimeout(() => process.exit(3), 20_000);
try {
  // The guarded child's environment is deliberately empty. In this Node/libuv
  // version, an empty spawn environment allocates only one UTF-16 NUL; Windows
  // requires two. That can fail with EINVAL before the job limit is evaluated.
  // Give only the attempted descendant a synthetic variable so this fixture
  // tests the native process limit, with a well-formed environment block.
  const c = spawn(process.execPath, ['-e', 'setTimeout(()=>{},10000)'], {
    stdio: 'ignore', env: { PSC_SYNTHETIC_CONTAINMENT_PROBE: '1' },
  });
  c.on('error', () => { /* stay alive for the launcher's active-process classification */ });
  c.on('spawn', () => clearInterval(keepAlive));
} catch {
  // Keep alive until the launcher observes the Job Object event/terminates the job.
}
