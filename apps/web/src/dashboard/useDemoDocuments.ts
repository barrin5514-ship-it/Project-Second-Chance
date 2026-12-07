import { useEffect, useState } from 'react';
import { subscribeSessionChange } from '../session/sessionSignal';
import type { DemoDocumentSource, OpenedDemoDocument } from './demoDocuments';

/**
 * The signed-in account's fictional documents and the one that is open. Both are
 * dropped the moment the sign-in changes, then asked for again.
 */
export function useDemoDocuments(enabled: boolean, load: () => Promise<DemoDocumentSource | null>) {
  const [source, setSource] = useState<DemoDocumentSource | null>(null);
  const [opened, setOpened] = useState<OpenedDemoDocument | null>(null);
  const [signIn, setSignIn] = useState(0);

  useEffect(
    () =>
      subscribeSessionChange(() => {
        setSource(null);
        setOpened(null);
        setSignIn((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    load().then(
      (found) => current && setSource(found),
      () => current && setSource(null),
    );
    return () => {
      current = false;
    };
    // `load` is a stable dependency of the screen, not a reason to ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, signIn]);

  return { source, opened, setOpened };
}
