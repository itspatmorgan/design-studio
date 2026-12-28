// Featured: the board of the prototypes the studio leads with, across the front page. Every tile is live: a prototype's
// cover, or another of its artifacts, which can be used in its peek. The board is laid out in justified rows: each tile grows
// by its shape, so a row's tiles share one height exactly, whatever their shapes. Each tile's name sits in its corner;
// resting on a tile lights it and lets the rest step back slightly, and opening it grows the peek out of the tile.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  Cancel01Icon,
  PencilEdit02Icon,
  StarOffIcon,
  CursorInWindowIcon,
} from '@hugeicons/core-free-icons';
import { Link } from '@tanstack/react-router';
import { Button, buttonVariants } from '@/platform/systems/studio/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/platform/systems/studio/components/context-menu';
import { Dialog, DialogPopup, DialogPortal } from '@/platform/systems/studio/components/dialog';
import { Kbd } from '@/platform/systems/studio/components/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/platform/systems/studio/components/tooltip';
import type { ArtifactContext } from '@/platform/app/data/fileTypeModule';
import { useMe } from '@/platform/app/data/files';
import { withItems } from '@/platform/app/data/manifest';
import type { Manifest } from '@/platform/app/data/types';
import { HomeSection } from '@/platform/app/items/HomeSection';
import { useCoverPicture } from '@/platform/app/items/ItemCover';
import { LivePreview } from '@/platform/app/items/LivePreview';
import { useHover, useNear, useSize } from '@/platform/app/items/onScreen';
import { cn } from '#studio/runtime';
import { featuredDefaults, type FeaturedItem } from './featured';
import { canFeature, changeFeatured } from './feature';
import { PeekEditor } from './PeekEditor';

type Box = { width: number; height: number };

// A tile's work, drawn live at the size it's laid out at, over its picture.
function Work({
  feature,
  ...rest
}: {
  feature: FeaturedItem;
  origin?: ArtifactContext;
  still?: boolean;
  interactive?: boolean;
  pictureOnly?: boolean;
  first?: boolean;
} & Box) {
  return (
    <LivePreview
      picture={feature.artifact}
      viewport={feature.size.width}
      label={feature.title}
      icon={CursorInWindowIcon}
      {...rest}
    />
  );
}
// The board's motion, for the animations run in script: an emphasized curve, and durations by what moves
// (quick for feedback, moderate for fades, slow for an element travelling, slower for entrances), matching the duration classes on its tiles.
const MOTION = { ease: 'cubic-bezier(0.2, 0.8, 0.2, 1)', quick: 150, moderate: 250, slow: 450, slower: 700 } as const;
type Pace = Exclude<keyof typeof MOTION, 'ease'>;
const motionOf = () => ({ ease: MOTION.ease, ms: (pace: Pace) => MOTION[pace] });
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// How long a peek waits for its live view to draw before showing it anyway.
const DRAW_WAIT = 800;
// A tile's corner radius in pixels (rounded-2xl), which the peek keeps as it grows from and returns to a tile.
const TILE_RADIUS = 18;
// The longest the board waits, hidden, for its pictures before its tiles rise in anyway.
const ENTRANCE_WAIT = 600;

// Resolves once the live view inside `el` has drawn (its frame shows the visual), or after DRAW_WAIT, so a peek never
// moves or fades in a blank frame, and never waits long.
function whenDrawn(el: () => HTMLElement | null, signal: { cancelled: boolean }) {
  return new Promise<void>(resolve => {
    const started = Date.now();
    const check = () => {
      if (signal.cancelled) return;
      const frame = el()?.querySelector('iframe');
      let drawn = false;
      try {
        drawn = Boolean(frame?.contentDocument?.querySelector('[data-preview-state="ready"]'));
      } catch {
        drawn = true; // a preview served from elsewhere can't be looked into; show it
      }
      if (drawn || Date.now() - started > DRAW_WAIT) requestAnimationFrame(() => resolve());
      else setTimeout(check, 30);
    };
    check();
  });
}

// The board's rows: the featured tiles in order, split where the rows come out most even. A row's width is the sum of
// its tiles' shapes (width over height), so a row near ROW_SHAPE holds a wide tile and a narrow one, or two or three
// cards, at a comfortable height. The number of rows follows from the tiles, and the split that keeps every row closest
// to the same shape wins (a small linear partition), so no tile is left alone on a last row and nothing is set by hand.
const ROW_SHAPE = 3.6;
const shapeOf = (tile: FeaturedItem) => {
  const { width, height } = tile.size;
  return width / height;
};
function rowsOf(tiles: FeaturedItem[]) {
  const items = tiles.map((tile, index) => ({ tile, index }));
  if (items.length < 2) return items.length ? [items] : [];
  const shapes = tiles.map(shapeOf);
  const total = shapes.reduce((a, b) => a + b, 0);
  const count = Math.min(items.length, Math.max(1, Math.round(total / ROW_SHAPE)));
  const target = total / count;
  const sum = (from: number, to: number) => shapes.slice(from, to).reduce((a, b) => a + b, 0);
  // best[k][i]: the least cost of the first i tiles in k rows, and where its last row starts.
  const best: { cost: number; from: number }[][] = Array.from({ length: count + 1 }, () =>
    Array.from({ length: items.length + 1 }, () => ({ cost: Infinity, from: 0 })),
  );
  best[0]![0] = { cost: 0, from: 0 };
  for (let k = 1; k <= count; k++)
    for (let i = 1; i <= items.length; i++)
      for (let j = k - 1; j < i; j++) {
        const cost = best[k - 1]![j]!.cost + (sum(j, i) - target) ** 2;
        if (cost < best[k]![i]!.cost) best[k]![i] = { cost, from: j };
      }
  const rows: { tile: FeaturedItem; index: number }[][] = [];
  for (let k = count, i = items.length; k > 0; k--) {
    const from = best[k]![i]!.from;
    rows.unshift(items.slice(from, i));
    i = from;
  }
  return rows;
}

function Tile({
  tile,
  first,
  origin,
  dimmed,
  paused,
  lifted,
  onHover,
  onOpen,
  tileRef,
  menu,
}: {
  tile: FeaturedItem;
  /** It leads the board. */
  first: boolean;
  origin?: ArtifactContext;
  dimmed: boolean;
  paused: boolean;
  /** Its peek is open: the picture is out of its slot, so the slot is empty until it lands back. */
  lifted: boolean;
  onHover: (on: boolean) => void;
  onOpen: (from: DOMRect) => void;
  tileRef: (el: HTMLButtonElement | null) => void;
  /** Its right-click menu, for an Admin arranging the board (feature.ts). */
  menu?: React.ReactNode;
}) {
  const [box, { width }] = useSize<HTMLDivElement>();
  // The board is the showcase, so its tiles play, but only while on screen, and not while a peek covers them. Each live
  // tile is a whole page in a frame, and a phone's browser closes a page that holds more than a few of those. So without
  // a pointer to rest on them the tiles are their pictures, and opening one plays it; a tile with no picture taken yet is
  // drawn live, but only while it's on screen.
  const visible = useNear(box, { release: true });
  const hover = useHover();
  const { width: w, height: h } = tile.size;
  const feature = tile;
  const picture = useCoverPicture(feature.artifact);
  const pictureOnly = !hover && (Boolean(picture) || !visible);
  // The tile's place on the board (its share of the row, by its shape); the button fills it.
  const frame = 'relative block w-full min-w-0 lg:[flex:var(--grow)_1_0%]';
  const place = { '--grow': w / h, aspectRatio: `${w} / ${h}` } as React.CSSProperties;
  const button = (
    <button
      ref={tileRef}
      type='button'
      onClick={event => onOpen(event.currentTarget.getBoundingClientRect())}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      aria-label={`${feature.title}. ${feature.line}`}
      className={cn(
        'group absolute inset-0 block h-full w-full overflow-hidden rounded-2xl bg-card text-left outline-none ring-1 ring-border transition-[opacity,box-shadow] duration-450 ease-out hover:shadow-[0_18px_40px_-18px_rgb(0_0_0/0.35)] hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
        // The rest of the board steps back only a little, and slowly, so moving across it doesn't flicker.
        dimmed && 'opacity-85',
        lifted && 'invisible',
      )}
    >
      <div ref={box} className='absolute inset-0'>
        <Work
          feature={tile}
          origin={origin}
          width={width}
          height={(width * h) / w}
          still={!visible || paused}
          pictureOnly={pictureOnly}
          first={first}
        />
      </div>
      {/* The name sits in the corner. Where there's a pointer it fades in on hover or focus, so the board reads as pictures
          first; on touch screens, with no hover, it always shows. It only fades, so nothing moves under the pointer. */}
      <span className='pointer-events-none absolute bottom-3 left-3 flex max-w-[calc(100%-24px)] items-center gap-1.5 rounded-full bg-background/85 py-1.5 pr-2.5 pl-3 text-xs font-medium text-foreground ring-1 ring-border backdrop-blur-[8px] transition-opacity duration-150 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)]:opacity-0'>
        <span className='truncate'>{feature.title}</span>
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={12}
          aria-hidden
          className='text-muted-foreground transition-[opacity,color] duration-250 group-hover:text-foreground group-focus-visible:text-foreground'
        />
      </span>
    </button>
  );
  return menu ? (
    <ContextMenu>
      <ContextMenuTrigger className={frame} style={place}>
        {button}
      </ContextMenuTrigger>
      {menu}
    </ContextMenu>
  ) : (
    <div className={frame} style={place}>
      {button}
    </div>
  );
}

// The peek's layout, from the room it has: the visual as large as fits (never past PEEK_MAX of its own size, so a small
// format isn't blown up), with the words beside it on a wide screen and under it on a narrow one. The card hugs the two,
// so Home stays in view around it.
const PEEK_MAX = 1.25;
const WORDS = 320;
function peekLayout(room: { width: number; height: number }, size: { width: number; height: number }, words: number) {
  const wide = room.width >= 900;
  const pad = wide ? 32 : room.width >= 560 ? 24 : 16;
  // On a narrow screen the close button has its own strip above the visual rather than sitting on it.
  const top = wide ? pad : 60;
  const gap = wide ? 40 : 20;
  const width = wide ? room.width - pad * 2 - gap - WORDS : room.width - pad * 2;
  const height = wide ? room.height - pad - top : room.height - pad - top - gap - words;
  const scale = Math.max(0, Math.min(width / size.width, height / size.height, PEEK_MAX));
  return { wide, pad, top, gap, scale };
}

// The picture shown in `el` (Live shows its cover until the live view draws), if it has one, once it's ready to paint,
// so a peek can move at once with the picture rather than wait for the live view. Never waits more than a few frames.
function pictureIn(el: HTMLElement) {
  const img = [...el.querySelectorAll('img')].find(img => img.getClientRects().length > 0);
  if (!img) return null;
  return Promise.race([img.decode().catch(() => undefined), new Promise(resolve => setTimeout(resolve, 120))]);
}

// Resolves once everything moving in `root` has come to rest, and a frame has drawn after it. A live view boots on the
// page's own thread (its frame is same-origin), which can hold up a frame or two, so it starts only once nothing is moving
// and the hold has nothing to interrupt.
function atRest(root: HTMLElement | null) {
  // Endless motion (a spinner) never rests, so it doesn't count, and nothing waits long.
  const moving = (root?.getAnimations({ subtree: true }) ?? [])
    .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map(animation => animation.finished.catch(() => undefined));
  const cap = new Promise(resolve => setTimeout(resolve, 1200));
  return Promise.race([Promise.all(moving), cap]).then(
    () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
}

function Peek({
  tiles,
  index,
  origins,
  from,
  tileRect,
  onIndex,
  onLift,
  onLanded,
  onClosed,
}: {
  tiles: FeaturedItem[];
  index: number;
  origins: Record<string, ArtifactContext>;
  from: DOMRect;
  tileRect: (i: number) => DOMRect | undefined;
  onIndex: (i: number) => void;
  /** The visual has left this tile: its slot shows empty until the visual lands back. */
  onLift: (i: number) => void;
  /** The peek has opened, so the board behind it can rest. */
  onLanded: () => void;
  onClosed: () => void;
}) {
  const tile = tiles[index]!;
  const feature = tile;
  const { height: h } = tile.size;
  const [room, roomSize] = useSize<HTMLDivElement>();
  const [aside, asideSize] = useSize<HTMLElement>();
  const art = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const corner = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const closing = useRef(false);
  // Hidden until it moves: the visual, the words and the card all arrive together.
  const [shown, setShown] = useState(false);
  const [dimmed, setDimmed] = useState(false);
  // The live view mounts once the visual has landed, so loading it never competes with the motion; until then the peek
  // shows the tile's picture. Keyed by tile, so stepping to the next starts from its picture too.
  const [liveId, setLiveId] = useState<string | null>(null);
  // An Admin can change what the peek says, in place (PeekEditor.tsx). Moving to another visual leaves editing.
  const me = useMe();
  const defaults = featuredDefaults({ ...tile, title: origins[tile.id]?.proto.title ?? tile.title });
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [index]);
  // Stepping to another tile, the one before stays where it was, live, and fades out over the next one as it arrives, so
  // the card never shows empty between them.
  const [was, setWas] = useState(index);
  const [leaving, setLeaving] = useState<{ index: number; live: boolean } | null>(null);
  if (was !== index) {
    setWas(index);
    setLeaving(tiles[was] && tiles[was]!.id !== tile.id ? { index: was, live: liveId === tiles[was]!.id } : null);
  }
  const leavingEl = useRef<HTMLDivElement>(null);
  const artBox = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const el = leavingEl.current;
    if (!leaving || !el) return;
    if (reducedMotion()) return setLeaving(null);
    // It starts where it was and travels with the card to the next tile's place as it fades, so it never hangs outside the card.
    const before = artBox.current;
    const now = el.getBoundingClientRect();
    const { ease, ms } = motionOf();
    const from = before ? `translate(${before.left - now.left}px, ${before.top - now.top}px)` : 'none';
    const fade = el.animate(
      [
        { opacity: 1, transform: from },
        { opacity: 0, transform: 'none' },
      ],
      { duration: ms('moderate'), easing: ease, fill: 'forwards' },
    );
    void fade.finished.then(
      () => setLeaving(current => (current === leaving ? null : current)),
      () => undefined,
    );
  }, [leaving]);
  const layout = peekLayout(roomSize, tile.size, asideSize.height);
  const { scale } = layout;

  // The transform that puts the visual where a tile is.
  const toward = (rect: DOMRect) => {
    const target = art.current!.getBoundingClientRect();
    return `translate(${rect.left - target.left}px, ${rect.top - target.top}px) scale(${rect.width / target.width}, ${rect.height / target.height})`;
  };
  const radiusOf = (el: HTMLElement) => getComputedStyle(el).borderTopLeftRadius;
  // What arrives with the visual, on its curve: the room dims a little (Home stays in view), the card settles in behind
  // the visual, and the words follow just after it.
  const dim = () =>
    scrim.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: motionOf().ms('moderate'),
      easing: 'ease-out',
    });
  const arrive = (dimmed: boolean) => {
    const { ease, ms } = motionOf();
    if (!dimmed) dim();
    card.current?.animate(
      [
        { opacity: 0, transform: 'scale(0.97)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: ms('slow'), easing: ease },
    );
    words.current?.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: ms('slow'),
        delay: 120,
        easing: ease,
        fill: 'backwards',
      },
    );
    corner.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: ms('moderate'),
      delay: 120,
      easing: 'ease-out',
      fill: 'backwards',
    });
  };
  // Opening: on the click's own frame where it can, the tile's picture grows out of its tile into the card (its corners
  // keeping the tile's radius, which the scale would otherwise shrink). Moving the picture costs the page nothing; the
  // live view takes over once it has landed. A visual with no picture yet waits for its live view to draw instead (never
  // long), so a blank frame never grows.
  useLayoutEffect(() => {
    if (opened.current || !scale || !art.current) return;
    opened.current = true;
    const el = art.current;
    const go = (dimmed: boolean) => {
      if (closing.current) return;
      flushSync(() => {
        onLift(index);
        setShown(true);
      });
      if (reducedMotion()) {
        setLiveId(tile.id);
        return onLanded();
      }
      const { ease, ms } = motionOf();
      const start = TILE_RADIUS * (el.getBoundingClientRect().width / from.width);
      arrive(dimmed);
      el.animate(
        [
          { transform: toward(from), borderRadius: `${start}px` },
          { transform: 'none', borderRadius: radiusOf(el) },
        ],
        {
          duration: ms('slow'),
          easing: ease,
        },
      ).finished.then(
        () => {
          if (closing.current) return;
          onLanded();
          void atRest(dialog.current).then(() => !closing.current && setLiveId(current => current ?? tile.id));
        },
        () => undefined,
      );
    };
    const picture = pictureIn(el);
    if (picture) void picture.then(() => go(false));
    else {
      // The room dims at once, so the click is answered while the live view draws.
      setLiveId(tile.id);
      if (!reducedMotion()) {
        setDimmed(true);
        dim();
      }
      void whenDrawn(() => art.current, { cancelled: false }).then(() => go(true));
    }
  }, [scale]);

  // Moving between featured tiles: the card eases to the next one's size, the words cross-fade, and the next picture
  // settles in, its live view following once it has (or, with no picture, once that has drawn).
  const shownIndex = useRef(index);
  const cardBox = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (shownIndex.current === index || !card.current || !art.current) return;
    shownIndex.current = index;
    onLift(index);
    const motion = !reducedMotion();
    const { ease, ms } = motionOf();
    const before = cardBox.current;
    const after = card.current.getBoundingClientRect();
    if (
      motion &&
      before &&
      (before.width !== after.width || before.height !== after.height || before.left !== after.left)
    ) {
      card.current.animate(
        [
          {
            transformOrigin: 'top left',
            transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`,
          },
          { transformOrigin: 'top left', transform: 'none' },
        ],
        { duration: ms('moderate'), easing: ease },
      );
    }
    if (motion)
      words.current?.animate(
        [
          { opacity: 0, transform: 'translateY(4px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: ms('moderate'), easing: ease },
      );
    const el = art.current;
    const id = tile.id;
    const settle = () => {
      el.style.opacity = '';
      if (motion)
        el.animate(
          [
            { opacity: 0, transform: 'scale(0.985)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: ms('moderate'), easing: ease },
        );
      void atRest(dialog.current).then(() => !signal.cancelled && !closing.current && setLiveId(id));
    };
    el.style.opacity = '0';
    const picture = pictureIn(el);
    const signal = { cancelled: false };
    if (picture) void picture.then(() => !signal.cancelled && settle());
    else {
      setLiveId(id);
      void whenDrawn(() => art.current, signal).then(() => !signal.cancelled && settle());
    }
    return () => {
      signal.cancelled = true;
    };
  }, [index]);
  // Where the card and the visual are, for the next step to ease from.
  useLayoutEffect(() => {
    if (card.current) cardBox.current = card.current.getBoundingClientRect();
    if (art.current) artBox.current = art.current.getBoundingClientRect();
  });

  // Closing: back into its tile from wherever it is, when the tile is on screen; otherwise it settles away where it is.
  // The card and the words go first, quickly, so the visual travels alone over Home as the room brightens behind it.
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const el = art.current;
    if (reducedMotion() || !el) return onClosed();
    // Closed before the visual left its tile: only the dim has to go.
    if (!shown) {
      const lift = scrim.current?.animate([{ opacity: getComputedStyle(scrim.current).opacity }, { opacity: 0 }], {
        duration: motionOf().ms('quick'),
        fill: 'forwards',
      });
      return lift ? void lift.finished.then(onClosed, onClosed) : onClosed();
    }
    const rect = tileRect(index);
    const visible = rect && rect.bottom > 0 && rect.top < window.innerHeight;
    const { ease, ms } = motionOf();
    // From where it is now, so closing partway through opening turns around rather than jumping.
    const now = { transform: getComputedStyle(el).transform, borderRadius: radiusOf(el) };
    el.getAnimations().forEach(animation => animation.cancel());
    const done = visible
      ? el.animate(
          [
            now,
            {
              transform: toward(rect),
              borderRadius: `${TILE_RADIUS * (el.getBoundingClientRect().width / rect.width)}px`,
            },
          ],
          {
            duration: ms('slow'),
            easing: ease,
            fill: 'forwards',
          },
        )
      : el.animate(
          [
            { ...now, opacity: 1 },
            { transform: 'scale(0.96)', opacity: 0 },
          ],
          { duration: ms('moderate'), easing: ease, fill: 'forwards' },
        );
    const fade = (target: HTMLElement | null, duration: number, extra: Keyframe = {}) => {
      if (!target) return;
      const from = getComputedStyle(target).opacity;
      target.getAnimations().forEach(animation => animation.cancel());
      target.animate([{ opacity: from }, { opacity: 0, ...extra }], { duration, easing: 'ease-out', fill: 'forwards' });
    };
    fade(words.current, ms('quick'));
    fade(corner.current, ms('quick'));
    fade(card.current, ms('moderate'), { transform: 'scale(0.98)' });
    // The room brightens on the visual's curve, so Home is whole again as it lands.
    scrim.current?.animate([{ opacity: getComputedStyle(scrim.current).opacity }, { opacity: 0 }], {
      duration: visible ? ms('slow') : ms('moderate'),
      easing: ease,
      fill: 'forwards',
    });
    done.finished.then(onClosed, onClosed);
  }, [index, tileRect, onClosed, shown]);

  const step = useCallback(
    (by: number) => onIndex((index + by + tiles.length) % tiles.length),
    [index, onIndex, tiles.length],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (editing || closing.current) return; // the editor has the keys while it's open
      if (event.key === 'ArrowRight') step(1);
      else if (event.key === 'ArrowLeft') step(-1);
    };
    // Captured, since the dialog's popup stops arrow keys on their way up (Base UI); the editor has them while it's open.
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [step, editing]);

  const tip = (label: string, key: string, button: React.ReactElement) => (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent side='bottom'>
        {label}
        <Kbd>{key}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
  const { wide, pad, top, gap } = layout;
  const hidden = shown ? undefined : 0;
  return (
    // The system's dialog, for what a modal owes: the page behind it inert, focus kept inside and returned, Escape. Its
    // popup is unstyled, so the peek draws its own: Home stays in view, dimmed a little, with the work in a card over it
    // that grows from its tile and goes back (open and close, above). The dialog stays open until the closing motion
    // ends; asking to close (Escape) starts it, except while editing.
    <Dialog open onOpenChange={next => !next && !editing && close()}>
      <DialogPortal>
        {/* Focus starts on the peek itself, not on the first thing that takes it: the live visual is an interactive frame,
            and keys pressed inside a frame stay there, so the arrows and Escape would do nothing. Clicking into the visual
            gives it the keys; clicking beside it gives them back. Focus goes back to the tile it came from, which the board
            does as the visual lands (closed, below). */}
        <DialogPopup
          ref={dialog}
          aria-label={feature.title}
          initialFocus={dialog}
          finalFocus={false}
          className='fixed inset-0 z-50 outline-none'
        >
          {/* A dim, not a curtain: no blur, so Home reads as the place you are still in, and the page stays cheap to draw
              while the visual moves over it. */}
          <div
            ref={scrim}
            className='absolute inset-0 bg-black/30 dark:bg-black/55'
            style={{ opacity: shown || dimmed ? undefined : 0 }}
            onClick={close}
          />
          <div className='pointer-events-none absolute inset-3 flex items-center justify-center sm:inset-6 lg:inset-10'>
            <div ref={room} className='absolute inset-0' />
            {scale > 0 && (
              <div
                // While one tile hands over to the next, the card holds both, so the one leaving never shows past its edge.
                className={cn(
                  'pointer-events-auto relative flex max-h-full',
                  leaving && 'overflow-hidden rounded-[calc(var(--radius)*2.2)]',
                )}
                style={{
                  padding: `${top}px ${pad}px ${pad}px`,
                  gap,
                  flexDirection: wide ? 'row' : 'column',
                  alignItems: wide ? 'center' : 'stretch',
                  width: wide ? undefined : '100%',
                }}
              >
                {/* The card is its own layer behind the work, so it can arrive and go without fading the visual with it. */}
                <div
                  ref={card}
                  aria-hidden
                  className='surface-overlay absolute inset-0 rounded-[calc(var(--radius)*2.2)]'
                  style={{ opacity: hidden }}
                />
                <div
                  className='relative flex shrink-0 items-center justify-center'
                  style={wide ? undefined : { height: h * scale }}
                >
                  {/* One list, keyed by tile, so the one stepped away from keeps its live view while it fades out. */}
                  {[
                    ...(leaving && tiles[leaving.index] ? [{ shown: tiles[leaving.index]!, gone: true }] : []),
                    { shown: tile, gone: false },
                  ].map(({ shown: t, gone }) => {
                    const at = gone ? peekLayout(roomSize, t.size, asideSize.height).scale : scale;
                    const box = { width: t.size.width * at, height: t.size.height * at };
                    return (
                      <div
                        ref={gone ? leavingEl : art}
                        key={t.id}
                        aria-hidden={gone || undefined}
                        className={cn(
                          'origin-top-left overflow-hidden rounded-[calc(var(--radius)*1.4)] ring-1 ring-foreground/10',
                          gone &&
                            'pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2',
                        )}
                        style={{ ...box, opacity: gone ? undefined : hidden }}
                      >
                        <Work
                          feature={t}
                          origin={origins[t.id]}
                          pictureOnly={!(gone ? leaving!.live : liveId === t.id)}
                          {...box}
                          interactive
                        />
                      </div>
                    );
                  })}
                </div>
                <aside
                  ref={aside}
                  className='relative flex min-h-0 shrink-0 flex-col justify-center overflow-y-auto'
                  style={{ width: wide ? WORDS : undefined }}
                >
                  <div ref={words} style={{ opacity: hidden }} className={wide ? 'py-12' : undefined}>
                    {editing ? (
                      <PeekEditor feature={feature} defaults={defaults} onDone={() => setEditing(false)} />
                    ) : (
                      <>
                        <div className='text-sm text-muted-foreground'>{feature.line}</div>
                        <h2 className='mt-1.5 text-2xl leading-tight font-semibold tracking-tight text-balance text-foreground'>
                          {feature.title}
                        </h2>
                        {feature.summary && (
                          <p className='mt-4 text-base leading-relaxed text-pretty text-muted-foreground'>
                            {feature.summary}
                          </p>
                        )}
                        {/* One action, the entry's first link, so the peek leads somewhere rather than offering a menu. */}
                        {feature.links[0] && (
                          <Go
                            href={feature.links[0].href}
                            className={cn(
                              buttonVariants({ size: 'lg' }),
                              'mt-7 h-11 justify-between gap-3 rounded-full px-5',
                            )}
                          >
                            {feature.links[0].label}
                          </Go>
                        )}
                      </>
                    )}
                    {/* Quiet controls under the action: step through the board around where you are in it, and, for an
                        Admin, edit these words. Closing is the corner's, as in any overlay. */}
                    {!editing && (
                      <div className='mt-6 flex items-center gap-1 text-muted-foreground'>
                        {tip(
                          'Previous',
                          '←',
                          <Button variant='ghost' size='icon-sm' onClick={() => step(-1)} aria-label='Previous'>
                            <HugeiconsIcon icon={ArrowLeft02Icon} />
                          </Button>,
                        )}
                        <span className='min-w-12 text-center text-xs tabular-nums'>
                          {index + 1} of {tiles.length}
                        </span>
                        {tip(
                          'Next',
                          '→',
                          <Button variant='ghost' size='icon-sm' onClick={() => step(1)} aria-label='Next'>
                            <HugeiconsIcon icon={ArrowRight02Icon} />
                          </Button>,
                        )}
                        {canFeature(me) && (
                          <Button variant='ghost' size='sm' className='ml-auto' onClick={() => setEditing(true)}>
                            <HugeiconsIcon icon={PencilEdit02Icon} data-icon='inline-start' /> Edit
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </aside>
                <div ref={corner} className='absolute top-3 right-3' style={{ opacity: hidden }}>
                  {tip(
                    'Close',
                    'Esc',
                    <Button
                      variant='ghost'
                      size='icon'
                      onClick={close}
                      aria-label='Close'
                      className='rounded-[calc(var(--radius)*1.2)] text-muted-foreground hover:text-foreground'
                    >
                      <HugeiconsIcon icon={Cancel01Icon} />
                    </Button>,
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}

// Each tile's file, in its prototype, for its preview: by the entry's ID, as they load.
function useOrigins(manifest: Manifest) {
  const [origins, setOrigins] = useState<Record<string, ArtifactContext>>({});
  useEffect(() => {
    let live = true;
    for (const { id, prototype, artifact } of manifest.featured) {
      const proto = manifest.prototypes.find(p => p.studioId === prototype);
      if (!proto) continue;
      void withItems(proto).then(loaded => {
        const item = loaded.artifacts.find(a => a.studioId === artifact);
        if (live && item) setOrigins(current => ({ ...current, [id]: { proto: loaded, item } }));
      });
    }
    return () => {
      live = false;
    };
  }, [manifest]);
  return origins;
}

// A link to a Studio address or a website URL.
export function Go({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  if (href.startsWith('https://'))
    return (
      <a href={href} target='_blank' rel='noreferrer' className={className}>
        {children}
        <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} aria-hidden />
      </a>
    );
  const [to, query] = href.split('?');
  return (
    <Link
      to={to as never}
      search={(query ? Object.fromEntries(new URLSearchParams(query)) : undefined) as never}
      className={className}
    >
      {children}
      <HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden />
    </Link>
  );
}

export function Board({ manifest }: { manifest: Manifest }) {
  const tiles = manifest.featured;
  // An Admin arranges the board from it: each tile's right-click menu moves it or takes it off (feature.ts).
  const arranging = canFeature(useMe());
  const origins = useOrigins(manifest);
  const [open, setOpen] = useState<{ index: number; from: DOMRect } | null>(null);
  // The tile whose visual is out in the peek, and whether the peek has landed, so the board behind it rests (its tiles
  // hold still) only once the motion is over, never during it.
  const [lifted, setLifted] = useState<number | null>(null);
  const [resting, setResting] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  // The spotlight starts only once the pointer rests on a tile, so passing over the board on the way elsewhere leaves it
  // alone; moving from one tile to the next follows at once. Leaving clears it a moment later, so crossing the gap to the
  // next tile doesn't flash the board.
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hover = (i: number, on: boolean) => {
    clearTimeout(leave.current);
    if (on) leave.current = setTimeout(() => setHovered(i), hovered === null ? 180 : 0);
    else leave.current = setTimeout(() => setHovered(current => (current === i ? null : current)), 160);
  };
  useEffect(() => () => clearTimeout(leave.current), []);
  const tileEls = useRef<(HTMLButtonElement | null)[]>([]);
  const tileRect = useCallback((i: number) => tileEls.current[i]?.getBoundingClientRect(), []);
  // Back to the tile it came from, once the dialog has gone and the board can take focus again.
  const closed = useCallback(() => {
    setOpen(current => {
      if (current) {
        const tile = tileEls.current[current.index];
        requestAnimationFrame(() => tile?.focus({ preventScroll: true }));
      }
      return null;
    });
    setLifted(null);
    setResting(false);
  }, []);
  // The tiles rise in, one after another, the first time the board appears, showing the work rather than empty frames: the
  // board waits, hidden, for the pictures on screen to decode (Live shows each tile's picture until its live view draws),
  // though never longer than ENTRANCE_WAIT, so a slow network still gets its entrance.
  const grid = useRef<HTMLDivElement>(null);
  const entered = useRef(false);
  useLayoutEffect(() => {
    if (entered.current || !tiles.length || reducedMotion() || !grid.current) return;
    entered.current = true;
    const board = grid.current;
    board.style.opacity = '0';
    let cancelled = false;
    const onScreen = [...board.querySelectorAll('img')].filter(img => {
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.top < window.innerHeight;
    });
    const pictures = Promise.all(onScreen.map(img => img.decode().catch(() => undefined)));
    const wait = new Promise(resolve => setTimeout(resolve, ENTRANCE_WAIT));
    let started = false;
    void Promise.race([pictures, wait]).then(() => {
      if (cancelled) return;
      started = true;
      const { ease, ms } = motionOf();
      tileEls.current.forEach((el, i) =>
        el?.animate(
          [
            { opacity: 0, transform: 'translateY(16px)' },
            { opacity: 1, transform: 'none' },
          ],
          {
            duration: ms('slower'),
            delay: i * 70,
            easing: ease,
            fill: 'backwards',
          },
        ),
      );
      board.style.opacity = '';
    });
    return () => {
      cancelled = true;
      // Undone before it started (React runs effects twice in development): the next run waits again.
      if (!started) entered.current = false;
      board.style.opacity = '';
    };
  }, [tiles.length]);
  if (!tiles.length) return null;
  return (
    <HomeSection title='Featured'>
      <div ref={grid} className='flex flex-col gap-3 sm:gap-4'>
        {rowsOf(tiles).map(row => (
          <div key={row[0]!.tile.id} className='flex flex-col gap-3 sm:gap-4 lg:flex-row'>
            {row.map(({ tile, index: i }) => (
              <Tile
                key={tile.id}
                tile={tile}
                first={i === 0}
                origin={origins[tile.id]}
                dimmed={hovered !== null && hovered !== i}
                paused={resting}
                lifted={lifted === i}
                onHover={on => hover(i, on)}
                onOpen={from => setOpen({ index: i, from })}
                tileRef={el => {
                  tileEls.current[i] = el;
                }}
                menu={
                  arranging && (
                    <ContextMenuContent className='min-w-44'>
                      <ContextMenuItem
                        disabled={i === 0}
                        onClick={() => void changeFeatured({ op: 'move', id: tile.id, by: -1 })}
                      >
                        <HugeiconsIcon icon={ArrowLeft01Icon} /> Move earlier
                      </ContextMenuItem>
                      <ContextMenuItem
                        disabled={i === tiles.length - 1}
                        onClick={() => void changeFeatured({ op: 'move', id: tile.id, by: 1 })}
                      >
                        <HugeiconsIcon icon={ArrowRight01Icon} /> Move later
                      </ContextMenuItem>
                      <ContextMenuSeparator />
                      <ContextMenuItem
                        variant='destructive'
                        onClick={() => void changeFeatured({ op: 'remove', id: tile.id })}
                      >
                        <HugeiconsIcon icon={StarOffIcon} /> Remove from Featured
                      </ContextMenuItem>
                    </ContextMenuContent>
                  )
                }
              />
            ))}
          </div>
        ))}
      </div>
      {open && (
        <Peek
          tiles={tiles}
          index={open.index}
          from={open.from}
          origins={origins}
          tileRect={tileRect}
          onIndex={i => setOpen(current => current && { ...current, index: i })}
          onLift={setLifted}
          onLanded={() => setResting(true)}
          onClosed={closed}
        />
      )}
    </HomeSection>
  );
}
