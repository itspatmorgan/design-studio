// A prototype's cover: the file its card shows on the gallery (README of the prototypes module, "Covers").
// meta.json "cover" declares it, as one of:
//   "auto"            the first file in its navigation a card can show, such as a view; what a new prototype gets
//   "<permanent ID>"  a file someone picked ("Use as cover")
//   null              no cover: the card shows the module's icon
// A missing field also shows no cover, so a prototype made before covers is unchanged until someone sets one.
import type { FileTypeSpec } from './fileTypes.ts';
import { isResourceId } from './resourceIdentity.ts';

/** How a file type's files are pictured (FileTypeSpec.cover), by the type's ID: undefined for one a card can't show. */
export type CoverOf = (fileType: string) => FileTypeSpec['cover'];

type CoverSetting = 'auto' | string | null;

export const isCoverSetting = (value: unknown): value is CoverSetting =>
  value === null || (typeof value === 'string' && (value === 'auto' || isResourceId(value)));

/** The permanent ID of the file a cover setting shows, among a prototype's files in navigation order, or undefined. A
 * picked file that's gone falls back to "auto", so a card never breaks. */
export function resolveCover(
  setting: unknown,
  artifacts: readonly { studioId?: string; fileType: string }[],
  coverOf: CoverOf,
): string | undefined {
  if (setting === undefined || setting === null || !isCoverSetting(setting)) return undefined;
  const eligible = artifacts.filter(a => a.studioId && coverOf(a.fileType));
  if (setting !== 'auto') {
    const picked = eligible.find(a => a.studioId === setting);
    if (picked) return picked.studioId;
  }
  return eligible[0]?.studioId;
}

// Captured covers: an index card shows a picture of its cover, taken once and kept, instead of drawing the page live
// (src/platform/node/lib/covers.ts). A picture is a cache, not a file anyone keeps: it's named by a key, a fingerprint of
// what it's drawn from, so a card shows it only while nothing it was drawn from has changed, and falls back to drawing
// the page live until a new one is taken. Pictures are taken in both colour modes.

/** How pictures are taken. Changing any of it changes every key, so every cover is taken again. */
export const COVER_RECIPE = 'cover/1 webp q82 800w settle 2.5s';
/** Where pictures are served, under the studio's base path: covers/<key>-<theme>.webp. */
export const COVERS_PATH = 'covers';
export const COVER_THEMES = ['light', 'dark'] as const;
export type CoverTheme = (typeof COVER_THEMES)[number];
/** A picture's file name: its key and colour mode. */
export const coverPictureName = (key: string, theme: CoverTheme) => `${key}-${theme}.webp`;
/** A view shown small in another file, such as on a canvas, also has a small copy of its picture, so a canvas seen from
 * far away loads and holds little. */
export const smallPictureName = (key: string, theme: CoverTheme) => `${key}-${theme}small.webp`;
export const COVER_PICTURE = /^([0-9a-f]{64})-(light|dark)(small)?\.webp$/;

/** What an open file tells the dev server when views it shows have no picture (`{ artifacts: [id] }`, nearest first), so
 * those are taken before any other, and what it's told when there's no browser to take them with. */
export const PICTURES_WANTED = 'studio:pictures-wanted';
export const PICTURES_UNAVAILABLE = 'studio:pictures-unavailable';

/** The tallest page pictured for an embed: WebP holds at most 16383 pixels a side. */
export const EMBED_PICTURE_MOST = 16_000;
/** Where the manifest's `covers` has the picture of a view as an embed shows it: the file's permanent ID and the size of
 * the page it's laid out at, or its width alone for a view shown whole, as tall as its page is (`pages` has how tall). */
export const embedPictureId = (artifactId: string, { width, height }: { width: number; height?: number }) =>
  height === undefined ? `${artifactId}@${width}` : `${artifactId}@${width}x${height}`;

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

/** A picture a card wants: what to draw, at what size, under which key. */
export type CoverRequest = {
  key: string;
  /** Who shows it, for messages: "samples/onboarding" or "examples/sample". */
  label: string;
  /** The view's page, as the app embeds it (address.ts Target and href). */
  target: {
    contributor: string;
    prototype: string;
    prototypeId: string | null;
    artifact: string;
    artifactId: string | null;
  };
  href: string;
  /** The page's size in CSS pixels; the picture is this shape, scaled to the recipe's width. */
  width: number;
  height: number;
  /** Seconds to let it move before it's taken, past the recipe's settle: a view's declared still moment. */
  still?: number;
  /** What it's for, when not a card. `share`: a shared link (src/platform/core/share.ts): one, in light mode, at
   *  1200 × 630. `embed`: a view another file shows (FileTypeSpec.shows), kept at the page's own size, with a small copy. */
  kind?: 'share' | 'embed';
  /** An embed shown whole: its page opens in a window of this size, and the picture is as tall as the page turns out. */
  whole?: boolean;
  /** Taken before the rest: a gallery's own card, which more people meet than any one prototype's Overview. */
  first?: boolean;
  /** Taken on its own page in the studio, without the studio around it, rather than on the preview page a view has: a
   *  document, a diagram or a canvas. */
  page?: true;
};

/** A picture a module's build asks for, of a file in a prototype it adds artifacts to (ModuleBuild.manifest `covers`). The
 * platform finishes it: its page's address, and a key that also follows the prototype's system and the app's styles. */
export type ModuleCoverRequest = {
  /** The permanent ID of the prototype the file is in. */
  prototype: string;
  artifact: { path: string; studioId: string };
  width: number;
  height: number;
  /** Seconds to let it move before it's taken, for a drawing whose best moment isn't its first. */
  still?: number;
  /** What else the picture depends on that isn't a file, such as a fingerprint of the drawing alone. */
  parts?: unknown[];
  /** The files and folders it's drawn from, beside its system's theme and the app's styles. A code or style file brings
   * everything it imports. */
  inputs: string[];
  /** Files it's drawn from whose own contents `parts` already stands for: only what they import counts. */
  importsOf?: string[];
  /** Settings for its page's address, as a shared link opens it with, such as "format=link-preview". */
  search?: string;
};
