// What something drawn live on a page needs to know: its box's size, whether it's near the screen, and whether there's a
// pointer.
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';

// A ref that also re-renders when its element attaches, so what measures or watches it starts whenever that happens:
// at mount, or later, inside a wrapper that draws its children after its first pass (a menu's trigger). Pass it as `ref`.
export type ElementRef<T> = ((el: T | null) => void) & { current: T | null };
function useElementRef<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [ref] = useState(() => {
    const attach = ((el: T | null) => {
      attach.current = el;
      setNode(el);
    }) as ElementRef<T>;
    attach.current = null;
    return attach;
  });
  return [ref, node] as const;
}

export function useSize<T extends HTMLElement>() {
  const [ref, node] = useElementRef<T>();
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = node;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [node]);
  return [ref, size] as const;
}

// Whether an element is near the screen, so a long page mounts only the live previews someone can see. With `release`,
// it lets go again once the element is well off screen, so a long index keeps only a screenful or two alive at once.
export function useNear<T extends HTMLElement>(ref: { current: T | null }, { release = false } = {}) {
  const [near, setNear] = useState(false);
  // The element itself, read as the component renders, so the watch starts once it has attached (useSize's ref
  // re-renders when it does).
  const node = ref.current;
  useEffect(() => {
    const el = node;
    if (!el || (near && !release)) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry && setNear(near => (release ? entry.isIntersecting : near || entry.isIntersecting)),
      { rootMargin: release ? '200px' : '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [node, near, release]);
  return near;
}

// Whether there's a pointer that can rest on things, as a mouse does and a finger doesn't.
const HOVER = '(hover: hover)';
export const useHover = () =>
  useSyncExternalStore(
    changed => {
      const query = window.matchMedia(HOVER);
      query.addEventListener('change', changed);
      return () => query.removeEventListener('change', changed);
    },
    () => window.matchMedia(HOVER).matches,
    () => true,
  );
