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

// PRIVACY-01: everything the app tells the live avatar, whether or not guidance is on.
describe.each([
  ['English', en, [/confirmed or declined/i, /report/i, /corrected/i, /note/i, /last few messages/i], /if you turn on guidance, it is told which page is open, whether/i],
  ['Spanish', es, [/confirmó o rechazó/i, /informe/i, /corrigió/i, /nota/i, /últimos mensajes/i], /si activa la guía, se le informa qué página está abierta, si/i],
] as const)('%s inventory of what is sent', (_name, messages, wanted, resultsOnlyWithGuidance) => {
  it('lists action results, case status and the continuation note', () => {
    const sent = messages.privacy.receives.join(' ');
    for (const rule of wanted) expect(sent).toMatch(rule);
  });

  it('does not make action results sound dependent on guidance', () => {
    expect(JSON.stringify(messages.live)).not.toMatch(resultsOnlyWithGuidance);
    expect(messages.live.detailsItems.at(-1)).toMatch(wanted[0]);
  });
});
