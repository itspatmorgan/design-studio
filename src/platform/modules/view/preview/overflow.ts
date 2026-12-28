/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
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
