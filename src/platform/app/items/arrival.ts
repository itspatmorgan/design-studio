// How a picture on a card arrives, the same on every index: its box is there from the start, and it fades in over the box
// once it's whole, so nothing pops, fills in from the top or shows half drawn. One already seen since the app opened is
// simply there, so going back to an index doesn't play it all again. What's drawn live (LivePreview, ItemCover's live
// cover, a system's cover) waits the same way for the pictures and type in it.
import { useCallback, useEffect, useState, type RefObject } from 'react';

const FADE = 'transition-opacity duration-300 ease-out motion-reduce:transition-none';
/** The classes of something that fades in once it has arrived. */
export const arrivalClass = (arrived: boolean) => `${FADE} ${arrived ? 'opacity-100' : 'opacity-0'}`;

/** The longest something waits for the pictures and type in it. */
const WAIT = 1500;

const seen = new Set<string>();

/** Whether the thing `key` names has arrived, and how to say that it has. It must be keyed by `key` where that can change. */
export function useArrival(key: string) {
  const [arrived, setArrived] = useState(() => seen.has(key));
  const arrive = useCallback(() => {
    seen.add(key);
    setArrived(true);
  }, [key]);
  return [arrived, arrive] as const;
}

/** Resolves once the pictures and type showing in `root` can be painted, or after WAIT. One that fails holds nothing up. */
export function whole(root: Element | Document) {
  const page = root instanceof Element ? root.ownerDocument : root;
  const { innerHeight = 0, innerWidth = 0 } = page.defaultView ?? {};
  const showing = [...root.querySelectorAll('img')].filter(img => {
    const box = img.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth;
  });
  return Promise.race([
    Promise.all([page.fonts.ready, ...showing.map(img => img.decode().catch(() => undefined))]),
    new Promise(resolve => setTimeout(resolve, WAIT)),
  ]);
}

// A preview has drawn once it reports ready (the same signal Canvas waits on). One that failed never does.
const READY = '[data-preview-state="ready"], [data-artifact-phase="ready"]';
const FAILED = '[data-preview-state="error"], [data-artifact-phase="error"], [role="alert"]';
const SETTLED_ATTRIBUTES = ['data-preview-state', 'data-artifact-phase', 'role'];

/** Whether the live preview inside `frame` has drawn, pictures and all, since `live` last put one there. One that failed
 * hasn't, so a card keeps what's under it; `errors` counts it as drawn, where someone is there to read what went wrong. */
export function useDrawn(frame: RefObject<HTMLElement | null>, live: boolean, { errors = false } = {}) {
  const [drawn, setDrawn] = useState(false);
  // A preview taken away and put back starts again from nothing, so it's waited for again.
  if (!live && drawn) setDrawn(false);
  useEffect(() => {
    const el = frame.current;
    if (!live || drawn || !el) return;
    const settled = () => Boolean(el.querySelector(errors ? `${READY}, ${FAILED}` : READY));
    let started = false;
    let cancelled = false;
    // A view that reports ready often still has work to finish (its first drawing), on the page's own thread since its frame
    // is same-origin. The fade waits for the page to be idle, so it isn't held up partway through.
    let idle: number | ReturnType<typeof setTimeout> = 0;
    const show = async () => {
      if (started) return;
      started = true;
      const page = pageIn(el);
      if (page) await whole(page);
      if (cancelled) return;
      // Safari has no idle callback; a short wait stands in for it.
      idle =
        'requestIdleCallback' in window
          ? requestIdleCallback(() => setDrawn(true), { timeout: 600 })
          : setTimeout(() => setDrawn(true), 120);
    };
    const watch = new MutationObserver(() => settled() && void show());
    if (settled()) void show();
    else watch.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: SETTLED_ATTRIBUTES });
    return () => {
      cancelled = true;
      watch.disconnect();
      if ('cancelIdleCallback' in window) cancelIdleCallback(idle as number);
      else clearTimeout(idle);
    };
  }, [frame, live, drawn, errors]);
  return drawn;
}

// The page drawn in the preview's frame, unless it's served from elsewhere, which can't be looked into.
function pageIn(el: HTMLElement) {
  try {
    return el.querySelector('iframe')?.contentDocument ?? null;
  } catch {
    return null;
  }
}
