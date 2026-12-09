/**
 * The short note the app can offer to give Myra after a conversation ended. It
 * is written by the app, held only in memory, shown to the person before it is
 * sent, and never carries words the urgent-concern detector matches.
 */
import { describe, expect, it } from 'vitest';
import { detectUrgentConcern } from '../safety/detectUrgentConcern';
import {
  buildContinuityNote,
  currentPageName,
  CONTINUITY_NOTE_PREFIX,
  pickRecentUserWords,
} from './continuityNote';
import type { Caption } from './liveCaptions';

const user = (id: string, text: string): Caption => ({ id, role: 'user', text });
const myra = (id: string, text: string): Caption => ({ id, role: 'myra', text });

describe('currentPageName', () => {
  it('names the page from the address, longest match first', () => {
    expect(currentPageName('/dashboard')).toBe('Dashboard');
    expect(currentPageName('/dashboard/action-plan/')).toBe('Action plan');
    expect(currentPageName('/dashboard/review')).toBe('Document review');
    expect(currentPageName('/')).toBeNull();
  });
});

describe('buildContinuityNote', () => {
  it('says only what the app knows: the page, the draft box and how the call ended', () => {
    const note = buildContinuityNote({ pageName: 'Action plan', draftOpen: false, endedBy: 'limit', said: [] });
    expect(note).not.toBeNull();
    expect(note!.startsWith(CONTINUITY_NOTE_PREFIX)).toBe(true);
    expect(note).toContain('"Action plan"');
    expect(note).toMatch(/time limit/);
    expect(note).not.toMatch(/draft box is open/);
    expect(buildContinuityNote({ pageName: 'Employment notice', draftOpen: true, endedBy: 'quiet', said: [] })).toMatch(
      /draft box is open/,
    );
  });

  it('includes none of the person\'s words unless they are passed in', () => {
    const note = buildContinuityNote({ pageName: 'Dashboard', draftOpen: false, endedBy: null, said: [] })!;
    expect(note).not.toMatch(/their own words/);
  });

  it('includes the words it is given, in order, when the person chose to share them', () => {
    const note = buildContinuityNote({
      pageName: 'Dashboard',
      draftOpen: false,
      endedBy: null,
      said: ['I got a notice about my pay', 'It is dated May 3'],
    })!;
    expect(note).toContain('"I got a notice about my pay"');
    expect(note.indexOf('notice about my pay')).toBeLessThan(note.indexOf('dated May 3'));
  });

  it('never matches the urgent-concern detector, and refuses to build a note that would', () => {
    const note = buildContinuityNote({ pageName: 'Dashboard', draftOpen: true, endedBy: 'hidden', said: ['hello'] })!;
    expect(detectUrgentConcern(note)).toBeNull();
    expect(buildContinuityNote({ pageName: 'My husband hits me', draftOpen: false, endedBy: null, said: [] })).toBeNull();
  });

  it('stays short', () => {
    const long = 'word '.repeat(200);
    const note = buildContinuityNote({ pageName: 'Dashboard', draftOpen: false, endedBy: null, said: [long, long, long] })!;
    expect(note.length).toBeLessThanOrEqual(1000);
  });
});

describe('pickRecentUserWords', () => {
  it('takes the last three of the person\'s own captions, never Myra\'s', () => {
    const words = pickRecentUserWords([
      user('1', 'one'),
      myra('2', 'Myra reply'),
      user('3', 'two'),
      user('4', 'three'),
      user('5', 'four'),
    ]);
    expect(words).toEqual(['two', 'three', 'four']);
  });

  it('drops anything the urgent detector matches, and an earlier note echoed back', () => {
    const words = pickRecentUserWords([
      user('1', 'My husband hits me'),
      user('2', `${CONTINUITY_NOTE_PREFIX} they were on the dashboard`),
      user('3', 'I need to answer a letter'),
    ]);
    expect(words).toEqual(['I need to answer a letter']);
  });
});
