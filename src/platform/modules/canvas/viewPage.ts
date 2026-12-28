// The page a view on a canvas is laid out at. The app lays the live view out at it, and the build pictures the view at it
// (type.ts `shows`), so a picture and the live view are the same page. Pure, and shared by both.

/** The frame's title bar and its 1px edges, in canvas units. */
export const HEADER_HEIGHT = 36;
export const BORDER = 2;

type ViewElement = {
  type?: unknown;
  link?: unknown;
  width?: unknown;
  height?: unknown;
  isDeleted?: unknown;
  customData?: Record<string, unknown>;
};

/** The page's width and height in CSS pixels, or null for an element that isn't a view at a screen width. */
export function viewPage(element: ViewElement): { width: number; height: number } | null {
  const viewport = element.customData?.viewport;
  const { width, height } = element;
  if (typeof viewport !== 'number' || typeof width !== 'number' || typeof height !== 'number') return null;
  const [w, h] = [width - BORDER, height - HEADER_HEIGHT - BORDER];
  return w > 0 && h > 0 ? { width: viewport, height: Math.round((h * viewport) / w) } : null;
}

/** The window a view shown whole opens in, and so the least of its page a canvas shows: one screen. */
export const SCREEN_HEIGHT = 900;

/** Every view in a canvas file, with the page it's laid out at (FileTypeSpec.shows). A whole one (pageFit.ts) is as tall
 * as its page, whatever height the file has for it. */
export function viewsIn(source: string): { reference: string; width: number; height: number; whole?: boolean }[] {
  let elements: unknown;
  try {
    elements = (JSON.parse(source) as { elements?: unknown }).elements;
  } catch {
    return []; // `check` reports a file that isn't JSON.
  }
  return (Array.isArray(elements) ? (elements as ViewElement[]) : []).flatMap(el => {
    const page = el?.type === 'embeddable' && !el.isDeleted && typeof el.link === 'string' ? viewPage(el) : null;
    if (!page) return [];
    const whole = el.customData?.fit === 'page' && { height: SCREEN_HEIGHT, whole: true };
    return [{ reference: el.link as string, ...page, ...whole }];
  });
}
