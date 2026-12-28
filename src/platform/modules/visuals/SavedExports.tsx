// A prototype's Exports page (/prototypes/<prototype>/exports, under Overview in its navigation): every file saved to the
// prototype (its exports.json, saved.ts), as a table. Overview is for looking at the visuals and choosing what to export;
// this page is for the files that came of it, so it shows them one to a row, in columns that line up (visual and
// version, format and pixel size, file type and theme, weight, when saved, how it stands), with only a small picture.
//
// How a file stands: "Changed since" when its version's drawing has changed since it was saved, otherwise what Media
// says through the platform's useFileStatus (In the cloud, Not in the cloud yet, Not on this computer). The header sums them.
// Filters narrow the table to one visual (?visual=, which a card's "Show saved files" on Overview opens) or to what's
// changed since. Rows are selected as cards are on Overview (a checkbox, shift-click for a range, ⌘A, Escape), and a bar
// downloads the selection (one file as itself, several as a zip) or removes it. Each row's menu does the same for one, and
// opens its version. Saving happens where the visual is (Overview, its version's page), not from its files, so a file
// that's changed since points back to its version rather than redrawing from here. Only in a running studio: saved
// exports aren't part of the published site.
import { useEffect, useState } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  CloudIcon,
  CloudUploadIcon,
  Delete02Icon,
  Download01Icon,
  Folder01Icon,
  Image02Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import {
  canChangePrototype,
  revealInFinder,
  useFileStatus,
  useMe,
  type FileStatus,
  type Prototype,
} from '#studio/data';
import { ActionMenu, PageScroll } from '#studio/ui';
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#studio/components';
import { cn } from '#studio/runtime';
import { FORMATS } from './lib/formats.ts';
import { FILE_TYPES, fileSize } from './exportPlan.ts';
import { canSave, downloadSaved, removeSaved } from './exporting.ts';
import { SAVED_DIR } from './saved.ts';
import { versionHref, versionName, visualName } from './shared.tsx';
import type { SavedExport, Visual, VisualPrototype, VisualVersion } from './visuals.ts';

/** The Exports page's place in a prototype's address: /prototypes/<id>/exports. */
export const EXPORTS_PAGE = 'exports';
/** The Exports page's link: all of a prototype's saved exports, or one visual's. */
export const exportsLink = (prototype: Pick<VisualPrototype, 'studioId'>, visual?: Pick<Visual, 'id'>) => ({
  to: `/prototypes/${prototype.studioId}/${EXPORTS_PAGE}`,
  search: visual ? { visual: visual.id } : {},
});

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  });

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

type Standing = { label: string; icon: IconSvgElement; strong: boolean };

const STATUS_ICON = { done: CloudIcon, pending: CloudUploadIcon, problem: Alert02Icon } as const;

/** How one file stands. */
function standingOf(entry: SavedExport, status: FileStatus | undefined, version: string): Standing | null {
  if (entry.changed) return { label: `${version} changed since`, icon: Alert02Icon, strong: true };
  if (!status) return null;
  return { label: status.label, icon: STATUS_ICON[status.tone], strong: status.tone === 'problem' };
}

/** What in the whole set needs attention, in one line: what's changed since first, then the least settled cloud state;
 * nothing when all is settled. */
function summaryOf(entries: SavedExport[], statuses: Readonly<Record<string, FileStatus>>): Standing | null {
  const changed = entries.filter(entry => entry.changed).length;
  if (changed) return { label: `${plural(changed, 'file')} changed since`, icon: Alert02Icon, strong: true };
  const known = entries.map(entry => statuses[entry.path]).filter(Boolean) as FileStatus[];
  const problems = known.filter(status => status.tone === 'problem');
  if (problems.length)
    return { label: `${problems.length} ${problems[0]!.label.toLowerCase()}`, icon: Alert02Icon, strong: true };
  const pending = known.filter(status => status.tone === 'pending');
  if (pending.length)
    return { label: `${pending.length} ${pending[0]!.label.toLowerCase()}`, icon: CloudUploadIcon, strong: false };
  // All settled says nothing the description and each row's mark don't, so it isn't said.
  return null;
}

function StandingMark({ standing, iconOnly }: { standing: Standing; iconOnly?: boolean }) {
  return (
    // Marked by its glyph and weight rather than a colour, as the cards on Overview are.
    <span
      className={cn('inline-flex items-center gap-1 whitespace-nowrap', standing.strong && 'text-foreground')}
      title={iconOnly ? standing.label : undefined}
    >
      <HugeiconsIcon
        icon={standing.icon}
        size={13}
        aria-hidden={!iconOnly}
        aria-label={iconOnly ? standing.label : undefined}
      />
      {!iconOnly && standing.label}
    </span>
  );
}

type Row = { entry: SavedExport; visual: Visual | null; version: VisualVersion | null; order: number };
type SortKey = 'visual' | 'bytes' | 'saved';

function Thumb({ entry }: { entry: SavedExport }) {
  const format = FORMATS[entry.format];
  return (
    <a
      href={src(entry)}
      target='_blank'
      rel='noreferrer'
      aria-label={`Open ${entry.file}`}
      className='relative block h-9 w-14 shrink-0 overflow-hidden rounded-[4px] bg-muted ring-1 ring-foreground/10 outline-none focus-visible:ring-2 focus-visible:ring-ring'
    >
      <img
        src={src(entry)}
        alt=''
        loading='lazy'
        width={format.width}
        height={format.height}
        className='absolute inset-0 m-auto h-auto max-h-full w-auto max-w-full'
      />
    </a>
  );
}

function SortHead({
  label,
  by,
  sort,
  onSort,
  align = 'left',
  className,
}: {
  label: string;
  by: SortKey;
  sort: { key: SortKey; up: boolean };
  onSort(key: SortKey): void;
  align?: 'left' | 'right';
  className?: string;
}) {
  const on = sort.key === by;
  return (
    <TableHead
      className={cn('text-muted-foreground', align === 'right' && 'text-right', className)}
      aria-sort={on ? (sort.up ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type='button'
        onClick={() => onSort(by)}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
          on && 'text-foreground',
        )}
      >
        {label}
        {on && <HugeiconsIcon icon={sort.up ? ArrowUp01Icon : ArrowDown01Icon} size={12} aria-hidden />}
      </button>
    </TableHead>
  );
}

export function SavedExports({
  prototype,
  visuals,
  proto,
}: {
  prototype: VisualPrototype;
  visuals: Visual[];
  proto: Prototype;
}) {
  const me = useMe();
  const navigate = useNavigate();
  const editable = import.meta.env.DEV && canChangePrototype(proto, me);
  const statuses = useFileStatus(prototype.saved.map(entry => entry.path));
  const search = useRouterState().location.search as { visual?: unknown };
  const onlyVisual = visuals.find(visual => visual.id === search.visual) ?? null;
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({ key: 'visual', up: true });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);

  // Each file with its visual and version, in the prototype's order: by visual, its versions newest first, then format,
  // type, theme and size. Files whose version is gone come last.
  const all: Row[] = prototype.saved.map(entry => {
    const visual = visuals.find(v => v.id === entry.visual) ?? null;
    const version = visual?.versions.find(v => v.studioId === entry.version) ?? null;
    const order =
      visual && version
        ? visuals.indexOf(visual) * 1000 + (visual.versions.length - visual.versions.indexOf(version))
        : Number.MAX_SAFE_INTEGER;
    return { entry, visual, version, order };
  });
  const changedCount = all.filter(row => row.entry.changed).length;
  const shown = all
    .filter(row => (!onlyVisual || row.visual === onlyVisual) && (!onlyChanged || row.entry.changed))
    .sort((a, b) => {
      const by =
        sort.key === 'bytes'
          ? a.entry.bytes - b.entry.bytes
          : sort.key === 'saved'
            ? a.entry.saved.localeCompare(b.entry.saved)
            : a.order - b.order ||
              a.entry.format.localeCompare(b.entry.format) ||
              a.entry.type.localeCompare(b.entry.type) ||
              a.entry.theme.localeCompare(b.entry.theme) ||
              a.entry.scale - b.entry.scale;
      return sort.up ? by : -by;
    });
  const chosen = shown.filter(row => selected.has(row.entry.file));
  const total = prototype.saved.reduce((sum, entry) => sum + entry.bytes, 0);
  const summary = summaryOf(prototype.saved, statuses);
  const sortBy = (key: SortKey) => setSort(s => (s.key === key ? { key, up: !s.up } : { key, up: key === 'visual' }));
  // The changed filter goes when nothing is left to show under it.
  useEffect(() => {
    if (onlyChanged && !changedCount) setOnlyChanged(false);
  }, [onlyChanged, changedCount]);
  // What's selected stays among what's shown.
  useEffect(() => {
    const visible = new Set(shown.map(row => row.entry.file));
    if ([...selected].some(file => !visible.has(file)))
      setSelected(new Set([...selected].filter(file => visible.has(file))));
  });

  const toggle = (row: Row, range: boolean) => {
    const next = new Set(selected);
    const files = shown.map(r => r.entry.file);
    if (range && anchor && files.includes(anchor)) {
      const [from, to] = [files.indexOf(anchor), files.indexOf(row.entry.file)].sort((a, b) => a - b);
      for (const file of files.slice(from, to + 1)) next.add(file);
    } else if (next.has(row.entry.file)) next.delete(row.entry.file);
    else next.add(row.entry.file);
    setSelected(next);
    setAnchor(row.entry.file);
  };
  useEffect(() => {
    // Heard before anything else (capture), so an Escape that closes an open menu or dialog leaves the selection alone.
    const keys = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      if (document.querySelector('[role="menu"], [role="dialog"]')) return;
      if (event.key === 'a' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setSelected(new Set(shown.map(row => row.entry.file)));
      } else if (event.key === 'Escape') setSelected(new Set());
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  });

  const download = (rows: Row[]) =>
    downloadSaved(
      prototype,
      rows.map(row => row.entry),
    );
  const remove = (rows: Row[]) =>
    removeSaved(
      prototype,
      rows.map(row => row.entry.file),
    );
  const allShown = shown.length > 0 && chosen.length === shown.length;

  const chip = (on: boolean, label: string, onClick: () => void, clear?: boolean) => (
    <button
      type='button'
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-full px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        on ? 'bg-foreground text-background' : 'text-muted-foreground ring-1 ring-border hover:text-foreground',
      )}
    >
      {label}
      {clear && <HugeiconsIcon icon={Cancel01Icon} size={12} aria-hidden />}
    </button>
  );

  return (
    // A column, so the page's content fills the height and the selection bar (sticky at the bottom) rests at the foot of
    // the window even when there's little above it.
    <PageScroll className='flex flex-col'>
      <div className='mx-auto w-full max-w-5xl grow px-6 pt-12 pb-16'>
        {/* The totals sit on the description's line, at the table's right edge, so both sides end on one baseline. */}
        <header className='mb-6 flex items-end justify-between gap-4'>
          <div className='min-w-0'>
            <h1 className='text-2xl font-semibold tracking-tight text-foreground'>Exports</h1>
            <p className='mt-0.5 text-sm leading-8 text-muted-foreground'>
              Kept with the prototype in the cloud, for everyone with access to the repository.
              {!canSave() && ' Saving needs Media on.'}
            </p>
          </div>
          {!!all.length && (
            <div className='flex shrink-0 items-center gap-3 text-sm leading-8 text-muted-foreground tabular-nums'>
              {summary && <StandingMark standing={summary} />}
              <span className='text-foreground'>
                {plural(all.length, 'file')} · {fileSize(total)}
              </span>
            </div>
          )}
        </header>

        {!all.length ? (
          <Empty className='border border-dashed'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <HugeiconsIcon icon={CloudIcon} />
              </EmptyMedia>
              <EmptyTitle>No saved exports yet</EmptyTitle>
              <EmptyDescription>Visuals you save to the cloud show up here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            {(onlyVisual || changedCount > 0) && (
              <div role='toolbar' aria-label='Filter' className='mb-3 flex flex-wrap items-center gap-2'>
                {chip(!onlyVisual && !onlyChanged, 'All', () => {
                  setOnlyChanged(false);
                  if (onlyVisual) void navigate(exportsLink(prototype) as never);
                })}
                {onlyVisual &&
                  chip(true, visualName(onlyVisual), () => void navigate(exportsLink(prototype) as never), true)}
                {changedCount > 0 &&
                  chip(onlyChanged, `Changed since · ${changedCount}`, () => setOnlyChanged(!onlyChanged))}
              </div>
            )}
            {/* Fixed columns: the visual takes what's left, the rest are sized to what they hold, and the two numbers end
                on one right edge, so every row reads across at the same stops. */}
            <Table className='table-fixed text-xs'>
              <TableHeader>
                <TableRow className='text-muted-foreground hover:bg-transparent'>
                  <TableHead className='w-9 pr-0'>
                    <Check
                      on={allShown}
                      some={chosen.length > 0 && !allShown}
                      label={allShown ? 'Select none' : 'Select all'}
                      onClick={() => setSelected(allShown ? new Set() : new Set(shown.map(row => row.entry.file)))}
                    />
                  </TableHead>
                  <SortHead label='Visual' by='visual' sort={sort} onSort={sortBy} />
                  <TableHead className='w-40 text-muted-foreground'>Format</TableHead>
                  <TableHead className='w-24 text-muted-foreground'>File</TableHead>
                  <SortHead label='Weight' by='bytes' sort={sort} onSort={sortBy} align='right' className='w-24' />
                  <SortHead label='Saved' by='saved' sort={sort} onSort={sortBy} align='right' className='w-24' />
                  <TableHead className='w-12'>
                    <span className='sr-only'>Status</span>
                  </TableHead>
                  <TableHead className='w-9'>
                    <span className='sr-only'>Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map(row => {
                  const { entry, visual, version } = row;
                  const name = version ? versionName(version) : 'Removed version';
                  const on = selected.has(entry.file);
                  const format = FORMATS[entry.format];
                  const standing = standingOf(entry, statuses[entry.path], name);
                  return (
                    <TableRow
                      key={entry.file}
                      data-state={on ? 'selected' : undefined}
                      className='group/card-wrap'
                      // Shift- or ⌘-clicking a row selects it, as on Overview.
                      onClick={event => {
                        if (
                          !(event.shiftKey || event.metaKey || event.ctrlKey) ||
                          (event.target as HTMLElement).closest('a, button')
                        )
                          return;
                        event.preventDefault();
                        toggle(row, event.shiftKey);
                      }}
                    >
                      <TableCell className='pr-0'>
                        <Check on={on} label={`Select ${entry.file}`} onClick={event => toggle(row, event.shiftKey)} />
                      </TableCell>
                      <TableCell>
                        <div className='flex items-center gap-3'>
                          <Thumb entry={entry} />
                          <div className='min-w-0'>
                            <div className='truncate text-sm font-medium text-foreground'>
                              {visual ? visualName(visual) : 'Removed version'}
                            </div>
                            <div className='text-muted-foreground'>
                              {visual && version ? (
                                <Link
                                  to={versionHref(visual, version) as never}
                                  className='underline-offset-2 hover:text-foreground hover:underline'
                                >
                                  {name}
                                </Link>
                              ) : (
                                name
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className='text-muted-foreground tabular-nums'>
                        <div className='text-foreground'>{format.label}</div>
                        <div>
                          {format.width * entry.scale}×{format.height * entry.scale}
                          {entry.scale === 2 && ' · 2×'}
                        </div>
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        <div className='text-foreground'>{FILE_TYPES[entry.type].label}</div>
                        <div>{entry.theme === 'dark' ? 'Dark' : 'Light'}</div>
                      </TableCell>
                      <TableCell className='text-right text-muted-foreground tabular-nums'>
                        {fileSize(entry.bytes)}
                      </TableCell>
                      <TableCell className='text-right whitespace-nowrap text-muted-foreground'>
                        {when(entry.saved)}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {/* A glyph in a narrow column, named on hover: in the cloud is quiet, anything else is marked in the
                            foreground, and the header and the Changed since filter say it in words. */}
                        {standing && (
                          // A flex box, so the glyph is centered on the row rather than sitting on a text baseline.
                          <div className='flex justify-center'>
                            <StandingMark standing={standing} iconOnly />
                          </div>
                        )}
                      </TableCell>
                      <TableCell className='pl-0'>
                        <ActionMenu
                          label={`Actions for ${entry.file}`}
                          placement='row'
                          groups={[
                            [
                              { label: 'Download', icon: Download01Icon, onSelect: () => download([row]) },
                              visual &&
                                version && {
                                  // Goes back to the version the file was drawn from. A fixed label, since the row
                                  // already names the visual and version, and names can be any length.
                                  label: 'Open source version',
                                  icon: Image02Icon,
                                  onSelect: () => void navigate({ to: versionHref(visual, version) as never }),
                                },
                              import.meta.env.DEV && {
                                label: 'Reveal in Finder',
                                icon: Folder01Icon,
                                onSelect: () => void revealInFinder(proto, `${SAVED_DIR}/${entry.file}`),
                              },
                            ],
                            [
                              editable && {
                                label: 'Remove from prototype',
                                icon: Delete02Icon,
                                destructive: true,
                                onSelect: () => remove([row]),
                              },
                            ],
                          ]}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
        )}
      </div>
      {chosen.length > 0 && (
        // What's selected, and what to do with it, as on Overview.
        <div className='pointer-events-none sticky bottom-4 z-10 flex justify-center px-6'>
          <div
            role='toolbar'
            aria-label='Selected files'
            className='pointer-events-auto flex items-center gap-1.5 rounded-xl surface-overlay py-1.5 pr-1.5 pl-3 animate-in fade-in-0 slide-in-from-bottom-2 duration-150 motion-reduce:animate-none'
          >
            <span className='mr-1 text-sm text-foreground'>
              {chosen.length} selected · {fileSize(chosen.reduce((sum, row) => sum + row.entry.bytes, 0))}
            </span>
            <Button variant='ghost' size='sm' onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <span className='mx-1 h-5 w-px bg-border' aria-hidden />
            {editable && (
              <Button variant='ghost' size='sm' onClick={() => remove(chosen)}>
                <HugeiconsIcon icon={Delete02Icon} data-icon='inline-start' />
                Remove
              </Button>
            )}
            <Button size='sm' onClick={() => download(chosen)}>
              <HugeiconsIcon icon={Download01Icon} data-icon='inline-start' />
              Download
            </Button>
          </div>
        </div>
      )}
    </PageScroll>
  );
}

/** A row's checkbox, drawn as Overview's cards draw theirs. `some` marks a partial selection. */
function Check({
  on,
  some,
  label,
  onClick,
}: {
  on: boolean;
  some?: boolean;
  label: string;
  onClick(event: React.MouseEvent): void;
}) {
  return (
    <button
      type='button'
      role='checkbox'
      aria-checked={some ? 'mixed' : on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'grid size-4 place-items-center rounded-[4px] border outline-none focus-visible:ring-2 focus-visible:ring-ring',
        on || some ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/25 bg-background',
      )}
    >
      {on && <HugeiconsIcon icon={Tick02Icon} size={11} strokeWidth={2.5} />}
      {some && <span className='h-0.5 w-2 rounded-full bg-current' />}
    </button>
  );
}

// The dev server serves src/ at the studio's base (Vite's root is src/).
const src = (entry: SavedExport) => `${import.meta.env.BASE_URL}${entry.path.replace(/^src\//, '')}`;
