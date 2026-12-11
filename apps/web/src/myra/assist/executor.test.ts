import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_SECTIONS, type LiveSection } from '../liveJourneyActions';
import { createAssistExecutor, type AssistEnv, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';

let highlight: HighlightController;
let executor: AssistExecutor;
let navigated: LiveSection[];
let navigateImpl: (section: LiveSection) => boolean;
let language: 'en' | 'es';

const setPage = (path: string, heading: string, body = ''): void => {
  window.history.pushState(null, '', path);
  document.body.innerHTML = `<main><h1>${heading}</h1>${body}</main>`;
};

/** A stand-in for the shell: it changes the address and the page, as the real one does. */
const goesTo = (delayMs: number, heading: (section: LiveSection) => string = (s) => LIVE_SECTIONS[s]!.label): void => {
  navigateImpl = (section) => {
    navigated.push(section);
    setTimeout(() => setPage(LIVE_SECTIONS[section]!.path, heading(section)), delayMs);
    return true;
  };
};

beforeEach(() => {
  navigated = [];
  language = 'en';
  navigateImpl = () => false;
  highlight = createHighlightController({ reducedMotion: () => false });
  const env: AssistEnv = {
    doc: document,
    pathname: () => window.location.pathname,
    navigate: (section) => navigateImpl(section),
    language: () => language,
    highlight,
    timeoutMs: 300,
    pollMs: 10,
  };
  executor = createAssistExecutor(env);
  setPage('/dashboard', 'Welcome back');
});

afterEach(() => {
  highlight.dispose();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

const GRANTED = { granted: true, confirmed: false } as const;
const OFF = { granted: false, confirmed: false } as const;
const CONFIRMED = { granted: false, confirmed: true } as const;

describe('navigating', () => {
  it('reports done only after the address changed and the new page drew its heading', async () => {
    goesTo(60);
    const result = await executor.run({ kind: 'navigate', section: 'action_plan' }, GRANTED);
    expect(result).toMatchObject({ status: 'done', action: 'navigate_to_section', verifiedBy: 'route-and-page' });
    expect(result.detail).toContain('Action plan');
    expect(window.location.pathname).toBe('/dashboard/action-plan');
    expect(navigated).toEqual(['action_plan']);
  });

  it('asks first, and does nothing, when assistance is off', async () => {
    goesTo(0);
    const result = await executor.run({ kind: 'navigate', section: 'action_plan' }, OFF);
    expect(result).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
    expect(navigated).toEqual([]);
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('carries out a section the person confirmed even when assistance is off', async () => {
    goesTo(0);
    const result = await executor.run({ kind: 'navigate', section: 'privacy' }, CONFIRMED);
    expect(result.status).toBe('done');
  });

  it.each(['external_url', '', '__proto__', 'account', 7, null])('rejects the unlisted section %j and touches nothing', async (section) => {
    goesTo(0);
    const result = await executor.run({ kind: 'navigate', section }, GRANTED);
    expect(result).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
    expect(navigated).toEqual([]);
  });

  it('fails when the address never changes', async () => {
    navigateImpl = () => true;
    const result = await executor.run({ kind: 'navigate', section: 'action_plan' }, GRANTED);
    expect(result).toMatchObject({ status: 'failed', verifiedBy: 'none' });
    expect(result.detail).toMatch(/could not confirm/i);
  });

  it('fails when the address changed but the page is still loading', async () => {
    navigateImpl = (section) => {
      window.history.pushState(null, '', LIVE_SECTIONS[section]!.path);
      document.body.innerHTML = '<main data-page-loading><h1>Loading</h1></main>';
      return true;
    };
    expect((await executor.run({ kind: 'navigate', section: 'action_plan' }, GRANTED)).status).toBe('failed');
  });

  it('fails when the address changed but the old page is still showing', async () => {
    navigateImpl = (section) => {
      window.history.pushState(null, '', LIVE_SECTIONS[section]!.path);
      return true;
    };
    expect((await executor.run({ kind: 'navigate', section: 'action_plan' }, GRANTED)).status).toBe('failed');
  });

  it('fails when nothing accepted the request', async () => {
    navigateImpl = () => false;
    const result = await executor.run({ kind: 'navigate', section: 'privacy' }, GRANTED);
    expect(result).toMatchObject({ status: 'failed' });
    expect(result.detail).toMatch(/not changed|nothing changed/i);
  });

  it('says so, and does not navigate again, when the page is already open', async () => {
    goesTo(0);
    setPage('/dashboard/privacy', 'Privacy and your data');
    const result = await executor.run({ kind: 'navigate', section: 'privacy' }, GRANTED);
    expect(result.status).toBe('done');
    expect(result.detail).toMatch(/already open/i);
    expect(navigated).toEqual([]);
  });

  it('accepts a page whose heading is replaced in place, as a dashboard view change does', async () => {
    navigateImpl = (section) => {
      setTimeout(() => {
        window.history.pushState(null, '', LIVE_SECTIONS[section]!.path);
        document.querySelector('h1')!.textContent = 'Your action plan';
      }, 30);
      return true;
    };
    expect((await executor.run({ kind: 'navigate', section: 'action_plan' }, GRANTED)).status).toBe('done');
  });
});

describe('checking a navigation the person confirmed', () => {
  it('reads back a page change made after the check was set up', async () => {
    const finish = executor.expectNavigation('privacy');
    setTimeout(() => setPage('/dashboard/privacy', 'Privacy and your data'), 40);
    expect(await finish()).toMatchObject({ status: 'done', verifiedBy: 'route-and-page' });
  });

  it('fails when the page never changes', async () => {
    const finish = executor.expectNavigation('privacy');
    expect(await finish()).toMatchObject({ status: 'failed', verifiedBy: 'none' });
  });

  it('is done at once when the page was already open', async () => {
    setPage('/dashboard/privacy', 'Privacy and your data');
    const result = await executor.expectNavigation('privacy')();
    expect(result.status).toBe('done');
    expect(result.detail).toMatch(/already open/i);
  });

  it('never calls the page change itself', async () => {
    goesTo(0);
    await executor.expectNavigation('privacy')();
    expect(navigated).toEqual([]);
  });
});

describe('pointing at a control', () => {
  beforeEach(() => {
    setPage('/dashboard', 'Welcome back', '<nav><a href="#" data-myra-control="nav.action-plan">Action plan</a></nav>');
  });

  it('reports done only once the control exists, is visible and has been outlined', async () => {
    const result = await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, GRANTED);
    expect(result).toMatchObject({ status: 'done', action: 'highlight_control', verifiedBy: 'element-highlighted' });
    expect(result.detail).toContain('Action plan in the menu');
    expect(highlight.current()).toEqual({ id: 'nav.action-plan' });
    expect(document.querySelector('[data-myra-control]')).toHaveAttribute('data-myra-pointing');
  });

  it('names the control in Spanish when the screen is in Spanish', async () => {
    language = 'es';
    const result = await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, GRANTED);
    expect(result.detail).toContain('Plan de acción en el menú');
  });

  it('asks first, and points at nothing, when assistance is off', async () => {
    const result = await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, OFF);
    expect(result.status).toBe('needs_confirmation');
    expect(highlight.current()).toBeNull();
  });

  it('points once the person has confirmed', async () => {
    expect((await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, CONFIRMED)).status).toBe('done');
  });

  it('fails, outlining nothing, when the control is not on this page', async () => {
    const result = await executor.run({ kind: 'highlight', control: 'nav.privacy' }, GRANTED);
    expect(result).toMatchObject({ status: 'failed', verifiedBy: 'none' });
    expect(result.detail).toMatch(/not on this page|can't see|cannot see/i);
    expect(highlight.current()).toBeNull();
  });

  it('fails when the control is in the page but out of sight', async () => {
    document.querySelector('nav')!.setAttribute('hidden', '');
    expect((await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, GRANTED)).status).toBe('failed');
  });

  it('opens the phone menu first when a section link is only out of sight inside it', async () => {
    const menu = document.querySelector('nav')!;
    menu.setAttribute('hidden', '');
    const open = () => menu.removeAttribute('hidden');
    window.addEventListener('psc:reveal-nav', open);
    try {
      const result = await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, GRANTED);
      expect(result).toMatchObject({ status: 'done' });
      expect(highlight.current()?.id).toBe('nav.action-plan');
    } finally {
      window.removeEventListener('psc:reveal-nav', open);
    }
  });

  it('fails rather than guess when the same control appears twice', async () => {
    document.body.insertAdjacentHTML('beforeend', '<a href="#" data-myra-control="nav.action-plan">Again</a>');
    const result = await executor.run({ kind: 'highlight', control: 'nav.action-plan' }, GRANTED);
    expect(result.status).toBe('failed');
    expect(highlight.current()).toBeNull();
  });

  it('fails when the control belongs to another page', async () => {
    setPage('/dashboard/privacy', 'Privacy', '<button data-myra-control="legal.topic.housing">x</button>');
    expect((await executor.run({ kind: 'highlight', control: 'legal.topic.housing' }, GRANTED)).status).toBe('failed');
  });

  it.each(['#x', 'button', 'nav.action-plan, button', 'privacy.clear-status', '', 5, undefined])(
    'rejects %j: not a control Myra may point at',
    async (control) => {
      document.body.insertAdjacentHTML('beforeend', '<button id="x" data-myra-control="privacy.clear-status">s</button>');
      const result = await executor.run({ kind: 'highlight', control }, GRANTED);
      expect(result.status).toBe('rejected');
      expect(highlight.current()).toBeNull();
    },
  );

  it('lets her point at a save button, which she cannot press', async () => {
    setPage('/dashboard/review', 'Document review', '<button type="submit" data-myra-control="review.save-correction">Save correction</button>');
    expect((await executor.run({ kind: 'highlight', control: 'review.save-correction' }, GRANTED)).status).toBe('done');
    const press = await executor.run({ kind: 'press', control: 'review.save-correction' }, GRANTED);
    expect(press.status).toBe('rejected');
  });
});

describe('pressing a control', () => {
  const topic = (extra = ''): string =>
    `<details><summary data-myra-control="legal.topic.housing" ${extra}>Housing</summary><p>Official pages</p></details>`;

  beforeEach(() => {
    setPage('/dashboard/legal-support', 'Legal Support Center', topic());
  });

  it('reports done only after reading back that the topic opened', async () => {
    const result = await executor.run({ kind: 'press', control: 'legal.topic.housing' }, GRANTED);
    expect(result).toMatchObject({ status: 'done', action: 'press_control', verifiedBy: 'control-state' });
    expect(document.querySelector('details')!.open).toBe(true);
    expect(result.detail).toMatch(/housing/i);
  });

  it('fails, and says nothing is confirmed, when pressing had no visible effect', async () => {
    document.querySelector('summary')!.addEventListener('click', (event) => event.preventDefault());
    const result = await executor.run({ kind: 'press', control: 'legal.topic.housing' }, GRANTED);
    expect(result).toMatchObject({ status: 'failed', verifiedBy: 'none' });
    expect(result.detail).toMatch(/could not confirm/i);
  });

  it('asks first, and presses nothing, when assistance is off', async () => {
    const click = vi.spyOn(HTMLElement.prototype, 'click');
    const result = await executor.run({ kind: 'press', control: 'legal.topic.housing' }, OFF);
    expect(result.status).toBe('needs_confirmation');
    expect(click).not.toHaveBeenCalled();
    expect(document.querySelector('details')!.open).toBe(false);
  });

  it('presses once the person confirmed', async () => {
    expect((await executor.run({ kind: 'press', control: 'legal.topic.housing' }, CONFIRMED)).status).toBe('done');
  });

  it('rejects a control that is not approved for pressing, without touching it', async () => {
    setPage('/dashboard', 'Welcome', '<a href="#" data-myra-control="nav.home">Home</a>');
    const click = vi.spyOn(HTMLElement.prototype, 'click');
    const result = await executor.run({ kind: 'press', control: 'nav.home' }, GRANTED);
    expect(result.status).toBe('rejected');
    expect(click).not.toHaveBeenCalled();
  });

  it('fails when the control is not on this page, and never presses a look-alike', async () => {
    setPage('/dashboard/privacy', 'Privacy', '<button id="decoy">Housing</button>');
    const click = vi.spyOn(HTMLElement.prototype, 'click');
    const result = await executor.run({ kind: 'press', control: 'legal.topic.housing' }, GRANTED);
    expect(result.status).toBe('failed');
    expect(click).not.toHaveBeenCalled();
  });

  it('fails for a disabled control and does not press it', async () => {
    setPage('/dashboard/privacy', 'Privacy', '<button disabled data-myra-control="privacy.clear-preview">Clear</button><p data-myra-control="privacy.clear-status" data-myra-state="idle"></p>');
    const click = vi.spyOn(HTMLElement.prototype, 'click');
    const result = await executor.run({ kind: 'press', control: 'privacy.clear-preview' }, CONFIRMED);
    expect(result.status).toBe('failed');
    expect(click).not.toHaveBeenCalled();
  });

  describe('a tier 1 control', () => {
    const clearPage = (): void =>
      setPage(
        '/dashboard/privacy',
        'Privacy',
        '<button data-myra-control="privacy.clear-preview">Clear</button><p data-myra-control="privacy.clear-status" data-myra-state="idle"></p>',
      );
    const wireClear = (works: boolean): void => {
      document.querySelector('button')!.addEventListener('click', () => {
        if (works) setTimeout(() => document.querySelector('p')!.setAttribute('data-myra-state', 'cleared'), 30);
      });
    };

    it('is never pressed by Myra alone, even with assistance on', async () => {
      clearPage();
      const press = vi.fn();
      document.querySelector('button')!.addEventListener('click', press);
      const result = await executor.run({ kind: 'press', control: 'privacy.clear-preview' }, GRANTED);
      expect(result).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
      expect(press).not.toHaveBeenCalled();
    });

    it('is pressed after the person confirms, and done only when the result is read back', async () => {
      clearPage();
      wireClear(true);
      const result = await executor.run({ kind: 'press', control: 'privacy.clear-preview' }, { granted: true, confirmed: true });
      expect(result).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    });

    it('fails when the confirmed press did not produce the read-back', async () => {
      clearPage();
      wireClear(false);
      const result = await executor.run({ kind: 'press', control: 'privacy.clear-preview' }, { granted: true, confirmed: true });
      expect(result.status).toBe('failed');
      expect(result.detail).toMatch(/could not confirm/i);
    });
  });

  it('reads back a document tab by whether it is now the current one', async () => {
    setPage(
      '/dashboard/employment-notice',
      'Employment notice',
      '<nav><a href="#" data-myra-control="docs.tab.review">Review</a></nav>',
    );
    const tab = document.querySelector('a')!;
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      setTimeout(() => tab.setAttribute('aria-current', 'page'), 20);
    });
    expect((await executor.run({ kind: 'press', control: 'docs.tab.review' }, GRANTED)).status).toBe('done');
  });
});

describe('reading the page', () => {
  it('lists the page and only the registered controls the person can see', async () => {
    setPage(
      '/dashboard/legal-support',
      'Legal Support Center',
      '<a data-myra-control="nav.home" href="#">Home</a><a data-myra-control="nav.privacy" href="#" hidden>P</a><button data-myra-control="legal.topic.housing">h</button><button data-myra-control="made.up">x</button><p>Private words about my case</p>',
    );
    const result = await executor.run({ kind: 'page-state' }, GRANTED);
    expect(result).toMatchObject({ status: 'done', action: 'get_page_state', verifiedBy: 'page-read' });
    const data = result.data as { section: string; heading: string; controls: { id: string; press: boolean }[] };
    expect(data.section).toBe('legal_support');
    expect(data.heading).toBe('Legal Support Center');
    expect(data.controls.map((control) => control.id).sort()).toEqual(['legal.topic.housing', 'nav.home']);
    expect(data.controls.find((control) => control.id === 'legal.topic.housing')!.press).toBe(true);
    expect(JSON.stringify(result)).not.toContain('Private words');
  });

  it('reads nothing when assistance is off', async () => {
    const result = await executor.run({ kind: 'page-state' }, OFF);
    expect(result).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
    expect(result.data).toBeUndefined();
  });

  it('says plainly when the page is one Myra cannot name', async () => {
    setPage('/account', 'Account');
    const result = await executor.run({ kind: 'page-state' }, GRANTED);
    expect((result.data as { section: unknown }).section).toBeNull();
  });
});
