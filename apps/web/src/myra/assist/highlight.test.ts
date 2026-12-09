import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_NAVIGATION_EVENT } from '../../shell/appNavigation';
import { createHighlightController, type HighlightController } from './highlight';

let controller: HighlightController;
let reduced = false;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML =
    '<button id="a" data-myra-control="nav.home">Home</button><button id="b" data-myra-control="nav.privacy">Privacy</button><input id="field" />';
  reduced = false;
  controller = createHighlightController({ reducedMotion: () => reduced });
});

afterEach(() => {
  controller.dispose();
  vi.useRealTimers();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

const a = () => document.getElementById('a')!;
const b = () => document.getElementById('b')!;

describe('the pointing outline', () => {
  it('marks the control and says which one, then removes both on clear', () => {
    controller.point(a(), 'nav.home');
    expect(a()).toHaveAttribute('data-myra-pointing');
    expect(controller.current()).toEqual({ id: 'nav.home' });
    controller.clear();
    expect(a()).not.toHaveAttribute('data-myra-pointing');
    expect(controller.current()).toBeNull();
  });

  it('moves the outline when Myra points somewhere else', () => {
    controller.point(a(), 'nav.home');
    controller.point(b(), 'nav.privacy');
    expect(a()).not.toHaveAttribute('data-myra-pointing');
    expect(b()).toHaveAttribute('data-myra-pointing');
    expect(controller.current()).toEqual({ id: 'nav.privacy' });
  });

  it('clears itself after about six seconds', () => {
    controller.point(a(), 'nav.home');
    vi.advanceTimersByTime(5_900);
    expect(controller.current()).not.toBeNull();
    vi.advanceTimersByTime(200);
    expect(controller.current()).toBeNull();
    expect(a()).not.toHaveAttribute('data-myra-pointing');
  });

  it('restarts the six seconds when it points again', () => {
    controller.point(a(), 'nav.home');
    vi.advanceTimersByTime(4_000);
    controller.point(b(), 'nav.privacy');
    vi.advanceTimersByTime(4_000);
    expect(controller.current()).toEqual({ id: 'nav.privacy' });
  });

  it('clears on Escape without taking the key from anyone else', () => {
    controller.point(a(), 'nav.home');
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(controller.current()).toBeNull();
    expect(event.defaultPrevented).toBe(false);
  });

  it('ignores other keys', () => {
    controller.point(a(), 'nav.home');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(controller.current()).not.toBeNull();
  });

  it('clears when the shell reports a page change', () => {
    controller.point(a(), 'nav.home');
    window.dispatchEvent(new Event(APP_NAVIGATION_EVENT));
    expect(controller.current()).toBeNull();
  });

  it('clears on back and forward', () => {
    controller.point(a(), 'nav.home');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(controller.current()).toBeNull();
  });

  it('clears when the address changes in place, as a dashboard view change does', () => {
    controller.point(a(), 'nav.home');
    window.history.pushState(null, '', '/dashboard/privacy');
    vi.advanceTimersByTime(600);
    expect(controller.current()).toBeNull();
  });

  it('uses a still outline when the person prefers reduced motion, and a pulse otherwise', () => {
    controller.point(a(), 'nav.home');
    expect(a().getAttribute('data-myra-pointing')).toBe('pulse');
    reduced = true;
    controller.point(b(), 'nav.privacy');
    expect(b().getAttribute('data-myra-pointing')).toBe('still');
  });

  it('never moves focus or changes tab order', () => {
    const field = document.getElementById('field')!;
    field.focus();
    controller.point(a(), 'nav.home');
    expect(document.activeElement).toBe(field);
    expect(a()).not.toHaveAttribute('tabindex');
    expect(b()).not.toHaveAttribute('tabindex');
  });

  it('scrolls the control into view, gently, or at once with reduced motion', () => {
    const scroll = vi.fn();
    a().scrollIntoView = scroll;
    b().scrollIntoView = scroll;
    controller.point(a(), 'nav.home');
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center', behavior: 'smooth' });
    reduced = true;
    controller.point(b(), 'nav.privacy');
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center', behavior: 'auto' });
  });

  it('copes with a browser that cannot scroll an element into view', () => {
    expect(() => controller.point(a(), 'nav.home')).not.toThrow();
  });

  it('tells watchers when it starts and stops, and not after they unsubscribe', () => {
    const seen = vi.fn();
    const stop = controller.subscribe(seen);
    controller.point(a(), 'nav.home');
    controller.clear();
    stop();
    controller.point(b(), 'nav.privacy');
    expect(seen.mock.calls.map(([pointing]) => pointing)).toEqual([{ id: 'nav.home' }, null]);
  });

  it('removes its outline when disposed and points at nothing afterwards', () => {
    controller.point(a(), 'nav.home');
    controller.dispose();
    expect(a()).not.toHaveAttribute('data-myra-pointing');
    controller.point(b(), 'nav.privacy');
    expect(b()).not.toHaveAttribute('data-myra-pointing');
    expect(controller.current()).toBeNull();
  });
});
