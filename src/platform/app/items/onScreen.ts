// What something drawn live on a card needs to know: its box's size, and whether it's near the screen.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Whether an element is near the screen, so a long index draws only what someone can see. With `release`, it lets go
 * again once the element is well off the screen, so the index keeps only a screenful or two alive at once. */
export function useNear(ref: RefObject<HTMLElement | null>, { release = false } = {}) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || (near && !release)) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry && setNear(was => (release ? entry.isIntersecting : was || entry.isIntersecting)),
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, near, release]);
  return near;
}
