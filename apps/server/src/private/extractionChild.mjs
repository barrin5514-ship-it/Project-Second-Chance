// Contained extraction child (contract §12.3/§13). This file runs only inside
// the Job Object via the PowerShell launcher. It reads one bounded MYI1 input
// frame, calls the local extraction core and writes one bounded MYR1 result frame.
// Suppress library/console noise: stdout is reserved for exactly one result frame.
for (const method of ['log', 'info', 'warn', 'error', 'debug', 'trace']) {
  console[method] = () => {};
}
const { extractPdf } = await import('./extractionCore.mjs');

const MAX_INPUT_BYTES = 5_242_880; // matches ENGINE_LIMITS.maxInputBytes
const MAX_FRAME_BYTES = 4_194_304;
const MAGIC = Buffer.from('MYI1', 'ascii');

async function readStdin() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_INPUT_BYTES + 8) throw new Error('input frame too large');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}

function writeFrame(outcome) {
  const body = Buffer.from(JSON.stringify(outcome), 'utf8');
  if (body.length > MAX_FRAME_BYTES) throw new Error('result frame too large');
  const header = Buffer.alloc(8);
  header.write('MYR1', 0, 'ascii');
  header.writeUInt32BE(body.length, 4);
  const frame = Buffer.concat([header, body]);
  return new Promise((resolve, reject) => {
    process.stdout.write(frame, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

try {
  const input = await readStdin();
  if (input.length < 8 || !input.subarray(0, 4).equals(MAGIC)) throw new Error('invalid input frame');
  const length = input.readUInt32BE(4);
  if (length < 1 || length > MAX_INPUT_BYTES || input.length !== 8 + length) {
    throw new Error('invalid input frame length');
  }
  const outcome = await extractPdf(new Uint8Array(input.subarray(8)));
  await writeFrame(outcome);
  process.exit(0);
} catch {
  // Protocol or unexpected extraction failures are child-crashed; known PDF
  // failures are returned by extractPdf as a valid failed outcome frame.
  process.exit(1);
}
