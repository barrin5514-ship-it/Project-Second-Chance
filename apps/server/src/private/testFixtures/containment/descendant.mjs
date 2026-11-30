// Synthetic containment fixture: attempts to start a descendant process.
import { spawn } from 'node:child_process';
try {
  const c = spawn(process.execPath, ['-e', 'setTimeout(()=>{},10000)'], { stdio: 'ignore' });
  c.on('error', () => process.exit(3));
  c.on('spawn', () => setTimeout(() => process.exit(0), 3000));
} catch {
  process.exit(4);
}
