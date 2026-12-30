// A visual's page, at any of its versions' addresses, inside its prototype's viewer. It shows the visual in three layers, each
// with one job:
//
// - The header names the visual, with Tune in its corner.
// - The stage plays the version at its true shape, with its playback bar under it when it plays in steps (Playback.tsx) and
//   a pill that starts the next version from it (a direction for the agent).
// - The versions panel is the review's control plane, built like an effect chain: newest first, each version a device
//   (a title bar over its thumbnail) with the one on stage carrying its tools (Pick, Reject, Compare), and
//   each version's direction a note in its title bar. A filter narrows it, any version folds to a
//   strip, and it can be dragged taller within bounds. Keys do the routine: ← newer, → older, P S X U flag, C compare,
//   D direction. Flags and directions show at once and save to the version's own defineVisual through the module's route (server.ts).
//
// Performance: only the stage plays. A thumbnail is a picture, and one of a moving version plays while it's pointed at.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
} from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Alert02Icon,
  Add01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CanvasIcon,
  CheckmarkCircle02Icon,
  CloudIcon,
  CloudSavingDone01Icon,
  CloudUploadIcon,
  Download01Icon,
  Globe02Icon,
  ArrowShrink01Icon,
  LayoutTwoColumnIcon,
  Link01Icon,
  Note01Icon,
  SlidersHorizontalIcon,
  ArrowExpand01Icon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import type { Artifact, Prototype } from '#studio/data';
import { artifactLabel, callModule, canChangePrototype, contribution, useManifest, useMe } from '#studio/data';
import { cn } from '#studio/runtime';
import { useSize } from '#studio/ui';
import {
  Button,
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  Kbd,
  Textarea,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  toast,
} from '#studio/components';
import { FORMATS, type FormatId } from './lib/formats.ts';
import {
  Live,
  StatusGlyph,
  data,
  nextName,
  skillLink,
  nextPrompt,
  putToUsePrompt,
  versionHref,
  versionName,
  visualName,
} from './shared.tsx';
import { PlaybackBar, usePlayback } from './Playback.tsx';
import type { Playback } from './lib/playback.ts';
import { addVersionToCanvas, canvasesOf } from './canvas.ts';
import { canExport, canSave } from './exporting.ts';
import { ExportDialog, requestExport } from './ExportDialog.tsx';
import { exportsLink } from './SavedExports.tsx';
import { prototypeDir } from './places.ts';
import {
  STATUSES,
  typesFor,
  type Status,
  type Visual,
  type VisualPrototype,
  type VisualType,
  type VisualVersion,
} from './visuals.ts';

// The flags a creative director sets while reviewing, with their keys. A version with none is still being explored.
// Unset, a flag is its outline icon; set, it becomes the status's own filled glyph (StatusGlyph's ● and ⊘, drawn solid),
// so a decision reads as made rather than as a lit button, and matches the status the cards and chips show.
const FLAGS: { status: Exclude<Status, 'exploring'>; label: string; key: string; icon: IconSvgElement }[] = [
  { status: 'selected', label: 'Pick', key: 'P', icon: CheckmarkCircle02Icon },
  { status: 'rejected', label: 'Reject', key: 'X', icon: Cancel01Icon },
];

// A set flag, solid: picked in the info blue with a check, rejected in the muted ink with a slash.
function SetFlag({ status }: { status: Exclude<Status, 'exploring'> }) {
  return (
    <svg width={14} height={14} viewBox='0 0 12 12' aria-hidden>
      <circle
        cx='6'
        cy='6'
        r='6'
        className={status === 'selected' ? 'fill-info-foreground' : 'fill-muted-foreground'}
      />
      {status === 'selected' ? (
        <path
          d='M3.6 6.2 5.2 7.8 8.4 4.4'
          fill='none'
          strokeWidth='1.4'
          strokeLinecap='round'
          strokeLinejoin='round'
          className='stroke-background'
        />
      ) : (
        <path d='M4 8 8 4' strokeWidth='1.4' strokeLinecap='round' className='stroke-background' />
      )}
    </svg>
  );
}
const LABEL: Record<Status, string> = {
  exploring: 'In the running',
  selected: 'Picked',
  rejected: 'Rejected',
};
// Where a version stands, then where it's live when it's the one in use.
const labelOf = (version: VisualVersion) =>
  version.live ? `${LABEL[version.status]}, live on ${version.live}` : LABEL[version.status];

// Changes one version's status or direction through the module's own route (server.ts), which edits that version's own
// defineVisual, as the lofi switch edits a view's marker.
const saveRecord = (item: string, version: string, change: { status?: Status; direction?: string }) =>
  callModule('visuals', 'record', { item, version, ...change });

function useSave(proto: Prototype) {
  return async (studioId: string, change: { status?: Status; direction?: string }) => {
    try {
      await saveRecord(proto.studioId!, studioId, change);
      return true;
    } catch (error) {
      toast.add({ title: `Couldn't save: ${(error as Error).message}` });
      return false;
    }
  };
}

// One version drawn to fit a box at its true shape. Thumbnails take no input, and a moving one plays while it's pointed at; the stage is `interactive`, so the visual can
// be hovered, played and picked apart with an element selector to point an agent at one part of it.
function Fitted({
  visual,
  version,
  proto,
  box,
  still,
  interactive = false,
  at = version.format,
  className,
}: {
  visual: Visual;
  version: VisualVersion;
  proto: Prototype;
  box: { width: number; height: number };
  still: boolean;
  interactive?: boolean;
  /** The format it's drawn at: its first, or one of its others (useFormat), asked for in the view's address. */
  at?: FormatId;
  className?: string;
}) {
  const format = FORMATS[at];
  const scale = Math.min(box.width / format.width, box.height / format.height);
  const item = proto.artifacts.find(a => a.studioId === version.studioId);
  const width = Math.max(0, format.width * scale);
  const height = Math.max(0, format.height * scale);
  // Resting on it plays it. Passing over it doesn't start anything.
  const [pointed, setPointed] = useState(false);
  const rest = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(rest.current), []);
  const plays = still && version.still !== undefined;
  return (
    <div
      onPointerEnter={plays ? () => (rest.current = window.setTimeout(setPointed, 200, true)) : undefined}
      onPointerLeave={plays ? () => (window.clearTimeout(rest.current), setPointed(false)) : undefined}
      className={cn('shrink-0 overflow-hidden rounded-lg bg-muted/50 ring-1 ring-foreground/[0.07]', className)}
      style={{ width, height }}
    >
      {item && width > 0 && (
        <Live
          visual={visual}
          version={version}
          origin={{ proto, item }}
          width={width}
          height={height}
          still={still && !pointed}
          interactive={interactive}
          at={at}
        />
      )}
    </div>
  );
}

// A version on the stage, which tells the page about its playback.
function Staged({
  onPlayback,
  ...fitted
}: Omit<ComponentProps<typeof Fitted>, 'still' | 'interactive'> & {
  onPlayback: (id: string, playback: Playback | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = fitted.version.studioId;
  const playback = usePlayback(box, `${id} ${fitted.at}`);
  useEffect(() => onPlayback(id, playback), [onPlayback, id, playback]);
  useEffect(() => () => onPlayback(id, null), [onPlayback, id]);
  return (
    <div ref={box}>
      <Fitted {...fitted} still={false} interactive />
    </div>
  );
}

export function VisualPage({ proto, item }: { proto: Prototype; item: Artifact }) {
  const index = data(useManifest());
  const prototype = index?.prototypes.find(p => p.studioId === proto.studioId);
  const visual = index?.visuals.find(
    v => v.prototypeStudioId === proto.studioId && v.versions.some(version => version.path === item.path),
  );
  if (!prototype || !visual) return null;
  return <VisualDetail key={visual.id} prototype={prototype} visual={visual} item={item} proto={proto} />;
}

// ─── A visual ─────────────────────────────────────────────────────────────────────────────────────────────────────────

// A choice remembered in this browser, such as whether the versions panel is open.
function useRemembered(key: string, initial: boolean) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : stored === 'true';
    } catch {
      return initial;
    }
  });
  const change = (next: boolean) => {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {}
  };
  return [value, change] as const;
}

// A size remembered in this browser, such as the versions panel's height.
function useRememberedSize(key: string, initial: number) {
  const [value, setValue] = useState(() => {
    try {
      const stored = Number(localStorage.getItem(key));
      return Number.isFinite(stored) && stored > 0 ? stored : initial;
    } catch {
      return initial;
    }
  });
  const remember = (next: number) => {
    try {
      localStorage.setItem(key, String(Math.round(next)));
    } catch {}
  };
  return [value, setValue, remember] as const;
}

const quiet =
  'grid shrink-0 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none';

// A control's tooltip: what it does, and its key when it has one.
function Tip({ label, keys, children }: { label: string; keys?: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side='top'>
        {label}
        {keys && <Kbd>{keys}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

// The sheet for writing one version's direction, the note on what to change in the version after it. It opens above the
// panel; saving with ⌘↵ also copies a prompt for the agent to make the next version from that one.
function DirectionSheet({
  prototype,
  visual,
  from,
  end,
  onClose,
  onSave,
}: {
  prototype: VisualPrototype;
  visual: Visual;
  from: VisualVersion;
  /** The pill it opens from is at the strip's end, so it lines up with that edge. */
  end: boolean;
  onClose: () => void;
  onSave: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState(from.direction ?? '');
  useEffect(() => setNote(from.direction ?? ''), [from.studioId, from.direction]);
  // It closes on Esc, its close button, or a click anywhere outside it. A click on what opened a direction is left to
  // that control, which toggles it.
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target || sheet.current?.contains(target) || target.closest('[data-direction-trigger]')) return;
      onClose();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onClose]);
  const next = nextName(visual);
  const name = versionName(from);
  const prompt = (text: string) => nextPrompt(prototype, visual, from, text);
  const save = async (copy: boolean) => {
    const text = note.trim();
    if (text !== (from.direction ?? '')) await onSave(text);
    if (copy)
      await navigator.clipboard
        .writeText(prompt(text))
        .then(() => toast.add({ title: `Prompt for ${next} copied`, description: 'Paste it to your agent.' }));
    onClose();
  };
  // A composer rather than a form: the note is the sheet, and its placeholder says what it's for and which version it's
  // about, so it needs no title or explanation. Saving is quiet; copying the prompt (which saves too) is the one to reach
  // for, and ⌘↵ does it. Esc, or a click outside, leaves without saving.
  return (
    <div
      ref={sheet}
      role='dialog'
      aria-label={`Direction for ${name}`}
      className={cn(
        'absolute bottom-full z-20 mb-3 w-[min(400px,calc(100vw-32px))] overflow-hidden rounded-xl surface-overlay animate-in fade-in-0 zoom-in-95 duration-150 ease-out motion-reduce:animate-none',
        end ? 'right-0 origin-bottom-right' : 'left-1/2 -translate-x-1/2 origin-bottom',
      )}
    >
      <Textarea
        autoFocus
        aria-label={`Direction for ${name}`}
        value={note}
        onChange={e => setNote(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void save(true);
        }}
        placeholder={`What should change from ${name}?`}
        className='max-h-[240px] min-h-[96px] resize-none rounded-none border-0 bg-transparent px-4 pt-3.5 pb-2 text-sm leading-relaxed shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent'
      />
      <div className='flex items-center justify-end gap-1 px-2.5 pb-2.5'>
        <Button variant='ghost' size='sm' className='text-muted-foreground' onClick={() => void save(false)}>
          Save
        </Button>
        <Button variant='secondary' size='sm' onClick={() => void save(true)}>
          Copy prompt <Kbd>⌘↵</Kbd>
        </Button>
      </div>
    </div>
  );
}

// The versions panel, built like an effect chain: each version is a card (a title bar over its thumbnail), the one on
// stage carries its own tools in its title bar, and a version's direction for the next one is a note in its title bar. The newest version leads; older ones run to
// the right. A filter narrows the chain, and any version folds to a strip (rejected ones start folded).
//
// The panel's height, in pixels: where it opens, its smallest, and its largest (also kept under 45% of the window).
const PANEL_DEFAULT = 200;
const PANEL_MIN = 160;
const PANEL_MAX = 360;
// Its toolbar, the chain's room above and below its devices, and a device's title bar.
const TOOLBAR = 30;
const CHAIN_PAD = 8;
const TITLE = 24;
// A folded version's width, and every open card's least width: the same for all, so the one on stage is marked by its
// outline alone and its tools still fit when the panel is small.
const FOLDED = 28;
const CARD_MIN = 156;
// How long the pointer rests on a chip in the folded line before its preview shows.
const PEEK_DELAY = 700;
// Every card in the chain (a version, or a folded one) has the same frame and title bar, so the chain
// reads as one row of equal parts.
const CARD =
  'flex shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-card outline-none transition-colors';
const CARD_TITLE = 'flex shrink-0 items-center gap-1.5 border-b border-border px-2';

// The toolbar's status chips, one per status with its count. They filter: clicking one shows only the versions with that
// status (the one on stage and a pinned one always show), and clicking it again shows them all. Remembered per browser.
const CHIPS: { status: Status; label: string }[] = [
  { status: 'exploring', label: 'In the running' },
  { status: 'selected', label: 'Picked' },
  { status: 'rejected', label: 'Rejected' },
];

function useStatusFilter() {
  const key = 'visuals:versions-only';
  const [only, setOnly] = useState<Status | null>(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored && (STATUSES as readonly string[]).includes(stored) ? (stored as Status) : null;
    } catch {
      return null;
    }
  });
  const choose = (status: Status) =>
    setOnly(was => {
      const next = was === status ? null : status;
      try {
        if (next) localStorage.setItem(key, next);
        else localStorage.removeItem(key);
      } catch {}
      return next;
    });
  return [only, choose] as const;
}

// The live version, on its card's title bar: a globe, as in the page's header and on its chip.
function LiveGlyph({ version }: { version: VisualVersion }) {
  if (!version.live) return null;
  const label = `Live on ${version.live}`;
  return (
    <Tip label={label}>
      <span role='img' aria-label={label} className='grid size-4 shrink-0 place-items-center text-foreground'>
        <HugeiconsIcon icon={Globe02Icon} size={12} />
      </span>
    </Tip>
  );
}

// A version saved to the cloud, on its card's title bar: a cloud, or an alert once it has been redrawn since.
function SavedGlyph({ prototype, version }: { prototype: VisualPrototype; version: VisualVersion }) {
  const saved = prototype.saved.filter(entry => entry.version === version.studioId);
  if (!saved.length) return null;
  const changed = saved.some(entry => entry.changed);
  const label = changed
    ? `Saved to cloud, then redrawn: ${saved.length === 1 ? 'its export no longer matches' : 'some exports no longer match'}`
    : `Saved to cloud (${saved.length} ${saved.length === 1 ? 'file' : 'files'})`;
  return (
    <Tip label={label}>
      <span
        role='img'
        aria-label={label}
        className={cn('grid size-4 shrink-0 place-items-center', changed ? 'text-foreground' : 'text-muted-foreground')}
      >
        <HugeiconsIcon icon={changed ? Alert02Icon : CloudIcon} size={11} />
      </span>
    </Tip>
  );
}

function Versions({
  prototype,
  visual,
  proto,
  current,
  pinned,
  editable,
  onCompare,
  onCompareWith,
  onSetStatus,
  directing,
  onDirecting,
  onFlag,
  onPick,
}: {
  prototype: VisualPrototype;
  visual: Visual;
  proto: Prototype;
  current: VisualVersion;
  pinned?: VisualVersion;
  editable: boolean;
  /** Pins the version on stage to compare with the next one picked, or stops comparing. */
  onCompare: () => void;
  /** Pins this version beside the one on stage. */
  onCompareWith: (version: VisualVersion) => void;
  onSetStatus: (version: VisualVersion, status: Status) => void;
  /** The version whose direction is being written on the stage, if any. Opening one opens that version on the stage. */
  directing: string | null;
  onDirecting: (studioId: string | null) => void;
  onFlag: (status: Status) => void;
  onPick: (version: VisualVersion) => void;
}) {
  const [open, setOpen] = useRemembered('visuals:versions', true);
  const manifest = useManifest();
  const canvases = canvasesOf(proto);
  const versions = visual.versions;
  const [only, chooseStatus] = useStatusFilter();
  // Folding is per version and lasts while you're here: rejected versions start folded, and any can be folded or opened.
  const [foldedIds, setFoldedIds] = useState<Record<string, boolean>>({});
  const isFolded = (v: VisualVersion) =>
    v.studioId !== current.studioId &&
    v.studioId !== pinned?.studioId &&
    (foldedIds[v.studioId] ?? v.status === 'rejected');
  const toggleFold = (v: VisualVersion) => setFoldedIds(was => ({ ...was, [v.studioId]: !isFolded(v) }));
  const canFold = (v: VisualVersion) => v.studioId !== current.studioId && v.studioId !== pinned?.studioId;
  // The open panel's height: drag its top edge (or focus it and use the arrow keys) to give the chain more room while
  // reviewing, within bounds; double-click it to go back to where it opens. Everything in the chain grows with it.
  const [height, setHeight, rememberHeight] = useRememberedSize('visuals:versions-height', PANEL_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const panelMax = () => Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.round(window.innerHeight * 0.45)));
  const resize = (next: number) => {
    const clamped = Math.min(panelMax(), Math.max(PANEL_MIN, Math.round(next)));
    setHeight(clamped);
    return clamped;
  };
  const chain = useRef<HTMLOListElement>(null);
  // Keep the version on stage in view as you step, by scrolling the chain sideways only. (scrollIntoView would also scroll
  // the panel's clipping layer, and with the panel folded that pushes its one line out of sight.)
  useLayoutEffect(() => {
    const list = chain.current;
    const card = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!open || !list || !card) return;
    const left = card.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    const right = left + card.offsetWidth;
    if (left < list.scrollLeft + 12) list.scrollLeft = left - 12;
    else if (right > list.scrollLeft + list.clientWidth - 12) list.scrollLeft = right - list.clientWidth + 12;
  }, [current.studioId, open]);
  const shownHeight = Math.max(PANEL_MIN, Math.min(height, typeof window === 'undefined' ? height : panelMax()));
  // Everything in the chain is sized from the thumbnails' height, so it scales as one visual rather than reflowing.
  const H = Math.max(40, shownHeight - TOOLBAR - CHAIN_PAD * 2 - TITLE - 2);
  // The even gap between cards, scaled with them.
  const gap = Math.round(Math.min(14, Math.max(8, H * 0.08)));
  const copy = (text: string, title: string) =>
    void navigator.clipboard.writeText(text).then(() => toast.add({ title }));
  const keep = (v: VisualVersion) => !only || v.status === only;
  // Newest first. A version the filter hides still shows when it's on stage or pinned.
  const ordered = [...versions].reverse();
  const shown = ordered.filter(v => keep(v) || v.studioId === current.studioId || v.studioId === pinned?.studioId);
  const name = versionName(current);

  const tools = (
    <div className='flex items-center' role='group' aria-label={`Flag ${name}`}>
      {FLAGS.map(flag => {
        const on = current.status === flag.status;
        return (
          <Tip key={flag.status} label={flag.label} keys={flag.key}>
            <button
              type='button'
              aria-pressed={on}
              aria-label={flag.label}
              disabled={!editable}
              onClick={event => {
                event.stopPropagation();
                onFlag(on ? 'exploring' : flag.status);
              }}
              className={cn(quiet, 'size-5')}
            >
              {on ? <SetFlag status={flag.status} /> : <HugeiconsIcon icon={flag.icon} size={13} strokeWidth={1.5} />}
            </button>
          </Tip>
        );
      })}
      {versions.length > 1 && (
        // Compare changes the view, not the version, so it sits apart from the flags.
        <span aria-hidden className='mx-1 h-3.5 w-px shrink-0 bg-border' />
      )}
      {versions.length > 1 && (
        <Tip label={pinned ? `Stop comparing with ${versionName(pinned)}` : 'Compare'} keys={pinned ? 'Esc' : 'C'}>
          <button
            type='button'
            aria-pressed={Boolean(pinned)}
            aria-label={pinned ? 'Stop comparing' : 'Compare'}
            onClick={event => {
              event.stopPropagation();
              onCompare();
            }}
            className={cn(quiet, 'size-5', pinned && 'bg-muted text-foreground')}
          >
            <HugeiconsIcon icon={LayoutTwoColumnIcon} size={13} strokeWidth={pinned ? 2 : 1.5} />
          </button>
        </Tip>
      )}
    </div>
  );

  const exportVersion = (version: VisualVersion, destination: 'download' | 'save') =>
    requestExport({
      destination,
      prototype,
      versions: [version.studioId],
      label: `${visualName(visual)} ${versionName(version)}`,
      onView: () => void navigate(exportsLink(prototype) as never),
    });
  const navigate = useNavigate();
  // A version's right-click menu, the same on its card and on its chip in the folded line.
  const menuFor = (version: VisualVersion) => {
    const on = version.studioId === current.studioId;
    const held = version.studioId === pinned?.studioId;
    const folded = isFolded(version);
    const label = `${versionName(version)} · ${labelOf(version)}`;
    const link = () =>
      copy(
        new URL(import.meta.env.BASE_URL.replace(/\/$/, '') + versionHref(visual, version), window.location.origin)
          .href,
        'Link copied',
      );
    // Three groups, each with icons: looking at it (open, compare, fold), deciding about it (pick, reject, direction), and
    // taking it somewhere (an image to this computer or the cloud, a canvas, a link).
    return (
      <ContextMenuContent className='min-w-48'>
        {/* A label belongs to a group in Base UI's menus. */}
        <ContextMenuGroup>
          <ContextMenuLabel>{label}</ContextMenuLabel>
        </ContextMenuGroup>
        {!on && (
          <ContextMenuGroup>
            <ContextMenuItem onClick={() => onPick(version)}>
              <HugeiconsIcon icon={ViewIcon} />
              Open
            </ContextMenuItem>
            <ContextMenuItem onClick={() => onCompareWith(version)}>
              <HugeiconsIcon icon={LayoutTwoColumnIcon} />
              Compare with {name}
            </ContextMenuItem>
            {!held && (
              <ContextMenuItem onClick={() => toggleFold(version)}>
                <HugeiconsIcon icon={folded ? ArrowExpand01Icon : ArrowShrink01Icon} />
                {folded ? 'Unfold' : 'Fold'}
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
        )}
        {editable && (
          <>
            {!on && <ContextMenuSeparator />}
            <ContextMenuGroup>
              {FLAGS.map(flag => (
                // Checked shows as the flag's own filled glyph, as on the card, not a tick at the end: the tick's room
                // pushed the shortcut out of line with the other items'.
                <ContextMenuCheckboxItem
                  key={flag.status}
                  checked={version.status === flag.status}
                  onCheckedChange={checked => onSetStatus(version, checked ? flag.status : 'exploring')}
                  className='pr-1.5 [&>span:first-child]:hidden'
                >
                  {version.status === flag.status ? (
                    <SetFlag status={flag.status} />
                  ) : (
                    <HugeiconsIcon icon={flag.icon} />
                  )}
                  {flag.label}
                  {on && <ContextMenuShortcut>{flag.key}</ContextMenuShortcut>}
                </ContextMenuCheckboxItem>
              ))}
              <ContextMenuItem onClick={() => onDirecting(version.studioId)}>
                <HugeiconsIcon icon={Note01Icon} />
                {version.direction ? 'Edit direction' : 'Add direction'}
                {on && <ContextMenuShortcut>D</ContextMenuShortcut>}
              </ContextMenuItem>
            </ContextMenuGroup>
          </>
        )}
        <ContextMenuSeparator />
        <ContextMenuGroup>
          {canExport() && (
            // An image of this version at each of its formats, picked or not, through the Export dialog
            // (ExportDialog.tsx): to this computer, or to the cloud with the prototype's exports.
            <>
              <ContextMenuItem onClick={() => exportVersion(version, 'download')}>
                <HugeiconsIcon icon={Download01Icon} />
                Download
              </ContextMenuItem>
              {canSave() && editable && (
                <ContextMenuItem onClick={() => exportVersion(version, 'save')}>
                  <HugeiconsIcon icon={CloudUploadIcon} />
                  Save to cloud
                </ContextMenuItem>
              )}
            </>
          )}
          {editable && canvases && (
            // Puts the version on a canvas to review it beside others (canvas.ts).
            <ContextMenuSub>
              <ContextMenuSubTrigger>
                <HugeiconsIcon icon={CanvasIcon} />
                Add to canvas
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className='min-w-40'>
                {canvases.map(canvas => (
                  <ContextMenuItem
                    key={canvas.path}
                    onClick={() => void addVersionToCanvas(manifest, proto, visual, version, canvas)}
                  >
                    {artifactLabel(canvas.path)}
                  </ContextMenuItem>
                ))}
                {canvases.length > 0 && <ContextMenuSeparator />}
                <ContextMenuItem onClick={() => void addVersionToCanvas(manifest, proto, visual, version)}>
                  New canvas
                </ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
          )}
          <ContextMenuItem onClick={link}>
            <HugeiconsIcon icon={Link01Icon} />
            Copy link
          </ContextMenuItem>
        </ContextMenuGroup>
      </ContextMenuContent>
    );
  };

  return (
    // Both states stay mounted: the panel's height eases between them while each fades, so opening and closing it
    // doesn't jump. The hidden one is inert.
    <section
      aria-label='Versions'
      className={cn(
        'relative shrink-0 border-t border-border',
        !dragging && 'transition-[height] duration-150 ease-out motion-reduce:transition-none',
      )}
      style={{ height: (open ? shownHeight : 32) + 1 }}
    >
      {/* The resize handle, the same as the sidebar's (SectionNav): a thin strip over the top border that lights the border
          on hover, focus and while dragging; the resize cursor holds everywhere while dragging; double-click resets; arrows
          step (Shift for more), Home and End go to the limits, Enter resets. */}
      {open && (
        <div
          role='separator'
          aria-orientation='horizontal'
          aria-label='Resize versions'
          aria-valuemin={PANEL_MIN}
          aria-valuemax={PANEL_MAX}
          aria-valuenow={shownHeight}
          title='Drag to resize. Double-click to reset.'
          tabIndex={0}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault();
            const start = { y: event.clientY, height: shownHeight };
            setDragging(true);
            document.body.style.cursor = 'row-resize';
            document.body.style.userSelect = 'none';
            const move = (e: PointerEvent) => resize(start.height + start.y - e.clientY);
            const up = (e: PointerEvent) => {
              rememberHeight(resize(start.height + start.y - e.clientY));
              setDragging(false);
              document.body.style.cursor = '';
              document.body.style.userSelect = '';
              window.removeEventListener('pointermove', move);
              window.removeEventListener('pointerup', up);
              window.removeEventListener('pointercancel', up);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
          }}
          onDoubleClick={() => rememberHeight(resize(PANEL_DEFAULT))}
          onKeyDown={event => {
            const step = event.shiftKey ? 24 : 8;
            const next = {
              ArrowUp: shownHeight + step,
              ArrowDown: shownHeight - step,
              Home: PANEL_MIN,
              End: PANEL_MAX,
              Enter: PANEL_DEFAULT,
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            event.stopPropagation();
            rememberHeight(resize(next));
          }}
          className={cn(
            'absolute inset-x-0 top-0 z-10 h-1.5 -translate-y-1/2 cursor-row-resize touch-none',
            'after:absolute after:inset-x-0 after:top-1/2 after:h-px after:transition-colors',
            'hover:after:bg-ring focus-visible:outline-none focus-visible:after:bg-ring',
            dragging && 'after:bg-ring',
          )}
        />
      )}
      <div className='absolute inset-0 overflow-hidden'>
        {/* Folded: one line that still does the job. The version on stage in a fixed slot (so nothing after it moves when
            its status changes) with its tools, then a chip per version, newest first: hover one for a preview, click to
            open it, right-click for its menu. */}
        <div
          inert={open}
          className={cn(
            'absolute inset-x-0 top-0 transition-opacity duration-150 motion-reduce:transition-none',
            open ? 'opacity-0' : 'opacity-100 delay-75',
          )}
        >
          <div className='flex h-8 items-center gap-2 px-2'>
            <Tip label='Show versions'>
              <button
                type='button'
                aria-expanded={false}
                aria-label='Show versions'
                onClick={() => setOpen(true)}
                className={cn(quiet, 'size-6')}
              >
                <HugeiconsIcon icon={ArrowDown01Icon} size={14} className='rotate-180' />
              </button>
            </Tip>
            <span className='flex w-[128px] shrink-0 items-center gap-1.5'>
              <span className='text-xs font-semibold text-foreground tabular-nums'>{name}</span>
              <span className='truncate text-xs text-muted-foreground'>{labelOf(current)}</span>
            </span>
            {tools}
            <span aria-hidden className='mx-1 h-4 w-px shrink-0 bg-border' />
            <ol
              aria-label='Versions'
              className='-my-1 flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]'
              onWheel={e => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
              }}
            >
              {/* Previews wait for a pause on a chip and don't chain from one chip to the next, so clicking back and forth
                  stays quick; resting on a chip still shows it. */}
              <TooltipProvider delay={PEEK_DELAY} timeout={0}>
                {ordered.map(v => {
                  const on = v.studioId === current.studioId;
                  const format = FORMATS[v.format];
                  const peek = { width: 176, height: (176 * format.height) / format.width };
                  return (
                    <li key={v.studioId} className='flex shrink-0'>
                      <ContextMenu>
                        <ContextMenuTrigger className='flex'>
                          <Tooltip>
                            <TooltipTrigger
                              closeOnClick
                              render={
                                <button
                                  type='button'
                                  aria-current={on ? 'true' : undefined}
                                  aria-label={`${versionName(v)}, ${labelOf(v)}`}
                                  onClick={() => !on && onPick(v)}
                                  className={cn(
                                    'flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] leading-[16px] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                                    on
                                      ? 'bg-muted font-medium text-foreground ring-1 ring-foreground/20'
                                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                  )}
                                >
                                  <StatusGlyph status={v.status} size={9} className='shrink-0' />
                                  {versionName(v)}
                                  {v.live && <HugeiconsIcon icon={Globe02Icon} size={11} className='shrink-0' />}
                                </button>
                              }
                            />
                            <TooltipContent
                              side='top'
                              className='w-[192px] max-w-none flex-col items-stretch gap-1.5 p-2'
                            >
                              {!open && (
                                <Fitted
                                  visual={visual}
                                  version={v}
                                  proto={proto}
                                  box={peek}
                                  still
                                  className='rounded-sm ring-0'
                                />
                              )}
                              <span className='flex items-center gap-1.5'>
                                <span className='font-medium tabular-nums'>{versionName(v)}</span>
                                <span className='opacity-70'>{labelOf(v)}</span>
                              </span>
                              {v.direction && <span className='leading-snug opacity-80'>Next: {v.direction}</span>}
                            </TooltipContent>
                          </Tooltip>
                        </ContextMenuTrigger>
                        {menuFor(v)}
                      </ContextMenu>
                    </li>
                  );
                })}
              </TooltipProvider>
            </ol>
          </div>
        </div>
        {/* Open: a toolbar over the chain. */}
        <div
          inert={!open}
          className={cn(
            'absolute inset-x-0 top-0 transition-opacity duration-150 motion-reduce:transition-none',
            open ? 'opacity-100 delay-75' : 'opacity-0',
          )}
        >
          <div className='flex items-center gap-2 px-2' style={{ height: TOOLBAR }}>
            <Tip label='Hide versions'>
              <button
                type='button'
                aria-expanded
                aria-label='Hide versions'
                onClick={() => setOpen(false)}
                className={cn(quiet, 'size-6')}
              >
                <HugeiconsIcon icon={ArrowDown01Icon} size={14} />
              </button>
            </Tip>
            <span className='text-xs font-medium text-foreground'>Versions</span>
            <span className='text-xs text-muted-foreground tabular-nums'>
              {shown.length === versions.length ? versions.length : `${shown.length} of ${versions.length}`}
            </span>
            <div role='group' aria-label='Filter versions by status' className='ml-auto flex items-center gap-0.5'>
              {CHIPS.map(chip => {
                const count = versions.filter(v => v.status === chip.status).length;
                const active = only === chip.status;
                return (
                  <Tip key={chip.status} label={active ? 'Show all versions' : `Show only ${chip.label.toLowerCase()}`}>
                    <Toggle
                      size='sm'
                      pressed={active}
                      disabled={!count && !active}
                      onPressedChange={() => chooseStatus(chip.status)}
                      className={cn(
                        "h-6 min-w-6 gap-1.5 rounded-md px-2 text-[11px] leading-[16px] font-normal [&_svg:not([class*='size-'])]:size-3",
                        active
                          ? 'text-foreground ring-1 ring-foreground/15'
                          : only
                            ? 'text-muted-foreground/70'
                            : 'text-foreground',
                      )}
                    >
                      <StatusGlyph status={chip.status} size={10} className='shrink-0' />
                      <span className='max-sm:sr-only'>{chip.label}</span>
                      <span className='text-muted-foreground tabular-nums'>{count}</span>
                    </Toggle>
                  </Tip>
                );
              })}
            </div>
          </div>
          <ol
            ref={chain}
            aria-label='Versions, newest first'
            onWheel={e => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
            }}
            className='flex min-w-0 items-start overflow-x-auto px-3 [scrollbar-width:thin]'
            style={{ height: shownHeight - TOOLBAR, paddingTop: CHAIN_PAD, gap }}
          >
            {shown.map(version => {
              const format = FORMATS[version.format];
              const on = version.studioId === current.studioId;
              const held = version.studioId === pinned?.studioId;
              const folded = isFolded(version);
              const label = `${versionName(version)}, ${labelOf(version)}`;
              const thumbWidth = (H * format.width) / format.height;
              return (
                <li key={version.studioId} className='flex shrink-0 items-start'>
                  <ContextMenu>
                    <ContextMenuTrigger className='flex'>
                      {folded ? (
                        // A folded version: the same card, narrow, with its name on its side. Its title bar's arrow points
                        // the way it opens; clicking anywhere on it unfolds it.
                        <Tip label={`Unfold ${versionName(version)} (${labelOf(version).toLowerCase()})`}>
                          <button
                            type='button'
                            aria-label={`${label}, folded. Unfold`}
                            aria-expanded={false}
                            onClick={() => toggleFold(version)}
                            className={cn(
                              CARD,
                              'group items-center text-muted-foreground hover:border-foreground/30 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                            )}
                            style={{ width: FOLDED }}
                          >
                            <span className={cn(CARD_TITLE, 'w-full justify-center px-0')} style={{ height: TITLE }}>
                              <HugeiconsIcon icon={ArrowDown01Icon} size={12} className='-rotate-90' />
                            </span>
                            <span
                              className='flex w-full flex-col items-center gap-1.5 bg-muted/40 pt-2'
                              style={{ height: H }}
                            >
                              <StatusGlyph status={version.status} size={10} className='shrink-0' />
                              <span className='text-[11px] leading-[16px] tabular-nums [writing-mode:vertical-rl]'>
                                {versionName(version)}
                              </span>
                            </span>
                          </button>
                        </Tip>
                      ) : (
                        // A version: one card, a title bar over its thumbnail. The one on stage is outlined and carries its
                        // tools; every card keeps the same shape, so nothing appears or disappears around it.
                        <div
                          aria-current={on ? 'true' : undefined}
                          className={cn(
                            CARD,
                            on || held ? 'border-foreground/45 shadow-sm' : 'hover:border-foreground/30',
                          )}
                          style={{ width: Math.max(thumbWidth, CARD_MIN) + 2 }}
                        >
                          {/* The one on stage reads as selected the way a row in the navigation does: a tinted title bar. */}
                          <div className={cn(CARD_TITLE, (on || held) && 'bg-muted')} style={{ height: TITLE }}>
                            {canFold(version) && (
                              <Tip label={`Fold ${versionName(version)}`}>
                                <button
                                  type='button'
                                  aria-label={`Fold ${versionName(version)}`}
                                  aria-expanded
                                  onClick={() => toggleFold(version)}
                                  className={cn(quiet, '-ml-1 size-5')}
                                >
                                  <HugeiconsIcon icon={ArrowDown01Icon} size={12} />
                                </button>
                              </Tip>
                            )}
                            {/* The one on stage shows its status in its flags instead. */}
                            {!on && <StatusGlyph status={version.status} size={10} className='shrink-0' />}
                            <span
                              className={cn(
                                'text-xs tabular-nums',
                                on ? 'font-semibold text-foreground' : 'text-muted-foreground',
                              )}
                            >
                              {versionName(version)}
                            </span>
                            {held && <span className='text-[11px] leading-[16px] text-muted-foreground'>pinned</span>}
                            <LiveGlyph version={version} />
                            <SavedGlyph prototype={prototype} version={version} />
                            {version.direction && (
                              // Its direction for the next version: read it on hover, edit it on click.
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <button
                                      type='button'
                                      data-direction-trigger
                                      disabled={!editable}
                                      onClick={() =>
                                        onDirecting(directing === version.studioId ? null : version.studioId)
                                      }
                                      aria-label={`Direction for ${versionName(version)}: ${version.direction}`}
                                      className={cn(
                                        quiet,
                                        'size-5',
                                        directing === version.studioId && 'bg-muted text-foreground',
                                      )}
                                    >
                                      <HugeiconsIcon icon={Note01Icon} size={12} />
                                    </button>
                                  }
                                />
                                <TooltipContent side='top' className='flex-col items-start gap-0.5'>
                                  <span className='opacity-70'>Direction for {versionName(version)}</span>
                                  <span className='leading-snug'>{version.direction}</span>
                                </TooltipContent>
                              </Tooltip>
                            )}
                            {on && <div className='-mr-1 ml-auto'>{tools}</div>}
                          </div>
                          <button
                            type='button'
                            aria-label={label}
                            onClick={() => !on && onPick(version)}
                            className='flex justify-center bg-muted/40 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
                            style={{ height: H }}
                          >
                            <Fitted
                              visual={visual}
                              version={version}
                              proto={proto}
                              box={{ width: thumbWidth, height: H }}
                              still
                              className={cn(
                                'rounded-none bg-transparent ring-0',
                                version.status === 'rejected' && 'opacity-50 grayscale',
                              )}
                            />
                          </button>
                        </div>
                      )}
                    </ContextMenuTrigger>
                    {menuFor(version)}
                  </ContextMenu>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}

// Where the visual is in use, and the step that changes it. The live version (its defineVisual `live`) is what the design
// system and the site draw now; the pick can be ahead of it while a new direction is explored. On the live version: a
// Live mark naming where. On any other: a link back to the live one. On the pick, while it isn't live: Put to use, which
// copies the job for your agent (putToUsePrompt), since moving a drawing into the system is code.
function InUse({
  prototype,
  visual,
  version,
  visualType,
  editable,
}: {
  prototype: VisualPrototype;
  visual: Visual;
  version: VisualVersion;
  visualType?: VisualType;
  editable: boolean;
}) {
  const navigate = useNavigate();
  const live = visual.live;
  const name = versionName(version);
  if (live?.studioId === version.studioId)
    return (
      <Tip label={`${name} is what ${live.live} shows now`}>
        <span className='mr-1 inline-flex h-7 max-w-[20rem] items-center gap-1.5 rounded-md px-2 text-xs text-foreground'>
          <HugeiconsIcon icon={Globe02Icon} size={13} className='shrink-0' />
          <span className='font-medium'>Live</span>
          <span className='truncate text-muted-foreground max-sm:hidden'>on {live.live}</span>
        </span>
      </Tip>
    );
  const promote = editable && version.status === 'selected';
  return (
    <>
      {live && (
        <Tip label={`Open ${versionName(live)}, what ${live.live} shows now`}>
          <button
            type='button'
            onClick={() => void navigate({ to: versionHref(visual, live) as never })}
            className='mr-1 inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring'
          >
            <HugeiconsIcon icon={Globe02Icon} size={13} className='shrink-0' />
            <span>
              {versionName(live)}
              <span className='max-sm:sr-only'> is live</span>
            </span>
          </button>
        </Tip>
      )}
      {promote && (
        <Tip
          label={
            live
              ? `Replace ${versionName(live)} on ${live.live} with ${name}`
              : visualType
                ? `Put ${name} where a ${visualType.label.toLowerCase()} ships`
                : `Put ${name} where it’s for`
          }
        >
          <Button
            size='sm'
            className='mr-1'
            onClick={() =>
              void navigator.clipboard
                .writeText(putToUsePrompt(prototype, visual, version, visualType))
                .then(() => toast.add({ title: `Prompt copied. Your agent puts ${name} to use.` }))
            }
          >
            Put to use
          </Button>
        </Tip>
      )}
    </>
  );
}

/** Saves the version on the stage to the cloud, and says where it stands there: not saved (a plain cloud), saved and up
 * to date (a cloud with a tick), or changed since it was saved (a dot: its drawing differs from the saved images', as
 * when it was edited in place rather than as a new version, and saving again brings them up to date). The same
 * fingerprint marks the file "changed since" on the Exports page, so the two always agree. */
function SaveToCloud({
  prototype,
  visual,
  version,
}: {
  prototype: VisualPrototype;
  visual: Visual;
  version: VisualVersion;
}) {
  const navigate = useNavigate();
  const saved = prototype.saved.filter(entry => entry.version === version.studioId);
  const changed = saved.some(entry => entry.changed);
  const last = saved
    .map(entry => entry.saved)
    .sort()
    .at(-1);
  const name = versionName(version);
  const label = !saved.length
    ? `Save ${name} to cloud`
    : changed
      ? `${name} changed since it was saved · Save again`
      : `Saved to cloud · ${new Date(last!).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  return (
    <Tip label={label}>
      <Button
        variant='ghost'
        size='icon-sm'
        aria-label={label}
        className='relative'
        onClick={() =>
          requestExport({
            destination: 'save',
            prototype,
            versions: [version.studioId],
            label: `${visualName(visual)} ${name}`,
            onView: () => void navigate(exportsLink(prototype, visual) as never),
          })
        }
      >
        <HugeiconsIcon icon={saved.length && !changed ? CloudSavingDone01Icon : CloudUploadIcon} />
        {changed && <span aria-hidden className='absolute top-1 right-1 size-1.5 rounded-full bg-foreground' />}
      </Button>
    </Tip>
  );
}

function VisualDetail({
  prototype,
  visual,
  item,
  proto,
}: {
  prototype: VisualPrototype;
  visual: Visual;
  item: Artifact;
  proto: Prototype;
}) {
  const manifest = useManifest();
  const index = data(manifest)!;
  const me = useMe();
  const navigate = useNavigate();
  const persist = useSave(proto);
  // Flags and directions show at once: a change is applied here while it's written to the version's file, and dropped
  // once the manifest says the same.
  const [pending, setPending] = useState<Record<string, { status?: Status; direction?: string }>>({});
  useEffect(() => {
    setPending(was => {
      const left = Object.entries(was).filter(([id, change]) => {
        const real = visual.versions.find(v => v.studioId === id);
        return (
          real &&
          ((change.status && change.status !== real.status) ||
            (change.direction !== undefined && change.direction !== (real.direction ?? '')))
        );
      });
      return left.length === Object.keys(was).length ? was : Object.fromEntries(left);
    });
  }, [visual]);
  const save = (studioId: string, change: { status?: Status; direction?: string }) => {
    setPending(was => {
      const next = { ...was, [studioId]: { ...was[studioId], ...change } };
      // Picking a version puts the visual's previous pick back in the running, as the route does.
      if (change.status === 'selected')
        for (const v of visual.versions)
          if (v.studioId !== studioId && (was[v.studioId]?.status ?? v.status) === 'selected')
            next[v.studioId] = { ...next[v.studioId], status: 'exploring' };
      return next;
    });
    // A change that couldn't be written goes back to what's on disk.
    return persist(studioId, change).then(saved => {
      if (!saved) setPending({});
    });
  };
  const versions = visual.versions.map(v => (pending[v.studioId] ? { ...v, ...pending[v.studioId] } : v));
  const shownVisual = {
    ...visual,
    versions,
    selected: versions.find(v => v.status === 'selected') ?? null,
    live: versions.find(v => v.live) ?? null,
  };
  const current = versions.find(v => v.path === item.path)!;
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [directing, setDirecting] = useState<string | null>(null);
  const [stage, size] = useSize<HTMLDivElement>();
  const [playbacks, setPlaybacks] = useState<Record<string, Playback | null>>({});
  const onPlayback = useCallback(
    (id: string, playback: Playback | null) =>
      setPlaybacks(was => (was[id] === playback ? was : { ...was, [id]: playback })),
    [],
  );
  const pinned = versions.find(v => v.studioId === pinnedId);
  const editable = import.meta.env.DEV && canChangePrototype(proto, me);
  // The format the stage draws at, kept in the page's address (?format=) so a link opens on it and stepping between
  // versions keeps it. A version without that format is drawn at its first.
  const asked = new URLSearchParams(useRouterState({ select: state => state.location.searchStr })).get(
    'format',
  ) as FormatId | null;
  const atFor = (version: VisualVersion) => (asked && version.formats.includes(asked) ? asked : version.format);
  const open = (version: VisualVersion) =>
    void navigate({ to: versionHref(visual, version) as never, search: (asked ? { format: asked } : {}) as never });
  // A direction is written on the stage, from the version it shows: opening another version's brings it to the stage.
  const direct = (studioId: string | null) => {
    const version = studioId ? versions.find(v => v.studioId === studioId) : undefined;
    if (version && version.studioId !== current.studioId) open(version);
    setDirecting(studioId);
  };
  const showFormat = (format: FormatId) =>
    void navigate({
      to: versionHref(visual, current) as never,
      search: (format === current.format ? {} : { format }) as never,
      replace: true,
    });
  // Stepping follows the chain, newest first, so → goes to an older version and ← to a newer one. It skips rejected
  // versions; picking one in the chain still opens it. It stops at either end rather than wrapping, so reaching the
  // newest or the oldest says you've been through them all.
  const stops = [...versions].reverse().filter(v => v.status !== 'rejected' || v === current);
  const at = stops.indexOf(current);
  const newest = at <= 0;
  const oldest = at === stops.length - 1;
  const step = (by: number) => {
    const next = stops[at + by];
    if (next) open(next);
  };
  const flag = (status: Status) => {
    if (editable && status !== current.status) void save(current.studioId, { status });
  };
  const compare = () => setPinnedId(pinned ? null : current.studioId);
  // The routine is on keys, unless you're typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, [contenteditable]') || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const key = event.key.toLowerCase();
      const flagged = FLAGS.find(f => f.key.toLowerCase() === key);
      if (key === 'arrowright') step(1);
      else if (key === 'arrowleft') step(-1);
      else if (flagged) flag(current.status === flagged.status ? 'exploring' : flagged.status);
      else if (key === 'u') flag('exploring');
      else if (key === 'c' && versions.length > 1) compare();
      else if (key === 'f' && current.formats.length > 1)
        showFormat(current.formats[(current.formats.indexOf(atFor(current)) + 1) % current.formats.length]!);
      else if (key === 'd' && editable) setDirecting(current.studioId);
      else if (key === 'escape') {
        setPinnedId(null);
        setDirecting(null);
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const visualType = typesFor(index.types, proto.system).find(f => f.id === visual.type);
  // DialKit's build lists the views that use it; Tune shows only for a version that has dials.
  const dials = contribution<{ views: string[] }>(manifest, 'dialkit');
  const tunable = Boolean(editable && dials?.views.includes(`${prototypeDir(prototype.id)}/${current.path}`));
  const comparing = Boolean(pinned && pinned.studioId !== current.studioId);
  const shown = comparing ? [pinned!, current] : [current];
  // Room for the ← → buttons beside the visual.
  const padX = stops.length > 1 ? 52 : 24;
  const padY = 28;
  // Room under the visual for its playback bar and the New version pill, so they never cover it. Always kept, so a visual
  // doesn't change size when its playback arrives. On a narrow stage the caption takes a line of its own above them.
  const narrow = size.width < 640;
  const pillRoom = comparing ? 0 : narrow ? 48 : 28;
  const playback = playbacks[current.studioId];
  const gap = 24;
  const cell = {
    width: (size.width - padX * 2 - gap * (shown.length - 1)) / shown.length,
    height: size.height - padY * 2 - (comparing ? 24 + 36 : 0) - pillRoom,
  };
  // The strip under the visual is as wide as it is, or wide enough to read.
  const shape = FORMATS[atFor(current)];
  const strip = Math.min(
    size.width - 40,
    Math.max(640, shape.width * Math.min(cell.width / shape.width, cell.height / shape.height)),
  );
  return (
    // The stage fills the window, immersive too, and its header sits beside the studio's floating bar rather than below
    // it (--studio-bar-inset, the bar's right edge; App.tsx, ImmersiveBar.tsx), as a canvas's menu does.
    <main data-full-bleed='' className='flex min-h-0 min-w-0 flex-1 flex-col'>
      {canExport() && <ExportDialog />}
      <header className='flex shrink-0 items-center gap-3 pt-3 pr-5 pl-[max(1.25rem,calc(var(--studio-bar-inset,0px)+0.75rem))]'>
        <div className='min-w-0'>
          <h1 className='truncate text-base font-semibold tracking-tight text-foreground'>{visualName(visual)}</h1>
          {/* Its visual type, a link to what that type is, then its size: each format's in the same cell, only the one shown
              visible, so the formats beside it hold still. */}
          <div className='flex min-w-0 text-xs text-muted-foreground tabular-nums'>
            {visualType && (
              <Link {...skillLink(manifest, visualType)!} className='truncate hover:text-foreground hover:underline'>
                {visualType.label}
              </Link>
            )}
            <div className='grid shrink-0'>
              {current.formats.map(id => (
                <p
                  key={id}
                  aria-hidden={id !== atFor(current) || undefined}
                  className={`col-start-1 row-start-1 truncate ${id === atFor(current) ? '' : 'invisible'}`}
                >
                  {visualType && <>&nbsp;·&nbsp;</>}
                  {FORMATS[id].width}×{FORMATS[id].height}
                </p>
              ))}
            </div>
          </div>
        </div>
        {current.formats.length > 1 && (
          // The same version at each format it ships at. The first is where it's composed; F steps through them.
          <div role='group' aria-label='Formats' className='ml-2 flex shrink-0 items-center gap-1'>
            {current.formats.map(id => {
              const on = id === atFor(current);
              return (
                <Tip key={id} label={`${FORMATS[id].label}, ${FORMATS[id].width}×${FORMATS[id].height}`} keys='F'>
                  <button
                    type='button'
                    aria-pressed={on}
                    onClick={() => showFormat(id)}
                    className={cn(
                      'h-6 rounded-md px-2 text-[11px] leading-[16px] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                      on
                        ? 'bg-muted font-medium text-foreground ring-1 ring-foreground/20'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {FORMATS[id].label}
                  </button>
                </Tip>
              );
            })}
          </div>
        )}
        <div className='ml-auto flex shrink-0 items-center gap-1'>
          <InUse
            prototype={prototype}
            visual={shownVisual}
            version={current}
            visualType={visualType}
            editable={editable}
          />
          {canExport() && (
            // The version on the stage at each of its formats, downloaded (ExportDialog.tsx). Saving it to the prototype is on
            // its card's menu in the versions panel, as on Overview.
            <Tip label={`Download ${versionName(current)}`}>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={`Download ${versionName(current)}`}
                onClick={() =>
                  requestExport({
                    destination: 'download',
                    prototype,
                    versions: [current.studioId],
                    label: `${visualName(visual)} ${versionName(current)}`,
                  })
                }
              >
                <HugeiconsIcon icon={Download01Icon} />
              </Button>
            </Tip>
          )}
          {canExport() && canSave() && editable && (
            <SaveToCloud prototype={prototype} visual={visual} version={current} />
          )}
          {tunable && (
            <Tip label={`Tune ${versionName(current)} with DialKit`}>
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={`Tune ${versionName(current)} with DialKit`}
                onClick={() =>
                  void navigate({ to: versionHref(visual, current) as never, search: { mode: 'viewer' } as never })
                }
              >
                <HugeiconsIcon icon={SlidersHorizontalIcon} />
              </Button>
            </Tip>
          )}
        </div>
      </header>
      <div
        ref={stage}
        className='relative flex min-h-[280px] flex-1 items-center justify-center'
        style={{ gap, paddingBottom: pillRoom }}
      >
        {pinned && !comparing && (
          <p className='absolute top-1 left-1/2 -translate-x-1/2 text-xs text-muted-foreground'>
            {versionName(pinned)} is pinned. Pick another version to compare.
          </p>
        )}
        {cell.width > 0 &&
          cell.height > 0 &&
          shown.map(version => (
            <figure key={version.studioId} className='flex flex-col items-center gap-2'>
              {comparing && (
                <figcaption className='text-xs text-muted-foreground tabular-nums'>
                  <span className='font-medium text-foreground'>{versionName(version)}</span>
                  {version === pinned ? ' · pinned' : ''}
                </figcaption>
              )}
              <Staged
                visual={visual}
                version={version}
                proto={proto}
                box={cell}
                at={atFor(version)}
                onPlayback={onPlayback}
              />
              {comparing && (
                <div className='h-7' style={{ width: cell.width }}>
                  {playbacks[version.studioId] && (
                    <PlaybackBar playback={playbacks[version.studioId]!} keys={version === current} />
                  )}
                </div>
              )}
            </figure>
          ))}
        {!comparing && (editable || playback) && (
          // One strip under the visual: its playback at the left when it plays in steps, and the pill, centred without it.
          <div
            className={cn(
              'absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-end gap-4',
              playback ? 'justify-between' : 'justify-center',
            )}
            style={{ width: strip }}
          >
            {playback && <PlaybackBar playback={playback} wrap={narrow} className='flex-1' />}
            {editable && (
              // Feedback on the version on stage: its direction, what the next version should change from it. The pill opens
              // the direction sheet (D does too), which saves the direction on this version and copies the prompt for the
              // agent; once written, the pill shows it. It names no version: the next one is the agent's to make.
              <div className={cn('relative min-w-0', playback ? 'max-w-[45%] shrink-0' : '')}>
                {directing === current.studioId && (
                  <DirectionSheet
                    prototype={prototype}
                    visual={shownVisual}
                    from={current}
                    end={Boolean(playback)}
                    onClose={() => setDirecting(null)}
                    onSave={note => save(current.studioId, { direction: note })}
                  />
                )}
                <Tip label={`What to change from ${versionName(current)}`} keys='D'>
                  <button
                    type='button'
                    data-direction-trigger
                    aria-expanded={directing === current.studioId}
                    onClick={() => setDirecting(directing === current.studioId ? null : current.studioId)}
                    className={cn(
                      'flex h-7 max-w-[min(100%,32rem,calc(100vw-4rem))] items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs shadow-sm outline-none transition-colors hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring',
                      directing === current.studioId && 'border-foreground/40',
                    )}
                  >
                    <HugeiconsIcon
                      icon={current.direction ? Note01Icon : Add01Icon}
                      size={13}
                      className='shrink-0 text-muted-foreground'
                    />
                    {current.direction ? (
                      <>
                        <span className='shrink-0 font-medium text-foreground'>Direction</span>
                        <span className='min-w-0 truncate text-muted-foreground'>{current.direction}</span>
                      </>
                    ) : (
                      <span className='text-foreground'>Add direction</span>
                    )}
                  </button>
                </Tip>
              </div>
            )}
          </div>
        )}
        {stops.length > 1 && !comparing && (
          <>
            <Tip label='Newer version' keys='←'>
              <Button
                variant='ghost'
                size='icon'
                aria-label='Newer version'
                disabled={newest}
                onClick={() => step(-1)}
                className='absolute top-1/2 left-2 -translate-y-1/2 rounded-full text-muted-foreground'
              >
                <HugeiconsIcon icon={ArrowLeft01Icon} />
              </Button>
            </Tip>
            <Tip label='Older version' keys='→'>
              <Button
                variant='ghost'
                size='icon'
                aria-label='Older version'
                disabled={oldest}
                onClick={() => step(1)}
                className='absolute top-1/2 right-2 -translate-y-1/2 rounded-full text-muted-foreground'
              >
                <HugeiconsIcon icon={ArrowRight01Icon} />
              </Button>
            </Tip>
          </>
        )}
      </div>
      <Versions
        prototype={prototype}
        visual={shownVisual}
        proto={proto}
        current={current}
        pinned={pinned}
        editable={editable}
        onCompare={compare}
        onCompareWith={version => setPinnedId(version.studioId)}
        onSetStatus={(version, status) => {
          if (editable && status !== version.status) void save(version.studioId, { status });
        }}
        directing={directing}
        onDirecting={direct}
        onFlag={flag}
        onPick={open}
      />
    </main>
  );
}
