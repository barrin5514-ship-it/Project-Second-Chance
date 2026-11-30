import { fstatSync } from 'node:fs';

let controlVisible = false;
try {
  fstatSync(3);
  controlVisible = true;
} catch {
  controlVisible = false;
}

// The launcher's HANDLE_LIST contains stdin, stdout and a write-only NUL stderr.
// A valid child must not inherit the parent control pipe as fd 3.
process.stdout.write(JSON.stringify({ controlVisible }));
