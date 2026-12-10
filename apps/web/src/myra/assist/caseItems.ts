/**
 * Case Review ids (an event or a concern) are named by the app's own case
 * data. Myra may send one back, but only as text to look for: it is never used
 * to build a selector, and an id that is not exactly what the page carries is
 * simply not found. The shape check below only keeps odd text out early.
 */
export const CASE_ITEM_ID = /^[A-Za-z0-9_.-]{1,64}$/;

export function isCaseItemId(value: unknown): value is string {
  return typeof value === 'string' && CASE_ITEM_ID.test(value);
}
