// Whether the page shows the studio's own search in place (Home's search field), so the bars (MainNav.tsx) don't offer
// a second way to the same search beside it. A page says so by calling useOwnSearch while it's shown; the rail keeps its
// search button wherever it is, since its column is the same on every page.
import { useLayoutEffect, useSyncExternalStore } from 'react';

let shown = 0;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Call in a page that shows the studio's search in place. Before paint, so the bar never shows its button first. */
export function useOwnSearch() {
  useLayoutEffect(() => {
    shown++;
    changed();
    return () => {
      shown--;
      changed();
    };
  }, []);
}

/** Whether the page shows the studio's search itself. */
export const usePageHasSearch = () =>
  useSyncExternalStore(
    subscribe,
    () => shown > 0,
    () => false,
  );
