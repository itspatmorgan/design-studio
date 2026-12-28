// A prototype's Overview, where it opens (/prototypes/<id>): every artifact as a card, in its navigation's order, to see
// the whole of it and how it stands. Built from the collection pieces, as the gallery is:
//
// - The header: its title and byline (whose it is, when it started).
// - The artifacts as cards, each naming its type beside the icon it has in the navigation. A folder that is one artifact
//   (ModuleSpec.folderArtifact) is one card, whose picture, menu and mark its module draws. Artifacts in any other folder
//   are grouped under the folder's name.
// - In a running studio, artifacts whose module can do something with several at once can be selected (the card's
//   checkbox, ⌘- or shift-click; ⌘A all, Esc none), and a bar holds what it does (ModuleApp.folderArtifact Selection).
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { CursorInWindowIcon, GridViewIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { leadOf, type PlacedFolderArtifact } from '@/platform/core/modules';
import { canChangePrototype, useMe } from '@/platform/app/data/files';
import { artifactFolder, artifactLabel, artifactLink, formatDate } from '@/platform/app/data/manifest';
import { FILE_TYPES, fileTypeModules } from '@/platform/app/data/fileTypes';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { folderArtifactAt, folderArtifactApp } from '@/platform/app/extensions';
import { CollectionCard } from '@/platform/app/items/CollectionCard';
import { CoverIcon, ItemCover, useCoverPicture } from '@/platform/app/items/ItemCover';
import { ItemGrid } from '@/platform/app/items/ItemGrid';
import { ContributorAvatar } from '@/platform/app/shell/ContributorAvatar';
import { Button } from '@/platform/systems/studio/components/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/platform/systems/studio/components/empty';
import { cn } from '#studio/runtime';
import { PageScroll } from '@/platform/app/shell/PageScroll';

/** One card: a file, or a folder that is one artifact, with the file that opens it. */
type Entry = { path: string; item: Artifact; folder?: PlacedFolderArtifact };

// The prototype's artifacts as cards, by the folder each is in ('' for none), in its order.
function groupsOf(proto: Prototype) {
  const groups: { folder: string; entries: Entry[] }[] = [];
  const placed = new Set<string>();
  for (const item of proto.artifacts) {
    const folder = folderArtifactAt(proto, item.path)?.folder;
    const path = folder?.path ?? item.path;
    if (placed.has(path)) continue;
    placed.add(path);
    const parent = artifactFolder(path);
    const group = groups.find(g => g.folder === parent) ?? groups[groups.push({ folder: parent, entries: [] }) - 1]!;
    group.entries.push({ path, item: leadOf(proto, item), folder });
  }
  return groups;
}

export default function PrototypeOverview({ proto }: { proto: Prototype }) {
  const me = useMe();
  const groups = groupsOf(proto);
  // The folder artifacts that can be selected, by module: a bar's actions are one module's.
  const selectable = groups
    .flatMap(group => group.entries)
    .flatMap(({ folder }) => (import.meta.env.DEV && folder && folderArtifactApp(folder)?.Selection ? [folder] : []));
  const { chosen, isChosen, toggle, clear } = useSelection(selectable);
  const Selection = chosen[0] && folderArtifactApp(chosen[0])?.Selection;
  const name = proto.contributor || proto.contributorKey;

  const card = ({ path, item, folder }: Entry) => {
    if (!folder) {
      const icon = iconOf(item);
      return (
        <CollectionCard
          link={artifactLink(proto, item)}
          icon={icon}
          title={artifactLabel(item.path, proto)}
          description={<Type icon={icon} label={FILE_TYPES[item.fileType]?.label} />}
          cover={<ArtifactPicture proto={proto} item={item} />}
        />
      );
    }
    const { Cover, Menu, Mark, Selection, icon } = folderArtifactApp(folder)!;
    const props = { proto, folder };
    return (
      <Selectable
        name={folder.label}
        on={isChosen(folder)}
        some={chosen.length > 0}
        toggle={import.meta.env.DEV && Selection ? range => toggle(folder, range) : undefined}
      >
        <CollectionCard
          link={artifactLink(proto, item)}
          icon={icon}
          title={artifactLabel(path)}
          description={<Type icon={icon} label={folder.description} />}
          cover={<Cover {...props} />}
          meta={
            <span className='flex min-w-0 flex-1 items-center gap-x-1.5'>
              <span className='truncate'>{folder.standing}</span>
              {Mark && <Mark {...props} />}
            </span>
          }
          menu={Menu && <Menu {...props} />}
        />
      </Selectable>
    );
  };

  return (
    // A column, so the page's content fills the height and the selection bar (sticky at the bottom) rests at the foot of
    // the window even when there's little above it.
    <PageScroll className='flex flex-col'>
      <div className='mx-auto w-full max-w-5xl grow px-6 pt-12 pb-16'>
        <header className='mb-8'>
          <h1 className='text-2xl font-semibold tracking-tight text-foreground'>{proto.title}</h1>
          <p className='mt-0.5 flex min-w-0 items-center gap-1.5 text-sm leading-8 text-muted-foreground'>
            <ContributorAvatar name={name} github={proto.contributorGithub} avatar={proto.contributorAvatar} />
            <span className='truncate'>{name.split(' ')[0]}</span>
            {proto.created && <span className='shrink-0'>· {formatDate(proto.created)}</span>}
          </p>
        </header>
        {!groups.length && <NothingYet editable={import.meta.env.DEV && canChangePrototype(proto, me)} />}
        {groups.map(group => (
          <section
            key={group.folder}
            className='mb-10'
            aria-label={
              group.folder
                ? group.folder
                    .split('/')
                    .map(f => artifactLabel(f))
                    .join(', ')
                : 'Artifacts'
            }
          >
            {group.folder && <FolderHeading folder={group.folder} />}
            <ItemGrid>
              {group.entries.map(entry => (
                <li key={entry.path}>{card(entry)}</li>
              ))}
            </ItemGrid>
          </section>
        ))}
      </div>
      {Selection && (
        <div className='pointer-events-none sticky bottom-4 z-10 flex justify-center px-6'>
          <div
            role='group'
            aria-label='Selected artifacts'
            className='pointer-events-auto flex items-center gap-1.5 rounded-xl surface-overlay py-1.5 pr-1.5 pl-3 animate-in fade-in-0 slide-in-from-bottom-2 duration-150 motion-reduce:animate-none'
          >
            <span role='status' className='mr-1 text-sm text-foreground'>
              {chosen.length} selected
            </span>
            <Button variant='ghost' size='sm' onClick={clear}>
              Clear
            </Button>
            <span className='mx-1 h-5 w-px bg-border' aria-hidden />
            <Selection proto={proto} folders={chosen} />
          </div>
        </div>
      )}
    </PageScroll>
  );
}

// A prototype just started: what will be here, and where to start.
const NothingYet = ({ editable }: { editable: boolean }) => (
  <Empty className='border border-dashed py-16'>
    <EmptyHeader>
      <EmptyMedia variant='icon'>
        <HugeiconsIcon icon={GridViewIcon} />
      </EmptyMedia>
      <EmptyTitle>No artifacts yet</EmptyTitle>
      <EmptyDescription>
        Everything in this prototype shows here.
        {editable && ' Ask your agent for the first screen, or choose New (+) beside Artifacts.'}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

// A folder in a folder names its parents first, quietly, so "Explored" reads as About's.
function FolderHeading({ folder }: { folder: string }) {
  const names = folder.split('/').map(part => artifactLabel(part));
  return (
    <h2 className='mb-3 text-sm font-semibold text-foreground'>
      {names.slice(0, -1).map((name, i) => (
        <span key={i} className='font-normal text-muted-foreground'>
          {name} /{' '}
        </span>
      ))}
      {names.at(-1)}
    </h2>
  );
}

const iconOf = (item: Artifact) => fileTypeModules[item.fileType]?.icon ?? CursorInWindowIcon;

// What type of artifact a card is, with the icon its row has in the navigation, so the two read as the same thing. The icon
// hangs a whole 3px below the text's baseline, which centres it on the capitals: a card can start at a fraction of a pixel,
// and centring the two as boxes (items-center) let each round its own way, up to a pixel apart from one card to the next.
const Type = ({ icon, label }: { icon: IconSvgElement; label?: string }) => (
  <span className='block truncate'>
    <HugeiconsIcon icon={icon} size={14} className='mr-1.5 inline align-[-3px]' aria-hidden />
    {label}
  </span>
);

// A file's picture on its card: the one taken of it. Until there is one, a file a card can show is drawn live, as on the
// gallery, and any other (a plain file) shows its type's icon.
function ArtifactPicture({ proto, item }: { proto: Prototype; item: Artifact }) {
  const picture = useCoverPicture(item.studioId);
  const type = FILE_TYPES[item.fileType];
  if (picture || type?.capabilities.embeds.includes('prototypes/card'))
    return <ItemCover item={proto} file={item.studioId} icon={iconOf(item)} />;
  return <CoverIcon icon={iconOf(item)} />;
}

// ─── Selecting ────────────────────────────────────────────────────────────────────────────────────────────────────────

// What's selected, among these, by path, and the last one clicked, where a shift-click's range starts. Only one module's
// artifacts at a time, since the bar's actions are its.
function useSelection(all: readonly PlacedFolderArtifact[]) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const chosen = all.filter(folder => selected.has(folder.path));
  const clear = () => setSelected(new Set());
  const toggle = (folder: PlacedFolderArtifact, range: boolean) => {
    const mine = all.filter(f => f.module === folder.module);
    const next = new Set(mine.filter(f => selected.has(f.path)).map(f => f.path));
    const from = range ? mine.findIndex(f => f.path === anchor) : -1;
    if (from >= 0) {
      const to = mine.indexOf(folder);
      for (const f of mine.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(f.path);
    } else if (!next.delete(folder.path)) next.add(folder.path);
    setSelected(next);
    setAnchor(folder.path);
  };
  const every = all.filter(f => f.module === (chosen[0] ?? all[0])?.module);
  const paths = every.map(f => f.path).join('\n');
  useEffect(() => {
    if (!paths) return;
    // Heard before anything else (capture), so an Escape that closes an open menu or dialog leaves the selection alone.
    const keys = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      if (document.querySelector('[role="menu"], [role="dialog"]')) return;
      if (event.key === 'a' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setSelected(new Set(paths.split('\n')));
      } else if (event.key === 'Escape') setSelected(new Set());
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
  }, [paths]);
  return { chosen, isChosen: (folder: PlacedFolderArtifact) => selected.has(folder.path), toggle, clear };
}

// A card that can be selected: ⌘- or shift-clicking it selects it instead of opening it, as its checkbox does. Without
// `toggle` it's only the card.
function Selectable({
  name,
  on,
  some,
  toggle,
  children,
}: {
  name: string;
  on: boolean;
  some: boolean;
  toggle?: (range: boolean) => void;
  children: ReactNode;
}) {
  if (!toggle) return children;
  const select = (event: MouseEvent) => {
    // A click in a dialog the card opened reaches here too, though it's elsewhere on the page.
    if (!event.currentTarget.contains(event.target as Node)) return;
    // The checkbox answers its own clicks.
    if ((event.target as Element).closest('[role="checkbox"]')) return;
    if (!(event.metaKey || event.ctrlKey || event.shiftKey)) return;
    event.preventDefault();
    toggle(event.shiftKey);
  };
  return (
    <div
      onClickCapture={select}
      className={cn(
        'group/select relative h-full rounded-xl',
        on && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
      )}
    >
      {children}
      <button
        type='button'
        role='checkbox'
        aria-checked={on}
        aria-label={`Select ${name}`}
        onClick={event => {
          event.stopPropagation();
          toggle(event.shiftKey);
        }}
        className={cn(
          'absolute top-2 left-2 grid size-5 place-items-center rounded-md border bg-background/85 backdrop-blur-[8px] transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-ring',
          on ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/25',
          !on &&
            !some &&
            'opacity-0 group-hover/select:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100',
        )}
      >
        {on && <HugeiconsIcon icon={Tick02Icon} size={12} strokeWidth={2.5} />}
      </button>
    </div>
  );
}
