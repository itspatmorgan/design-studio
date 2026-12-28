// Where the person is in the studio, for the main navigation: the places it goes to (Home, each module's section, Studio
// settings), the current one, and whether the page is deeper than it (an item, or a page in a section), like a file opened from a design tool's home. A step back up is offered only where the level
// above is a page of its own: a section's index lists what's in it, but Documentation's address only opens its first
// page, so from a Manual page there is nothing to step up to. The router says which, so nothing has to declare it twice.
import { Home01Icon, Settings01Icon } from '@hugeicons/core-free-icons';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { inSection, installedModules, sectionPath } from '@/platform/app/extensions';

export type Place = { key: string; to: string; label: string; icon: typeof Home01Icon; active: boolean };

export type Where = {
  places: Place[];
  /** The place the page is in, if any (a page such as a view's own may be in none). */
  place: Place | undefined;
  /** Deeper than a place: an item, or a page in a section. */
  deep: boolean;
  /** The place's own page, to step back up to, where it has one. */
  up: string | null;
  pathname: string;
};

const trim = (path: string) => path.replace(/\/$/, '') || '/';

export function useWhere(): Where {
  const pathname = useRouterState({ select: s => s.location.pathname });
  const router = useRouter();
  const places: Place[] = [
    { key: 'home', to: '/', label: 'Home', icon: Home01Icon, active: pathname === '/' },
    ...(['top', 'bottom'] as const).flatMap(rail =>
      installedModules()
        .filter(({ app }) => app.rail === rail)
        .map(({ spec, app }) => ({
          key: spec.id,
          to: sectionPath(spec),
          label: app.navLabel ?? spec.label,
          icon: app.icon,
          active: inSection(spec, pathname),
        })),
    ),
    ...(import.meta.env.DEV
      ? [
          {
            key: 'settings',
            to: '/settings',
            label: 'Studio settings',
            icon: Settings01Icon,
            active: pathname === '/settings',
          },
        ]
      : []),
  ];
  const place = places.find(p => p.active);
  const deep = Boolean(place && place.key !== 'home' && trim(pathname) !== trim(place.to));
  // A section's address is a page when a route there draws one, rather than only sending you on (Documentation).
  const routes = router.routesByPath as Record<string, { options: { component?: unknown } } | undefined>;
  const hasPage = (to: string) => Boolean(routes[to]?.options.component || routes[`${to}/`]?.options.component);
  const up = deep && place && hasPage(place.to) ? place.to : null;
  return { places, place, deep, up, pathname };
}
