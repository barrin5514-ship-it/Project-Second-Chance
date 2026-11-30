// Synthetic containment fixture: attempts to start a descendant process.
// The launcher must observe the Job Object active-process-limit notification and
// return 15. Keep the guarded child alive briefly so the launcher can classify
// the notification before the child's own exit becomes a plain code 13.
import { spawn } from 'node:child_process';
const keepAlive = setInterval(() => {}, 1000);
setTimeout(() => process.exit(3), 20_000);
try {
  const c = spawn(process.execPath, ['-e', 'setTimeout(()=>{},10000)'], { stdio: 'ignore' });
  c.on('error', () => { /* stay alive for the launcher's active-process classification */ });
  c.on('spawn', () => clearInterval(keepAlive));
} catch {
  process.exit(4);
}
