// The ⌘K palette's dialog, and the same search in place for the front page (InlineSearch). It loads shortly after the app
// starts (CommandPalette.tsx), so cmdk isn't in the main bundle.
import { Fragment, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon } from '@hugeicons/core-free-icons';
import { cn } from '#studio/runtime';
import { getRouteApi, useMatches, useNavigate, type NavigateOptions } from '@tanstack/react-router';
import {
  Command,
  CommandDialog,
  CommandDrawer,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandList,
  CommandSeparator,
} from '@/platform/systems/studio/components/command';
import { PaletteItem, paletteFilter } from '@/platform/app/shell/PaletteItem';
import { useWhere } from '@/platform/app/shell/places';
import type { PaletteContext } from '@/platform/app/modules';
import { installedModules } from '@/platform/app/extensions';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { allPrototypes } from '@/platform/app/data/manifest';
import { ColorModeContext, usePhone, type ColorPreference } from '@/platform/app/shell/appPrefs';

// Appearance: Studio follows the device unless you pick light or dark here.
const APPEARANCE: { preference: ColorPreference; label: string; keywords: string }[] = [
  { preference: 'system', label: 'Match device appearance', keywords: 'system automatic' },
  { preference: 'light', label: 'Light mode', keywords: 'bright' },
  { preference: 'dark', label: 'Dark mode', keywords: 'night' },
];

const rootApi = getRouteApi('__root__');
const trim = (path: string) => path.replace(/\/$/, '') || '/';

// What the palette lists, for whichever surface shows it: the places, then each module's groups.
// close shuts that surface without going anywhere (an Appearance choice).
function usePaletteContext(
  go: (to: NavigateOptions) => void,
  close: () => void,
): PaletteContext & { close: () => void } {
  const manifest = rootApi.useLoaderData();
  // What's open is what the routes loaded (router.tsx), so the palette never resolves an address itself.
  const loaded = useMatches().map(
    match => match.loaderData as { proto?: Prototype; artifactId?: string; artifactPath?: string } | undefined,
  );
  const openProto = loaded.find(data => data?.proto)?.proto;
  const current =
    openProto &&
    (allPrototypes(manifest).find(p => p.contributorKey === openProto.contributorKey && p.id === openProto.id) as
      | Prototype
      | undefined);
  const openItem = loaded.find(data => data?.artifactPath);
  const isOpen = (item: Artifact) =>
    openItem?.artifactId ? item.studioId === openItem.artifactId : item.path === openItem?.artifactPath;
  return { manifest, current, isOpen, go, close };
}

// What the palette lists: every place the navigation goes to (places.ts), each module's groups in the same order, then
// Appearance. The shell draws the dividers between groups, so every group gets one whatever module draws it; one that draws nothing
// leaves two dividers together, which draw as one (CommandSeparator).
function PaletteGroups({ close, ...context }: PaletteContext & { close: () => void }) {
  const { go } = context;
  const { preference, setPreference } = useContext(ColorModeContext);
  const { places, pathname } = useWhere();
  return (
    <>
      <CommandEmpty>No results found.</CommandEmpty>

      <CommandGroup heading='Places'>
        {places.map(place => (
          <PaletteItem
            key={place.key}
            id={'place:' + place.key}
            label={place.label}
            current={trim(pathname) === trim(place.to)}
            onSelect={() => go({ to: place.to } as never)}
          />
        ))}
      </CommandGroup>

      {installedModules()
        .filter(({ app }) => app.palette)
        .map(({ spec, app: { palette: Palette } }) => (
          <Fragment key={spec.id}>
            <CommandSeparator />
            {Palette && <Palette {...context} />}
          </Fragment>
        ))}

      <CommandSeparator />
      <CommandGroup heading='Appearance'>
        {APPEARANCE.map(option => (
          <PaletteItem
            key={option.preference}
            id={'appearance:' + option.preference}
            label={option.label}
            keywords={['appearance theme color mode', option.keywords]}
            current={preference === option.preference}
            detail={preference === option.preference ? 'Current' : undefined}
            onSelect={() => {
              close();
              setPreference(option.preference);
            }}
          />
        ))}
      </CommandGroup>
    </>
  );
}

export default function CommandPaletteDialog({
  open,
  setOpen,
  returnFocus,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const navigate = useNavigate();
  const phone = usePhone();
  const context = usePaletteContext(
    to => {
      returnFocus.current = null;
      setOpen(false);
      navigate(to);
    },
    () => setOpen(false),
  );

  const finalFocus = () => {
    const target = returnFocus.current;
    // Restore this opening's origin after the modal releases focus containment.
    // Never fall back to the dialog library's older focus history.
    queueMicrotask(() => {
      const active = document.activeElement;
      // A pointer dismissal that already focused another control keeps that focus.
      if (
        target?.isConnected &&
        (active === document.body || active?.closest('[data-slot="dialog-content"], [data-slot="command-drawer"]'))
      ) {
        target.focus({ preventScroll: true });
      }
    });
    return false;
  };
  const palette = (
    <Command className={phone ? 'min-h-0 flex-1 rounded-none!' : undefined} filter={paletteFilter}>
      <CommandInput placeholder='Search the studio' />
      <CommandList>
        <PaletteGroups {...context} />
      </CommandList>
    </Command>
  );

  // On a phone the palette is a bottom sheet that knows about the on-screen keyboard (CommandDrawer).
  return phone ? (
    <CommandDrawer open={open} onOpenChange={setOpen} finalFocus={finalFocus}>
      {palette}
    </CommandDrawer>
  ) : (
    <CommandDialog open={open} onOpenChange={setOpen} finalFocus={finalFocus}>
      {palette}
    </CommandDialog>
  );
}

// The same search in place, for a page that puts a search field in front of you (the front page): you type in the
// field itself, and what matches opens in a panel under it, over the page rather than in a dialog. Arrow keys move,
// Enter opens, Esc clears. The field's look is the page's; the panel is the palette's list. Like the palette, the panel
// opens with the field, before anything is typed, so you see what there is to search for.
export function InlineSearch({ className, placeholder }: { className: string; placeholder: string }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const context = usePaletteContext(
    to => {
      setOpen(false);
      setQuery('');
      navigate(to);
    },
    () => {
      setOpen(false);
      setQuery('');
    },
  );
  // A press anywhere else closes the results; typing again opens them.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);
  return (
    <div ref={box} className='relative'>
      <CommandPrimitive label='Search the studio' className='relative' filter={paletteFilter}>
        <div className={cn('flex items-center gap-2.5', className)}>
          <HugeiconsIcon icon={Search01Icon} size={16} className='shrink-0 text-muted-foreground' />
          <CommandPrimitive.Input
            value={query}
            onValueChange={value => {
              setQuery(value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={e => {
              if (e.key !== 'Escape') return;
              if (open) setOpen(false);
              else setQuery('');
            }}
            placeholder={placeholder}
            className='h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground'
          />
        </div>
        <div
          className={cn(
            'absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl surface-overlay p-1 text-left',
            !open && 'hidden',
          )}
        >
          <CommandList className='max-h-[320px]'>
            <PaletteGroups {...context} />
          </CommandList>
        </div>
      </CommandPrimitive>
    </div>
  );
}
