import { describe, expect, it } from 'vitest';
import { describeVerbalIntent, detectVerbalIntent } from './myraVerbalIntent';

describe('verbal action intent', () => {
  it('recognizes a positive confirmation but never treats it as execution', () => {
    expect(detectVerbalIntent('Yes, please go ahead')).toBe('confirm');
    expect(detectVerbalIntent("That's right, confirm it")).toBe('confirm');
    expect(detectVerbalIntent('Okay')).toBe('confirm');
    expect(describeVerbalIntent('confirm')).toMatch(/review the action and press confirm change/i);
  });

  it('recognizes cancellation and correction', () => {
    expect(detectVerbalIntent('No, cancel that')).toBe('cancel');
    expect(detectVerbalIntent('Not now')).toBe('cancel');
    expect(detectVerbalIntent('Change it to the privacy page')).toBe('correction');
    expect(detectVerbalIntent('Actually, make it different')).toBe('correction');
    expect(describeVerbalIntent('cancel')).toMatch(/nothing was changed/i);
    expect(describeVerbalIntent('correction')).toMatch(/nothing was applied/i);
  });

  it('returns none for ambiguous or empty speech', () => {
    expect(detectVerbalIntent('')).toBe('none');
    expect(detectVerbalIntent('What does this mean?')).toBe('none');
    expect(detectVerbalIntent('Maybe later')).toBe('none');
  });
});
