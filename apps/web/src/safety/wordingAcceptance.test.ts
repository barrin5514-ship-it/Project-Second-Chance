/**
 * The owner's pass mark for how the app reads words (decision of 2026-12-08).
 * The list itself is docs/planning/WORDING-ACCEPTANCE-LIST.md.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { detectResourceTopics, mentionsHome } from '../myra/myraResourceRequest';
import { detectUrgentConcern } from './detectUrgentConcern';

const list = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../../../docs/planning/WORDING-ACCEPTANCE-LIST.md'),
  'utf8',
);

function lines(heading: string): string[] {
  const section = list.split(/^## /m).find((part) => part.split(/\r?\n/)[0] === heading);
  if (section === undefined) throw new Error(`No section "${heading}"`);
  return section
    .split(/\r?\n/)
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim());
}

describe('the wording acceptance list', () => {
  it.each(lines('Opens urgent help'))('opens urgent help: %s', (words) => {
    expect(detectUrgentConcern(words)).not.toBeNull();
  });

  it.each(lines('Does not open urgent help'))('does not open urgent help: %s', (words) => {
    expect(detectUrgentConcern(words)).toBeNull();
  });

  it.each(lines('Shows links'))('%s', (line) => {
    const [words, topics] = line.split(' => ');
    expect(detectResourceTopics(words!)).toEqual(topics!.split(', '));
  });

  it.each(lines('Shows no links'))('shows no links: %s', (words) => {
    expect(detectResourceTopics(words)).toEqual([]);
  });

  it.each(lines('Shows housing links with urgent help'))('shows housing links with urgent help: %s', (words) => {
    expect(detectUrgentConcern(words)).not.toBeNull();
    expect(mentionsHome(words)).toBe(true);
  });
});
