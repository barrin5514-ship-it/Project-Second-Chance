// Test-runner accommodation for the confined Windows sandbox.
//
// Vite probes `net use` through child_process.exec while resolving real paths
// on Windows. The sandbox blocks the piped stdio that exec uses, which turns a
// harmless probe into a startup EPERM. This preload answers only that exact,
// read-only probe with an empty result (no mapped network drives) and leaves
// every other child_process call untouched. It changes no product behaviour
// and is only loaded through NODE_OPTIONS for the test commands.
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const originalExec = childProcess.exec;

childProcess.exec = function exec(command, options, callback) {
  if (command === 'net use') {
    const done = typeof options === 'function' ? options : callback;
    if (typeof done === 'function') {
      process.nextTick(() => done(null, '', ''));
    }
    return undefined;
  }
  return originalExec.call(this, command, options, callback);
};

syncBuiltinESMExports();
