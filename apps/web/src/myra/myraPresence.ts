/**
 * Marks the document while the page is hidden, so the idle presence stylesheet
 * (myraIdle.css) can pause its animation. Event driven only: it starts no timer
 * or animation frame and makes no request. Returns a function that stops
 * listening and removes the mark.
 */
const ATTRIBUTE = 'data-psc-page-hidden';

export function watchPageVisibility(): () => void {
  const apply = (): void => {
    if (document.visibilityState === 'hidden') document.documentElement.setAttribute(ATTRIBUTE, '');
    else document.documentElement.removeAttribute(ATTRIBUTE);
  };
  apply();
  document.addEventListener('visibilitychange', apply);
  return () => {
    document.removeEventListener('visibilitychange', apply);
    document.documentElement.removeAttribute(ATTRIBUTE);
  };
}
