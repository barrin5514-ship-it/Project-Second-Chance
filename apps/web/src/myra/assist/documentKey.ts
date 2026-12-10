/**
 * Names the document on screen: the page, the kind of document and, where the page says so, which opened
 * document. A proposal made on one document must never be confirmed onto another. Read from the page only;
 * it is never sent to the provider.
 */
export function documentKey(doc: Document, pathname: string): string {
  const marker = doc.querySelector('[data-myra-control="docs.opened-type"]');
  return [pathname, marker?.getAttribute('data-myra-state') ?? '', marker?.getAttribute('data-myra-doc') ?? ''].join('|');
}
