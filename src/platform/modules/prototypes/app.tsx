// Prototypes in the app: the gallery at /prototypes, its rail button, and its group in the ⌘K palette.
// A prototype itself opens in the viewer (viewer/), through the platform's item routes
// (src/platform/app/router.tsx), at /prototypes/<person>/<id>.
import { createRoute } from '@tanstack/react-router';
import { HugeiconsIcon } from '@hugeicons/react';
import { CursorInWindowIcon } from '@hugeicons/core-free-icons';
import { CommandGroup } from '@/platform/systems/studio/components/command';
import { PaletteItem } from '@/platform/app/shell/PaletteItem';
import { HomeSection } from '@/platform/app/items/HomeSection';
import { ItemGrid } from '@/platform/app/items/ItemGrid';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/platform/systems/studio/components/empty';
import { useMe } from '@/platform/app/data/files';
import { APP_NAME } from '@/platform/app/data/config';
import { newestFirst, prototypeLink } from '@/platform/app/data/manifest';
import type { ModuleApp, PaletteContext } from '#studio/ui';
import type { Manifest } from '@/platform/app/data/types';
import Gallery from './gallery/Gallery';
import NewPrototypeButton from './gallery/NewPrototypeDialog';
import PrototypeCard, { showsCovers } from './gallery/PrototypeCard';
import { Board } from './featured/Board';

type GallerySearch = { q?: string; system?: string };

// The prototypes in the palette, newest first, the archived left out, each by its title alone: who made it is for the
// gallery, where it helps tell work apart.
function PrototypesPalette({ manifest, current, go }: PaletteContext) {
  const prototypes = manifest.prototypes.filter(p => p.status !== 'archived').sort(newestFirst);
  if (!prototypes.length) return null;
  return (
    <CommandGroup heading='Prototypes'>
      {prototypes.map(p => (
        <PaletteItem
          key={`${p.contributorKey}/${p.id}`}
          id={`prototypes:${p.contributorKey}/${p.id}`}
          label={p.title}
          current={p === current}
          onSelect={() => go(prototypeLink(p))}
        />
      ))}
    </CommandGroup>
  );
}

// On the front page, the work to open: the Featured board when the studio has one, or the newest prototypes as the gallery's
// cards, each a picture, its cover drawn live, or a plain card, whichever it has. Locally your own come first and the newest
// are the other people's, so none is shown twice. With none at all, locally it offers to start one, and on the deployed site
// it says nothing is published yet.
const HOME_CARDS = 6;
function Overview({ manifest }: { manifest: Manifest }) {
  const me = useMe();
  if (manifest.featured.length) return <Board manifest={manifest} />;
  const live = manifest.prototypes.filter(p => p.status !== 'archived').sort(newestFirst);
  if (!live.length)
    return (
      <HomeSection title='Prototypes' to='/prototypes'>
        <Empty className='border border-dashed py-16'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <HugeiconsIcon icon={CursorInWindowIcon} />
            </EmptyMedia>
            <EmptyTitle>{me ? 'Start your first prototype' : 'No prototypes yet'}</EmptyTitle>
            <EmptyDescription>A working sketch of an idea: real screens you can click through.</EmptyDescription>
          </EmptyHeader>
          {me && <NewPrototypeButton />}
        </Empty>
      </HomeSection>
    );
  const covers = showsCovers(live);
  const mine = live.filter(p => p.contributorKey === me);
  const others = live.filter(p => p.contributorKey !== me);
  // Both yours and the team's: half of the cards each, so neither pushes the other off the page.
  const shown = mine.length && others.length ? HOME_CARDS / 2 : HOME_CARDS;
  const cards = (title: string, list: typeof live, first = true) =>
    list.length > 0 && (
      <HomeSection title={title} to='/prototypes' action={first && me && <NewPrototypeButton quiet />}>
        {/* Two fill the row, as two of Featured's tiles do. */}
        <ItemGrid columns={Math.min(list.length, shown) === 2 ? 2 : 3}>
          {list.slice(0, shown).map(p => (
            <li key={`${p.contributorKey}/${p.id}`}>
              <PrototypeCard prototype={p} covers={covers} />
            </li>
          ))}
        </ItemGrid>
      </HomeSection>
    );
  return (
    <>
      {cards('Your prototypes', mine)}
      {cards(mine.length ? 'Latest from the team' : 'Latest prototypes', others, !mine.length)}
    </>
  );
}

export default {
  icon: CursorInWindowIcon,
  rail: 'top',
  order: 0,
  // Locally your own prototypes come first. Modules can set their overview order for local and deployed use.
  homeOrder: { local: 0, deployed: 15 },
  routes: root => [
    createRoute({
      getParentRoute: () => root,
      path: 'prototypes',
      // https://tanstack.com/router/latest/docs/framework/react/guide/search-params#validating-search-params
      validateSearch: (search: Record<string, unknown>): GallerySearch => ({
        q: typeof search.q === 'string' && search.q ? search.q : undefined,
        system: typeof search.system === 'string' && search.system ? search.system : undefined,
      }),
      head: () => ({ meta: [{ title: `Prototypes — ${APP_NAME}` }] }),
      component: Gallery,
    }),
  ],
  overview: Overview,
  palette: PrototypesPalette,
} satisfies ModuleApp;
