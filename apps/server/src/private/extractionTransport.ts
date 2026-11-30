// Bounded single-frame result transport for the extraction child (contract §12.3).
// The reader never allocates a body before the header has been fully validated,
// never buffers more than the declared body, and latches the first violation.

export const RESULT_MAGIC = Buffer.from('MYR1', 'ascii');
export const MAX_RESULT_FRAME_BYTES = 4_194_304;
const HEADER_BYTES = 8;
const MIN_BODY_BYTES = 2;

export type TransportViolation =
  | 'too-large/result'
  | 'transport-header'
  | 'transport-trailing'
  | 'transport-duplicate'
  | 'transport-truncated'
  | 'missing-result';

export type FrameEnd =
  | { kind: 'frame'; body: Buffer }
  | { kind: 'violation'; violation: TransportViolation };

export class ResultFrameReader {
  private readonly allocate: (size: number) => Buffer;
  private readonly header = Buffer.alloc(HEADER_BYTES);
  private headerFilled = 0;
  private body: Buffer | null = null;
  private bodyFilled = 0;
  private readonly extra = Buffer.alloc(RESULT_MAGIC.length);
  private extraFilled = 0;
  private violation: TransportViolation | null = null;

  constructor(options: { allocate?: (size: number) => Buffer } = {}) {
    this.allocate = options.allocate ?? ((size) => Buffer.allocUnsafe(size));
  }

  push(chunk: Buffer): TransportViolation | null {
    if (this.violation) return this.violation;
    let offset = 0;
    if (this.headerFilled < HEADER_BYTES) {
      const take = Math.min(HEADER_BYTES - this.headerFilled, chunk.length);
      chunk.copy(this.header, this.headerFilled, 0, take);
      this.headerFilled += take;
      offset = take;
      if (this.headerFilled < HEADER_BYTES) return null;
      const headerViolation = validateHeader(this.header);
      if (headerViolation) return (this.violation = headerViolation);
      this.body = this.allocate(this.header.readUInt32BE(4));
    }
    const body = this.body as Buffer;
    const take = Math.min(body.length - this.bodyFilled, chunk.length - offset);
    chunk.copy(body, this.bodyFilled, offset, offset + take);
    this.bodyFilled += take;
    offset += take;
    if (offset < chunk.length) return this.checkExtra(chunk.subarray(offset));
    return null;
  }

  end(): FrameEnd {
    if (this.violation) return { kind: 'violation', violation: this.violation };
    if (this.extraFilled > 0) return { kind: 'violation', violation: 'transport-trailing' };
    if (this.headerFilled === 0) return { kind: 'violation', violation: 'missing-result' };
    if (!this.body || this.bodyFilled < this.body.length) {
      return { kind: 'violation', violation: 'transport-truncated' };
    }
    return { kind: 'frame', body: this.body };
  }

  // Bytes past the frame are never kept beyond the 4-byte magic window.
  private checkExtra(bytes: Buffer): TransportViolation | null {
    const take = Math.min(RESULT_MAGIC.length - this.extraFilled, bytes.length);
    bytes.copy(this.extra, this.extraFilled, 0, take);
    this.extraFilled += take;
    const seen = this.extra.subarray(0, this.extraFilled);
    if (!seen.equals(RESULT_MAGIC.subarray(0, this.extraFilled))) {
      return (this.violation = 'transport-trailing');
    }
    if (this.extraFilled === RESULT_MAGIC.length) return (this.violation = 'transport-duplicate');
    return null;
  }
}

export type DecodedBody = { ok: true; value: unknown } | { ok: false; violation: 'transport-malformed' };

const MALFORMED: DecodedBody = { ok: false, violation: 'transport-malformed' };

// Strict decode: fatal UTF-8, BOM kept (and therefore rejected), JSON parse, then a
// canonical round-trip that rejects duplicate keys, whitespace and non-canonical forms.
export function decodeFrameBody(body: Buffer): DecodedBody {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(body);
  } catch {
    return MALFORMED;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return MALFORMED;
  }
  if (JSON.stringify(value) !== text) return MALFORMED;
  return { ok: true, value };
}

function validateHeader(header: Buffer): TransportViolation | null {
  if (!header.subarray(0, 4).equals(RESULT_MAGIC)) return 'transport-header';
  const length = header.readUInt32BE(4);
  if (length > MAX_RESULT_FRAME_BYTES) return 'too-large/result';
  if (length < MIN_BODY_BYTES) return 'transport-header';
  return null;
}
