import { useEffect, useState } from 'react';
import urls from 'virtual:studio-system-styles';

// A published studio keeps each prototype system's styles in a stylesheet of its own (vite-css-plugin.js), so Home
// doesn't wait for systems it isn't showing. What draws in a system loads them first: a view with its code (loadView),
// the Systems pages in their route loaders. ThemeScope covers anything else.
const loading = new Map<string, Promise<void>>();
const ready = new Set<string>();

/** Loads a system's styles, by its theme class. Resolves at once when the page already has them. */
export function loadSystemStyles(themeClass: string): Promise<void> {
  const href = urls[themeClass];
  if (!href || ready.has(themeClass)) return Promise.resolve();
  const started = loading.get(themeClass);
  if (started) return started;
  const request = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => {
      ready.add(themeClass);
      resolve();
    };
    link.onerror = () => {
      link.remove();
      loading.delete(themeClass);
      const error = new Error(`Unable to load the styles at ${href}`);
      // As Vite reports a missing file of its own, so a page from before a deploy recovers the same way.
      window.dispatchEvent(Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: error }));
      reject(error);
    };
    // Before the page's own styles, where these rules would be in one stylesheet, so every tie still goes the same way.
    document.head.insertBefore(link, document.head.querySelector('link[rel="stylesheet"]'));
  });
  loading.set(themeClass, request);
  return request;
}

/** Whether a system's styles are here, loading them if not. True after a failure too, so content is never lost to it. */
export function useSystemStyles(themeClass: string): boolean {
  const [settled, setSettled] = useState<string>();
  const here = !urls[themeClass] || ready.has(themeClass);
  useEffect(() => {
    if (here) return;
    let live = true;
    const settle = () => live && setSettled(themeClass);
    void loadSystemStyles(themeClass).then(settle, settle);
    return () => {
      live = false;
    };
  }, [themeClass, here]);
  return here || settled === themeClass;
}
