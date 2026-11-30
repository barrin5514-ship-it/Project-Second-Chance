// Synthetic containment fixture: reports what the contained child observes, without values.
import { createHash } from 'node:crypto';

const report = { argvFlags: process.execArgv.slice().sort(), envKeys: Object.keys(process.env).sort() };
try { eval('1'); report.eval = 'allowed'; } catch { report.eval = 'blocked'; }
try { new Function('return 1')(); report.fn = 'allowed'; } catch { report.fn = 'blocked'; }
try { process.dlopen({ exports: {} }, 'nonexistent.node'); report.addons = 'loaded'; } catch (e) { report.addons = e && e.code === 'ERR_DLOPEN_DISABLED' ? 'disabled' : 'other:' + (e && e.code); }

const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => {
  const input = Buffer.concat(chunks);
  report.inputBytes = input.length;
  report.inputSha256 = createHash('sha256').update(input).digest('hex');
  process.stdout.write(JSON.stringify(report), () => process.exit(0));
});
