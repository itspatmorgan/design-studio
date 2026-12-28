// What a link to an item shows when it's shared: its own title and picture in the card a chat app or social site draws
// (the prototypes module README, "Share images"). The published site is one app, so a crawler, which doesn't run it,
// would see the studio's card on every link; the build writes a page for each item's addresses that names its own
// (src/platform/node/build/vite-social-metadata-plugin.js).
//
// meta.json "share" declares the picture, as one of:
//   "auto"            a picture of its cover, or of its first view without one; what a missing field means too
//   "<permanent ID>"  a picture of that view
//   "<path>"          an image in its folder, such as "assets/share.jpg": a PNG or JPEG, best at 1200 × 630
//   null              the studio's own card
// A picture of a view is taken like a cover (src/platform/node/lib/covers.ts): at its first screen's width, in light
// mode, and kept by a fingerprint of what it's drawn from, so it's taken again only when that changes. Until one is
// taken, the link shows the studio's card.

/** The size of the picture a card shows: Open Graph's large image. */
export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;
/** How pictures are taken, beside the cover recipe. Changing it takes every share picture again. */
export const SHARE_RECIPE = 'share/1 jpeg q85 1200x630 light';
/** A share picture's file name, by its key, among the covers kept (COVERS_DIR) and in the bucket's cache. */
export const sharePictureName = (key: string) => `${key}-share.jpg`;
/** Where the build puts the pictures links show, under the studio's base path. */
export const SHARE_PATH = 'share';

import type { CoverOf } from './cover.ts';
import { isResourceId } from './resourceIdentity.ts';

const IMAGE = /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))[\w ./-]+\.(?:png|jpe?g)$/i;

type ShareSetting = 'auto' | string | null;
/** What a link shows: a picture of a view, an image file in the item's folder (and its path in the studio, once the
 * build has found it), or the studio's card. `auto` marks a view nobody chose, so a module can show its own artifact at a
 * better shape (ModuleBuild.manifest `shares`). */
export type ShareSource = { view: string; auto?: true } | { image: string; file?: string } | null;

export const isShareSetting = (value: unknown): value is ShareSetting =>
  value === null || (typeof value === 'string' && (value === 'auto' || isResourceId(value) || IMAGE.test(value)));

/** What a share setting shows, among an item's files in navigation order and its resolved cover. A picked view that's
 * gone, or a missing setting, falls back to "auto"; an item with no view shows the studio's card. Whether an image path
 * names a file is checked where the folder is read. */
export function resolveShare(
  setting: unknown,
  artifacts: readonly { studioId?: string; fileType: string }[],
  coverOf: CoverOf,
  cover?: string,
): ShareSource {
  if (setting === null) return null;
  // Whatever a cover can be.
  const views = artifacts.filter(a => a.studioId && coverOf(a.fileType));
  if (typeof setting === 'string' && IMAGE.test(setting)) return { image: setting };
  if (isResourceId(setting) && views.some(a => a.studioId === setting)) return { view: setting };
  const auto = views.find(a => a.studioId === cover) ?? views[0];
  return auto?.studioId ? { view: auto.studioId, auto: true } : null;
}
