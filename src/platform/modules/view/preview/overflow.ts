/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// A page that still grows with its window after this many looks has no height of its own.
const MOST_LOOKS = 5;

/** The next window to look at a page in, to show it whole: `more` is what the last one, `height` tall, left out, on the
 * `look`th try. Parts of a page may grow with its window, so it takes a few. A page that keeps growing is shown as one
 * `screen`, and one taller than `most` as its top. `done` says there's no more to look at. */
export function nextWindow(at: { look: number; height: number; more: number; screen: number; most: number }) {
  const { look, height, more, screen, most } = at;
  if (more <= 1) return { height, done: true };
  if (look >= MOST_LOOKS || (height + more > most && look > 1 && more > screen)) return { height: screen, done: true };
  return height + more >= most ? { height: most, done: true } : { height: height + more, done: false };
}

/** How far the page in a window scrolls: the document, or an element as wide as the window that reaches its bottom. A panel
 * that scrolls beside others isn't the page, so an app's screen stays a screen. A host that shows a page whole makes its
 * frame this much taller. It uses nothing outside itself, so a browser taking the page's picture can run it there too
 * (src/platform/node/lib/cover-pictures.ts). */
export function pageOverflow(): number {
  const root = document.scrollingElement;
  let most = 0;
  for (const el of [root, ...document.querySelectorAll('body *')]) {
    if (!el) continue;
    const more = el.scrollHeight - el.clientHeight;
    if (more <= most || more <= 1) continue;
    if (el !== root) {
      const box = el.getBoundingClientRect();
      if (box.width < innerWidth * 0.9 || box.bottom < innerHeight - 1) continue;
      if (!/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
    }
    most = more;
  }
  return most;
}
