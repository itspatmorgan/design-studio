// How an item appears on a canvas. It's a stock Excalidraw `embeddable` element whose `link` is
// the item's address, so Excalidraw owns paste, drop, selection, move and resize. Excalidraw
// calls `renderEmbeddable` for each one, and that is where the link becomes a live preview (if
// the item's file type has an Embed), or a card (if it doesn't), or a "not found" card (if the
// link points at nothing). This file knows nothing about any file type: it asks the registry.
import { memo, useState } from 'react';
import { inspectArtifact } from '#studio/data';
import { ArtifactHost } from '#studio/ui';
import { CaptureUpdateAction, newElementWith } from '@excalidraw/excalidraw';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import type { AppState, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { artifactLabel } from '@/platform/app/data/manifest';
import type { Artifact, Manifest, Prototype } from '@/platform/app/data/types';
import { ITEM_CARD_HEIGHT } from '@/platform/app/artifacts/ArtifactCard';
import { appPathOf } from '@/platform/app/artifacts/artifactLinks';
import { screenBox } from './tools';

import {
  EMBED_PICTURE_MOST,
  coverPictureName,
  embedPictureId,
  nextWindow,
  smallPictureName,
} from '@/platform/core/cover';
import { pictureSrc } from '@/platform/app/items/ItemCover';
import { fitPages, isWhole, type PageHeight, isRounding, settleView, type Settled } from './pageFit';
import { BORDER, HEADER_HEIGHT, SCREEN_HEIGHT, viewPage } from './viewPage';

const DEFAULT_WIDTH = 480;
const DEFAULT_BODY_HEIGHT = 300;

// Excalidraw's `validateEmbeddable`: only links into this app are embeds. Anything else (a
// video, a web page) isn't, so a canvas never loads another site.
export const validateEmbed = (link: string) => appPathOf(link) !== null;

// A canvas shows only items from its own prototype, so a prototype is all of its own: an item from
// another one doesn't resolve (and its spot says so: ArtifactCard).
export const inspect = (manifest: Manifest, link: string | null, current: Prototype) =>
  inspectArtifact(
    {
      reference: link ?? '',
      origin: { proto: current, item: current.artifacts.find(i => i.fileType === 'canvas') ?? current.artifacts[0] },
      surface: 'canvas',
    },
    manifest,
  );
const embedOf = (manifest: Manifest, link: string | null, current: Prototype) => {
  const result = inspect(manifest, link, current);
  return result.state === 'resolved' && result.preview.available;
};

// A new embed: a view is its default screen, scaled, and records that screen's width (customData.viewport). It's shown
// whole (customData.fit), unless it's drawn at one fixed size; another
// preview is a desktop-sized box, and a card is a compact row.
function defaultPlacement(manifest: Manifest, link: string | null, current: Prototype) {
  const result = inspect(manifest, link, current);
  const preview = result.state === 'resolved' && result.preview.available;
  const screen = result.state === 'resolved' ? result.screens?.[0] : undefined;
  if (screen)
    return {
      size: screenBox(screen),
      viewport: screen.width,
      whole: !screen.height,
    };
  return {
    size: {
      width: DEFAULT_WIDTH,
      height: preview ? HEADER_HEIGHT + BORDER + DEFAULT_BODY_HEIGHT : ITEM_CARD_HEIGHT,
    },
  };
}

const isItem = (el: ExcalidrawElement) =>
  el.type === 'embeddable' && !el.isDeleted && el.link != null && appPathOf(el.link) !== null;

// Rules for items on a canvas (they're `embeddable` elements, but act like frames, not shapes):
// sized like a screen (or a card) when first inserted instead of Excalidraw's video-box default,
// no Excalidraw outline (the shared rounded frame draws its own border), and
// no link icon (the title bar is the link).
// Kept out of undo history: undo must reverse only what the person did.
export function normalizeEmbeds(
  api: ExcalidrawImperativeAPI,
  elements: readonly ExcalidrawElement[],
  manifest: Manifest,
  current: Prototype,
) {
  const pending = elements.filter(
    el =>
      isItem(el) &&
      (!el.customData?.frame || el.roundness || el.strokeColor !== 'transparent' || !el.customData?.hideLinkIcon),
  );
  if (!pending.length) return;
  const ids = new Set(pending.map(el => el.id));
  api.updateScene({
    elements: api.getSceneElementsIncludingDeleted().map(el => {
      if (!ids.has(el.id)) return el;
      const fresh = !el.customData?.frame;
      const { size, viewport, whole } = defaultPlacement(manifest, el.type === 'embeddable' ? el.link : null, current);
      const placed = fresh ? { ...size, x: el.x - size.width / 2, y: el.y - size.height / 2 } : {};
      // hideLinkIcon is read by our Excalidraw patch (patches/README.md).
      return newElementWith(el, {
        ...placed,
        roundness: null,
        strokeColor: 'transparent',
        customData: {
          ...el.customData,
          frame: true,
          hideLinkIcon: true,
          ...(fresh && viewport !== undefined && { viewport, ...(whole && { fit: 'page' }) }),
        },
      });
    }),
    captureUpdate: CaptureUpdateAction.NEVER,
  });
}

/** The whole views as they last were at rest, by element: what a resize is told from. */
export type WholeViews = Map<string, Settled>;

/** Settles the views once the pointer lets go: one whose height someone changed becomes a crop, one back at its page's
 * height is whole again (settleView), and every whole one is as tall as its page. */
export function settleViews(
  api: ExcalidrawImperativeAPI,
  elements: readonly ExcalidrawElement[],
  whole: WholeViews,
  pages: Pages,
) {
  const next = elements.map(el => {
    const was = whole.get(el.id);
    if (!was || el.type !== 'embeddable' || !el.link || !el.customData) return el;
    const page = pageHeightIn(pages)(el.link, el.customData.viewport) ?? was.page;
    return settleView(el, was, page) as ExcalidrawElement;
  });
  const settled = fitToPages(next, pages, false);
  // Out of undo's history: undoing the resize brings the old height back, and this settles it again.
  if (settled.some((el, i) => el !== elements[i]))
    api.updateScene({ elements: settled, captureUpdate: CaptureUpdateAction.NEVER });
  for (const el of settled) {
    if (!isWhole(el)) continue;
    const page = pageHeightIn(pages)((el as { link: string }).link, el.customData!.viewport);
    if (page) whole.set(el.id, { width: el.width, height: el.height, page });
  }
}

// True when every selected element is an item (they aren't styleable, so the style panel hides).
export function onlyItemsSelected(elements: readonly ExcalidrawElement[], appState: AppState) {
  const ids = Object.keys(appState.selectedElementIds);
  if (!ids.length) return false;
  const byId = new Map(elements.map(el => [el.id, el]));
  return ids.every(id => byId.get(id) && isItem(byId.get(id)!));
}

const CULL_MARGIN_PX = 400;
// Below this zoom a live preview is unreadable: show the item's name instead.
const OVERVIEW_ZOOM = 0.12;

// Whether an element is far off screen, and whether the canvas is zoomed out too far to read it.
// Flips only at the edges, so a still canvas doesn't re-render.
export function renderFlags(element: ExcalidrawElement, appState: AppState, marginPx = CULL_MARGIN_PX) {
  const zoom = appState.zoom.value || 1;
  const margin = marginPx / zoom;
  const left = -appState.scrollX - margin;
  const top = -appState.scrollY - margin;
  const right = -appState.scrollX + appState.width / zoom + margin;
  const bottom = -appState.scrollY + appState.height / zoom + margin;
  const offscreen =
    element.x > right || element.x + element.width < left || element.y > bottom || element.y + element.height < top;
  return { offscreen, overview: zoom < OVERVIEW_ZOOM };
}

// Opening waits for the initial viewport, not the preloading margin or distant views.
export function openingEmbedIds(
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  manifest: Manifest,
  current: Prototype,
  overviewCards = true,
) {
  return elements
    .filter(element => {
      const { offscreen, overview } = renderFlags(element, appState, 0);
      return (
        isItem(element) &&
        !offscreen &&
        !(overview && overviewCards) &&
        Boolean(embedOf(manifest, element.type === 'embeddable' ? element.link : null, current))
      );
    })
    .map(element => element.id);
}

/** The key of the picture of a view as this element shows it, when one has been taken of it as it is now
 * (FileTypeSpec.shows). A canvas shows that picture, and draws the view live only while it's selected. */
export function pictureOf(element: ExcalidrawElement, manifest: Manifest): string | undefined {
  const page = element.type === 'embeddable' && element.link ? viewPage(element) : null;
  const artifact = page && artifactIdIn(element.link!);
  return artifact
    ? manifest.covers?.[embedPictureId(artifact, isWhole(element) ? { width: page.width } : page)]
    : undefined;
}
const artifactIdIn = (link: string) => /\/artifacts\/([0-9a-z]{16})(?:[?#]|$)/.exec(link)?.[1];

/** How tall views' pages are, by embedPictureId: the manifest's `pages`, and what live views have said since. */
export type Pages = Record<string, number>;
const pageHeightIn =
  (pages: Pages): PageHeight =>
  (link, width) => {
    const artifact = artifactIdIn(link);
    return artifact ? pages[embedPictureId(artifact, { width })] : undefined;
  };

/** The canvas's elements with every view shown whole as tall as its page (pageFit.ts). */
export const fitToPages = (elements: readonly ExcalidrawElement[], pages: Pages, makeRoom = true) =>
  fitPages(elements, pageHeightIn(pages), makeRoom) as readonly ExcalidrawElement[];

/** How tall a live view's page is, as far as it has said. */
export type LivePage = { height: number; look: number; done: boolean };

/** Takes in how much of its page a live view leaves out, for one the studio hasn't pictured yet, so a view dropped on a
 * canvas is as tall as its page as soon as it draws. Returns whether that says anything new. */
export function heardOverflow(
  element: ExcalidrawElement,
  { more, height }: { more: number; height: number },
  manifest: Manifest,
  live: Map<string, LivePage>,
): boolean {
  const artifact = isWhole(element) && element.type === 'embeddable' && element.link && artifactIdIn(element.link);
  if (!artifact || isRounding(element, more)) return false;
  const id = embedPictureId(artifact, { width: element.customData!.viewport });
  const last = live.get(id);
  if (manifest.pages?.[id] || last?.done) return false;
  const look = (last?.look ?? 0) + 1;
  live.set(id, { look, ...nextWindow({ look, height, more, screen: SCREEN_HEIGHT, most: EMBED_PICTURE_MOST }) });
  return true;
}

/** The views on the canvas that a picture could stand for and has none yet, the ones on screen first. */
export function unpictured(elements: readonly ExcalidrawElement[], appState: AppState, manifest: Manifest): string[] {
  const views = elements.filter(el => isItem(el) && viewPage(el) && !pictureOf(el, manifest));
  const seen = (el: ExcalidrawElement) => Number(renderFlags(el, appState, 0).offscreen);
  const ids = views.sort((a, b) => seen(a) - seen(b)).map(el => artifactIdIn((el as { link: string }).link));
  return [...new Set(ids.filter(id => id !== undefined))];
}

/** Whether an element is drawn larger than the small copy of its picture. */
export function wantsSharp(element: ExcalidrawElement, appState: AppState) {
  const page = viewPage(element);
  return Boolean(page && element.width * appState.zoom.value * (window.devicePixelRatio || 1) > page.width / 4);
}

// The small copy is there from the start and stays under the full one, which loads only while it's drawn large enough to
// tell. An image moves with the canvas at the cost of an image; a live page is laid out and painted again.
// `card` is the picture its card on the prototype's Overview shows, the top of the same page: it stands in while a view that
// has no picture of its own here yet, such as one just dropped, starts.
function ViewPicture({
  picture,
  card,
  dark,
  sharp,
}: {
  picture?: string;
  card?: string;
  dark: boolean;
  sharp: boolean;
}) {
  const [shown, setShown] = useState(false);
  const theme = dark ? 'dark' : 'light';
  const names = picture
    ? [smallPictureName(picture, theme), ...(sharp ? [coverPictureName(picture, theme)] : [])]
    : [coverPictureName(card!, theme)];
  return (
    <div data-canvas-picture={!shown ? 'loading' : picture ? 'shown' : 'card'} className='absolute inset-0 bg-muted'>
      {names.map(name => (
        <img
          key={name}
          src={pictureSrc(name)}
          alt=''
          decoding='async'
          draggable={false}
          onLoad={() => setShown(true)}
          onError={() => setShown(true)}
          className='absolute inset-x-0 top-0 w-full max-w-none'
        />
      ))}
    </div>
  );
}

type ItemProps = {
  element: ExcalidrawElement;
  manifest: Manifest;
  current: Prototype;
  item: Artifact;
  offscreen: boolean;
  overview: boolean;
  // Has been near the viewport, so its preview is live. Before that it's a sized placeholder.
  mounted: boolean;
  // Not tapped yet, on a device where only a tapped view goes live (a phone): its placeholder names it and says so.
  waiting: boolean;
  // The one selected item plays its motion; every other preview holds still once rendered.
  playing: boolean;
  // Its picture's key, when there is one, and whether it's drawn large enough to need the full one.
  picture: string | undefined;
  sharp: boolean;
  dark: boolean;
};

function CanvasItemInner({
  element,
  manifest,
  current,
  item,
  offscreen,
  overview,
  mounted,
  waiting,
  playing,
  picture,
  sharp,
  dark,
}: ItemProps) {
  const link = element.type === 'embeddable' ? element.link : null;
  const resolution = inspect(manifest, link, current);
  // Cards are drawn at the first screen's width, so only a view at that one is the same page.
  const card =
    !picture && link && element.customData?.viewport === current.screens[0]?.width
      ? manifest.covers?.[artifactIdIn(link) ?? '']
      : undefined;
  return (
    <div data-canvas-embed-id={element.id} className='h-full w-full'>
      <ArtifactHost
        request={{ reference: link ?? '', origin: { proto: current, item }, surface: 'canvas' }}
        manifest={manifest}
        className='h-full w-full'
        width={element.width - BORDER}
        height={element.height - HEADER_HEIGHT - BORDER}
        viewport={typeof element.customData?.viewport === 'number' ? element.customData.viewport : undefined}
        interaction='inert'
        mounted={mounted}
        hidden={offscreen || (overview && !picture)}
        standin={
          (picture || card) && !offscreen ? (
            <ViewPicture picture={picture} card={card} dark={dark} sharp={sharp} />
          ) : undefined
        }
        still={!playing}
      >
        {!picture && (overview || (waiting && !mounted)) && !offscreen && (
          <div className='canvas-overview'>
            <span>
              {resolution.state === 'resolved'
                ? (resolution.label ?? artifactLabel(resolution.target.item.path))
                : 'File'}
              {waiting && !mounted && <small>Tap to load</small>}
            </span>
          </div>
        )}
      </ArtifactHost>
    </div>
  );
}

// Excalidraw calls `renderEmbeddable` on every render, including each pan and zoom frame.
// Without this, every live preview re-rendered per frame. It re-renders only when this element's
// own data changes.
export const CanvasItem = memo(
  CanvasItemInner,
  (a, b) =>
    a.manifest === b.manifest &&
    a.current === b.current &&
    a.item === b.item &&
    a.element.id === b.element.id &&
    a.element.version === b.element.version &&
    a.offscreen === b.offscreen &&
    a.overview === b.overview &&
    a.mounted === b.mounted &&
    a.waiting === b.waiting &&
    a.playing === b.playing &&
    a.picture === b.picture &&
    a.sharp === b.sharp &&
    a.dark === b.dark,
);

// The item that plays its motion: the only selected element.
export function playingId(appState: AppState) {
  const ids = Object.keys(appState.selectedElementIds);
  return ids.length === 1 ? ids[0] : null;
}
