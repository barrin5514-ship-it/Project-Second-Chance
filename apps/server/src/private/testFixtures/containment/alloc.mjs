// Synthetic containment fixture: allocates 400 MiB of external (non-heap) memory.
const blocks = [];
for (let i = 0; i < 40; i++) blocks.push(Buffer.alloc(10 * 1024 * 1024, 1));
process.stdout.write('allocated', () => process.exit(0));
