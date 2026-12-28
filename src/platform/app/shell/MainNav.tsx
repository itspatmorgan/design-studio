import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowExpand01Icon, Home01Icon, Search01Icon, Settings01Icon } from '@hugeicons/core-free-icons';
import { useOpenPalette } from '@/platform/app/shell/paletteContext';
import { Logo } from '@/platform/app/shell/Logo';
import { inSection, installedModules, sectionPath } from '@/platform/app/extensions';
import { usePageHasSearch } from '@/platform/app/shell/pageSearch';
import type { Where } from '@/platform/app/shell/places';
import { APP_NAME } from '@/platform/app/data/config';
import { useFrame } from '@/platform/app/shell/frame';
import ImmersiveBar from './ImmersiveBar';
import { NavButton, PlaceMenu, RailButton, RailLink, TooltipSide, type SectionNavControl } from './navControls';

// Main navigation: a narrow icon rail, visible on every page. On a phone it is a top bar: the logo, a menu of
// the places named after the current one, the navigation's two controls side by side (the button that opens the
// page's navigation as a sheet below it, and Float navigation, in the spot where the immersive bar has Dock
// navigation), and search last, at the far right.
// Top: the logo (the front page), search, then the places: Home and the modules' sections. Bottom: navigation
// visibility, Float navigation, the modules that sit there, and Studio settings. Light and dark follow the device, or a choice
// in search (Appearance). Module entries come from <module folder>/app.tsx, so the rail has exactly the ones installed
// and on. sectionNav is set only while a page has a section navigation (shell/nav/), to show or hide it.
// A downloaded prototype (frame.tsx) has no rest of the studio to show: no rail, and on a phone only the menu button,
// since that is the only way to reach the navigation sheet. The immersive frame has the immersive bar instead
// (ImmersiveBar.tsx).
type MainNavProps = {
  sectionNav: SectionNavControl | null;
  phone: boolean;
  where: Where;
};

export default function MainNav({ sectionNav, phone, where }: MainNavProps) {
  const openPalette = useOpenPalette();
  const pageSearch = usePageHasSearch();
  const { pathname, places } = where;
  const moduleLinks = (place: 'top' | 'bottom') =>
    installedModules()
      .filter(({ app }) => app.rail === place)
      .map(({ spec, app }) => (
        <RailLink
          key={spec.id}
          to={sectionPath(spec) as never}
          label={app.navLabel ?? spec.label}
          active={inSection(spec, pathname)}
        >
          <HugeiconsIcon icon={app.icon} size={16} />
        </RailLink>
      ));
  // Home is the first place, ahead of the modules' sections, though it belongs to the platform.
  const homeLink = (
    <RailLink to='/' label='Home' active={pathname === '/'}>
      <HugeiconsIcon icon={Home01Icon} size={16} />
    </RailLink>
  );
  const settingsLink = import.meta.env.DEV && (
    <RailLink to={'/settings' as never} label='Studio settings' active={pathname === '/settings'}>
      <HugeiconsIcon icon={Settings01Icon} size={16} />
    </RailLink>
  );
  // Gives the page the whole window (frame.tsx), remembered. The immersive bar's Dock navigation comes back.
  const frame = useFrame();
  if (frame.frame === 'immersive') return <ImmersiveBar where={where} sectionNav={sectionNav} phone={phone} />;
  const immersiveButton = frame.switchable && (
    <RailButton label='Float navigation' onClick={frame.toggle}>
      <HugeiconsIcon icon={ArrowExpand01Icon} size={16} />
    </RailButton>
  );
  if (frame.frame === 'downloaded')
    return phone && sectionNav ? (
      <TooltipSide.Provider value='bottom'>
        <nav
          aria-label='Main'
          data-testid='main-nav'
          className='flex h-12 shrink-0 items-center justify-end border-b border-sidebar-border surface-docked px-2 [&_button]:size-10'
        >
          <NavButton nav={sectionNav} />
        </nav>
      </TooltipSide.Provider>
    ) : null;
  if (phone)
    return (
      <TooltipSide.Provider value='bottom'>
        <nav
          aria-label='Main'
          data-testid='main-nav'
          className='flex h-12 shrink-0 items-center gap-1 border-b border-sidebar-border surface-docked px-2 [&>a]:size-10 [&>button]:size-10 [&_a]:text-sidebar-accent-foreground [&_button]:text-sidebar-accent-foreground [&_button[aria-expanded=true]]:bg-sidebar-foreground/10'
        >
          <RailLink to='/' label={APP_NAME} className='active:scale-95'>
            <Logo width={18} height={18} />
          </RailLink>
          <div className='flex min-w-0 flex-1 items-center'>
            <PlaceMenu places={places} />
          </div>
          {sectionNav && <NavButton nav={sectionNav} />}
          {immersiveButton}
          {!pageSearch && (
            <RailButton label='Search' onClick={openPalette}>
              <HugeiconsIcon icon={Search01Icon} size={16} />
            </RailButton>
          )}
        </nav>
      </TooltipSide.Provider>
    );
  return (
    <nav
      aria-label='Main'
      data-testid='main-nav'
      className='flex w-12 shrink-0 flex-col items-center gap-1 border-r border-sidebar-border surface-docked py-3'
    >
      <RailLink to='/' label={APP_NAME} className='active:scale-95'>
        <Logo width={18} height={18} />
      </RailLink>
      <RailButton label='Search (⌘K)' onClick={openPalette}>
        <HugeiconsIcon icon={Search01Icon} size={16} />
      </RailButton>
      <div className='h-2' />
      {/* With many modules the top group scrolls, so none is ever out of reach. */}
      <div className='flex min-h-0 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
        {homeLink}
        {moduleLinks('top')}
      </div>

      <div className='mt-auto' />
      {/* The same order as the bars, and Float navigation in the same spot whether or not the page has navigation. */}
      {sectionNav && <NavButton nav={sectionNav} shortcut='⌘;' />}
      {immersiveButton}
      {moduleLinks('bottom')}
      {settingsLink}
    </nav>
  );
}
