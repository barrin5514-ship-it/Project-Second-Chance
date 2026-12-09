/** The server decides how long a conversation may last; the browser only follows it. */
import { describe, expect, it, vi } from 'vitest';
import { requestAnamToken } from './anamClient';
import { DEFAULT_SESSION_SECONDS, formatClock, warningLeadSeconds } from './sessionLimit';

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const TOKEN = 'st_' + 'a'.repeat(40);

async function grantWith(extra: Record<string, unknown>) {
  const fetchImpl = vi
    .fn()
    .mockResolvedValueOnce(reply(200, { csrfToken: 'c' }))
    .mockResolvedValueOnce(reply(200, { token: TOKEN, attemptId: 'att_1', ...extra }));
  return requestAnamToken(fetchImpl);
}

describe('session cap in the token grant', () => {
  it('uses the cap the server sent, including a lowered one', async () => {
    expect((await grantWith({ maxSessionSeconds: 270 })).maxSessionSeconds).toBe(270);
    expect((await grantWith({ maxSessionSeconds: 120 })).maxSessionSeconds).toBe(120);
  });

  it('falls back to 270 when the server sent nothing usable, and never exceeds 270', async () => {
    expect(DEFAULT_SESSION_SECONDS).toBe(270);
    expect((await grantWith({})).maxSessionSeconds).toBe(270);
    expect((await grantWith({ maxSessionSeconds: 'soon' })).maxSessionSeconds).toBe(270);
    expect((await grantWith({ maxSessionSeconds: 9999 })).maxSessionSeconds).toBe(270);
    expect((await grantWith({ maxSessionSeconds: 3 })).maxSessionSeconds).toBe(30);
  });
});

describe('session clock helpers', () => {
  it('formats minutes and seconds', () => {
    expect(formatClock(270)).toBe('4:30');
    expect(formatClock(30)).toBe('0:30');
    expect(formatClock(0)).toBe('0:00');
  });

  it('warns 30 seconds before the end, less for a short cap', () => {
    expect(warningLeadSeconds(270)).toBe(30);
    expect(warningLeadSeconds(60)).toBe(20);
    expect(warningLeadSeconds(30)).toBe(10);
  });
});
