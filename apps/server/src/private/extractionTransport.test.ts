import { describe, expect, it } from 'vitest';
import { MAX_RESULT_FRAME_BYTES, ResultFrameReader, decodeFrameBody } from './extractionTransport';

function header(length: number, magic = 'MYR1'): Buffer {
  const out = Buffer.alloc(8);
  out.write(magic, 0, 'ascii');
  out.writeUInt32BE(length, 4);
  return out;
}

function frame(body: string | Buffer): Buffer {
  const bytes = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  return Buffer.concat([header(bytes.length), bytes]);
}

describe('ResultFrameReader (T-T)', () => {
  it('returns the body of one complete frame delivered in a single chunk', () => {
    const reader = new ResultFrameReader();
    expect(reader.push(frame('{"a":1}'))).toBeNull();
    const end = reader.end();
    expect(end.kind).toBe('frame');
    expect(end.kind === 'frame' && end.body.toString('utf8')).toBe('{"a":1}');
  });

  it('T-T-1 accepts a body of exactly MAX_RESULT_FRAME_BYTES', () => {
    const reader = new ResultFrameReader();
    expect(reader.push(frame(Buffer.alloc(MAX_RESULT_FRAME_BYTES, 0x20)))).toBeNull();
    const end = reader.end();
    expect(end.kind === 'frame' && end.body.length).toBe(MAX_RESULT_FRAME_BYTES);
  });

  it('T-T-2 rejects a declared length of max+1 from the header without allocating a body', () => {
    const allocations: number[] = [];
    const reader = new ResultFrameReader({
      allocate: (size) => {
        allocations.push(size);
        return Buffer.alloc(size);
      },
    });
    expect(reader.push(header(MAX_RESULT_FRAME_BYTES + 1))).toBe('too-large/result');
    expect(allocations).toEqual([]);
  });

  it('T-T-3 reassembles header and body fragmented into 1-byte chunks', () => {
    const reader = new ResultFrameReader();
    for (const byte of frame('{"ok":true}')) expect(reader.push(Buffer.from([byte]))).toBeNull();
    const end = reader.end();
    expect(end.kind === 'frame' && end.body.toString('utf8')).toBe('{"ok":true}');
  });

  it('T-T-4 rejects wrong magic and a declared length below 2 as transport-header, unallocated', () => {
    const allocations: number[] = [];
    const allocate = (size: number) => {
      allocations.push(size);
      return Buffer.alloc(size);
    };
    expect(new ResultFrameReader({ allocate }).push(header(5, 'MYRX'))).toBe('transport-header');
    expect(new ResultFrameReader({ allocate }).push(header(1))).toBe('transport-header');
    expect(new ResultFrameReader({ allocate }).push(header(0))).toBe('transport-header');
    expect(allocations).toEqual([]);
  });

  it('T-T-5 reports EOF mid-header and mid-body as transport-truncated', () => {
    const midHeader = new ResultFrameReader();
    midHeader.push(header(4).subarray(0, 5));
    expect(midHeader.end()).toEqual({ kind: 'violation', violation: 'transport-truncated' });
    const midBody = new ResultFrameReader();
    midBody.push(frame('{"a":1}').subarray(0, 10));
    expect(midBody.end()).toEqual({ kind: 'violation', violation: 'transport-truncated' });
  });

  it('T-T-6 reports a second frame as transport-duplicate', () => {
    const reader = new ResultFrameReader();
    expect(reader.push(Buffer.concat([frame('{}'), frame('{}')]))).toBe('transport-duplicate');
  });

  it('T-T-7 reports a single trailing byte as transport-trailing', () => {
    const reader = new ResultFrameReader();
    expect(reader.push(frame('{}'))).toBeNull();
    expect(reader.push(Buffer.from([0x0a]))).toBe('transport-trailing');
  });

  it('detects a duplicate magic split across chunks after the frame', () => {
    const reader = new ResultFrameReader();
    expect(reader.push(Buffer.concat([frame('{}'), Buffer.from('MY')]))).toBeNull();
    expect(reader.push(Buffer.from('R1'))).toBe('transport-duplicate');
  });

  it('T-T-10 reports zero bytes as missing-result', () => {
    expect(new ResultFrameReader().end()).toEqual({ kind: 'violation', violation: 'missing-result' });
  });

  it('latches the first violation and ignores later bytes', () => {
    const reader = new ResultFrameReader();
    expect(reader.push(header(1))).toBe('transport-header');
    expect(reader.push(frame('{}'))).toBe('transport-header');
    expect(reader.end()).toEqual({ kind: 'violation', violation: 'transport-header' });
  });
});

describe('decodeFrameBody (T-T-9)', () => {
  const malformed = { ok: false, violation: 'transport-malformed' };

  it('parses canonical compact UTF-8 JSON', () => {
    expect(decodeFrameBody(Buffer.from('{"s":"é€","n":[1,2]}', 'utf8'))).toEqual({
      ok: true,
      value: { s: 'é€', n: [1, 2] },
    });
  });

  it('rejects invalid UTF-8', () => {
    expect(decodeFrameBody(Buffer.from([0x7b, 0x22, 0xc3, 0x28, 0x22, 0x7d]))).toEqual(malformed);
  });

  it('rejects a leading BOM rather than stripping it', () => {
    expect(decodeFrameBody(Buffer.from('﻿{"a":1}', 'utf8'))).toEqual(malformed);
  });

  it('rejects non-JSON', () => {
    expect(decodeFrameBody(Buffer.from('not json', 'utf8'))).toEqual(malformed);
  });

  it('rejects duplicate keys through the canonical round-trip', () => {
    expect(decodeFrameBody(Buffer.from('{"a":1,"a":2}', 'utf8'))).toEqual(malformed);
  });

  it('rejects pretty-printed JSON and non-canonical number or escape forms', () => {
    expect(decodeFrameBody(Buffer.from('{\n  "a": 1\n}', 'utf8'))).toEqual(malformed);
    expect(decodeFrameBody(Buffer.from('{"a":1.0}', 'utf8'))).toEqual(malformed);
    const backslash = String.fromCharCode(0x5c);
    expect(decodeFrameBody(Buffer.from(`{"a":"${backslash}u0041"}`, 'utf8'))).toEqual(malformed);
  });
});
