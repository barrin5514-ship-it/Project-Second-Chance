import { beforeEach, describe, expect, it } from 'vitest';
import { installMemoryStorage, type MemoryStorage } from '../i18n/memoryStorage.testutil';
import { forgetMyraIntro, readMyraIntro, recordMyraIntro } from './myraIntroPreference';

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage();
});

describe('Myra introduction acknowledgement', () => {
  it('is unseen until an account records a choice, then remembers that choice', () => {
    expect(readMyraIntro('usr_a')).toBeNull();
    recordMyraIntro('usr_a', 'meet');
    expect(readMyraIntro('usr_a')).toBe('meet');
    recordMyraIntro('usr_a', 'skip');
    expect(readMyraIntro('usr_a')).toBe('skip');
  });

  it('is kept per account: one account having seen it says nothing about another on the same browser', () => {
    recordMyraIntro('usr_a', 'skip');
    expect(readMyraIntro('usr_b')).toBeNull();
    recordMyraIntro('usr_b', 'meet');
    expect(readMyraIntro('usr_a')).toBe('skip');
    expect(readMyraIntro('usr_b')).toBe('meet');
  });

  it('stores only the choice: no email, no account id in the value, no timestamp', () => {
    recordMyraIntro('usr_a', 'meet');
    const stored = [storage.getItem('psc.myra.intro.account.usr_a')];
    expect(stored).toEqual(['meet']);
  });

  it('forgets an account when asked, leaving other accounts alone', () => {
    recordMyraIntro('usr_a', 'meet');
    recordMyraIntro('usr_b', 'skip');
    forgetMyraIntro('usr_a');
    expect(readMyraIntro('usr_a')).toBeNull();
    expect(readMyraIntro('usr_b')).toBe('skip');
  });

  it('treats an unrecognised stored value as unseen and refuses an empty account id', () => {
    storage.setItem('psc.myra.intro.account.usr_a', 'tampered');
    expect(readMyraIntro('usr_a')).toBeNull();
    recordMyraIntro('', 'meet');
    expect(readMyraIntro('')).toBeNull();
  });

  it('does not throw when storage is unavailable', () => {
    installMemoryStorage({ failWrites: true });
    expect(() => recordMyraIntro('usr_a', 'meet')).not.toThrow();
    expect(readMyraIntro('usr_a')).toBeNull();
  });
});
