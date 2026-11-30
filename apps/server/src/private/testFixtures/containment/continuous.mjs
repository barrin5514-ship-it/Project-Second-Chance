// Deliberately ignores input and never closes stdout voluntarily.
const block = Buffer.alloc(65536, 0x78);
function pump() { while (process.stdout.write(block)) {} }
process.stdout.on('drain', pump);
pump();
