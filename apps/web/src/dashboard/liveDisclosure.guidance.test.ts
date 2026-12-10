/** The privacy wording must say what guidance actually sends to the live avatar (MA-04). */
import { describe, expect, it } from 'vitest';

import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';

describe.each([
  ['English', en, /which page is open/i, /whether an action worked/i, /practice case/i, /not case-aware/i],
  ['Spanish', es, /qué página está abierta/i, /si una acción funcionó/i, /caso de práctica/i, /no conoce su caso/i],
] as const)('%s live avatar disclosure', (_name, messages, page, result, practice, outdated) => {
  const all = JSON.stringify(messages.privacy) + JSON.stringify(messages.live);

  it('says what turning on guidance sends', () => {
    const sent = messages.privacy.receives.join(' ');
    expect(sent).toMatch(page);
    expect(sent).toMatch(result);
    expect(sent).toMatch(practice);
  });

  it('no longer says the avatar knows nothing about the app', () => {
    expect(all).not.toMatch(outdated);
  });
});
