// A picture on a canvas is a file beside it, in the same prototype, and never part of the canvas file. Excalidraw names
// each image's bytes with a `fileId`; here that is the picture's path from the canvas ("./images/wall.webp"), so
// a canvas, a view and a document can all show one file. Pure, and shared by the app, the build and the command line.

/** What a picture can be. SVG isn't here: Excalidraw needs one's text, where these only need an address. */
const PICTURE = /^\.{1,2}\/.+\.(png|jpe?g|webp|gif|avif)$/i;

type ImageElement = { type?: unknown; fileId?: unknown; isDeleted?: unknown };

/** The path of the picture an element shows, from the canvas's own folder. Null for one with its bytes pasted in. */
export function pictureOf(element: ImageElement): string | null {
  return element.type === 'image' && typeof element.fileId === 'string' && PICTURE.test(element.fileId)
    ? element.fileId
    : null;
}

export const isPicturePath = (value: unknown): value is string => typeof value === 'string' && PICTURE.test(value);

/** The path from a canvas to a picture, given where each is in their prototype. */
export function pictureFrom(canvas: string, picture: string): string {
  const from = canvas.split('/').slice(0, -1);
  const to = picture.split('/');
  while (from.length && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  return `${from.length ? '../'.repeat(from.length) : './'}${to.join('/')}`;
}

/** A picture's path as a relative address: a name can hold a space or a #. */
export const pictureAddress = (picture: string) => picture.split('/').map(encodeURIComponent).join('/');

/** Every picture in a canvas file, once each. */
export function picturesIn(source: string): string[] {
  const { elements } = JSON.parse(source) as { elements?: ImageElement[] };
  const paths = (Array.isArray(elements) ? elements : []).filter(el => !el.isDeleted).map(pictureOf);
  return [...new Set(paths.filter(path => path !== null))].sort();
}
