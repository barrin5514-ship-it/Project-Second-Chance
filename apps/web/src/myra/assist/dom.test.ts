import { afterEach, describe, expect, it } from 'vitest';
import { findControl, isVisible, pageHeading, waitUntil } from './dom';

afterEach(() => {
  document.body.innerHTML = '';
});

const html = (markup: string): void => {
  document.body.innerHTML = markup;
};

describe('seeing what is on the page', () => {
  it('finds a control by its registered id and never by a selector', () => {
    html('<button data-myra-control="nav.home">Home</button><button id="x" class="y">Other</button>');
    const found = findControl(document, 'nav.home');
    expect(found.kind).toBe('found');
    expect(found.kind === 'found' && found.element.textContent).toBe('Home');
    expect(findControl(document, '#x').kind).toBe('missing');
    expect(findControl(document, 'button').kind).toBe('missing');
    expect(findControl(document, '"],[id]').kind).toBe('missing');
  });

  it('reports a control that is absent, hidden or present more than once', () => {
    html('<button data-myra-control="nav.home" hidden>Home</button>');
    expect(findControl(document, 'nav.home').kind).toBe('hidden');
    expect(findControl(document, 'nav.privacy').kind).toBe('missing');
    html('<button data-myra-control="nav.home">A</button><button data-myra-control="nav.home">B</button>');
    expect(findControl(document, 'nav.home').kind).toBe('ambiguous');
  });

  it('treats a hidden copy as absent when one visible copy remains', () => {
    html('<button data-myra-control="nav.home" hidden>A</button><button data-myra-control="nav.home">B</button>');
    const found = findControl(document, 'nav.home');
    expect(found.kind === 'found' && found.element.textContent).toBe('B');
  });

  it.each([
    ['<div hidden><button>x</button></div>', false],
    ['<div style="display:none"><button>x</button></div>', false],
    ['<div style="visibility:hidden"><button>x</button></div>', false],
    ['<div aria-hidden="true"><button>x</button></div>', false],
    ['<details><summary>s</summary><button>x</button></details>', true],
    ['<div><button>x</button></div>', true],
    ['<details><button>x</button></details>', false],
    ['<details open><button>x</button></details>', true],
  ])('visibility of %s is %s', (markup, visible) => {
    html(markup);
    const target = document.querySelector(markup.includes('<summary>') ? 'summary' : 'button')!;
    expect(isVisible(target)).toBe(visible);
  });

  it('finds the page heading but not the loading placeholder', () => {
    html('<main data-page-loading><h1>Loading</h1></main>');
    expect(pageHeading(document)).toBeNull();
    html('<main data-page-loading><h1>Loading</h1></main><main><h1>Action plan</h1></main>');
    expect(pageHeading(document)?.textContent).toBe('Action plan');
  });

  it('waits until a condition holds, and gives up at the timeout', async () => {
    let ready = false;
    setTimeout(() => {
      ready = true;
    }, 40);
    await expect(waitUntil(() => ready, 1000, 10)).resolves.toBe(true);
    await expect(waitUntil(() => false, 60, 10)).resolves.toBe(false);
  });
});
