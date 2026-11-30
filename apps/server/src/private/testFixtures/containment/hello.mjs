// Synthetic containment fixture: echoes the input length and the environment keys.
const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => {
  const total = Buffer.concat(chunks).length;
  process.stdout.write(JSON.stringify({ inputBytes: total, envKeys: Object.keys(process.env).sort() }), () => process.exit(0));
});
