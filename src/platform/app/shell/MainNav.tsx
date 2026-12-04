import { HugeiconsIcon } from '@hugeicons/react';
import {
  Cancel01Icon,
  Menu01Icon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  Search01Icon,
  Settings01Icon,
} from '@hugeicons/core-free-icons';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/platform/systems/studio/components/tooltip';
import { cn } from '#studio/runtime';
import { createContext, useContext, type ReactNode } from 'react';
import { Link, useRouterState, type LinkProps } from '@tanstack/react-router';
import { useOpenPalette } from '@/platform/app/shell/paletteContext';
import { Logo } from '@/platform/app/shell/Logo';
import { inSection, moduleApps, sectionPath } from '@/platform/app/modules';
import { APP_NAME } from '@/platform/app/data/config';

const railShape =
  'flex size-8 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring';
const railButton = cn(
  railShape,
  'text-sidebar-foreground transition-colors hover:bg-sidebar-foreground/5 hover:text-sidebar-accent-foreground',
);

// Where the rail's tooltips open: beside a rail, below a phone's top bar.
const TooltipSide = createContext<'right' | 'bottom'>('right');

// One square button on the rail: a link with a tooltip to its right.
type RailLinkProps = { to: LinkProps['to']; label: string; active?: boolean; children: ReactNode; className?: string };

function RailLink({ to, label, active, children, className }: RailLinkProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            to={to}
            aria-label={label}
            activeOptions={{ exact: true }}
            aria-current={active ? 'page' : undefined}
            className={cn(
              railShape,
              active
                ? 'bg-sidebar-foreground/10 text-sidebar-accent-foreground'
                : 'text-sidebar-foreground hover:bg-sidebar-foreground/5 hover:text-sidebar-accent-foreground',
              className,
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={useContext(TooltipSide)}>{label}</TooltipContent>
    </Tooltip>
  );
}

// One square button on the rail that runs an action, like opening search.
function RailButton({
  label,
  onClick,
  expanded,
  children,
}: {
  label: string;
  onClick: () => void;
  expanded?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button type='button' onClick={onClick} aria-label={label} aria-expanded={expanded} className={railButton} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={useContext(TooltipSide)}>{label}</TooltipContent>
    </Tooltip>
  );
}

// Main navigation: a narrow icon rail, visible on every page. On a phone it is a top bar with the same
// buttons: the logo and places on the left, actions on the right, ending in the menu button that opens
// the navigation sheet below it, where a thumb reaches.
// Top: the logo (the front page), search, Prototypes, Systems, and Documentation. Bottom: navigation
// visibility. Light and dark follow the device, or a choice in search (Appearance). Module entries come from
// <module folder>/app.tsx, so the rail has exactly the ones installed and on. sectionNav is set only
// while a page has a section navigation (shell/nav/), to show or hide it.
// standalone: a page that fills the window without the rest of the studio (a downloaded prototype, a standalone
// section item on the deployed site). It has no rail; on a phone it keeps only the menu button, if it has a
// navigation, since that is the only way to reach the navigation sheet.
type MainNavProps = {
  sectionNav: { open: boolean; toggle: () => void } | null;
  phone: boolean;
  standalone: boolean;
};

export default function MainNav({ sectionNav, phone, standalone }: MainNavProps) {
  const openPalette = useOpenPalette();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const moduleLinks = (place: 'top' | 'bottom') =>
    moduleApps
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
  const settingsLink = import.meta.env.DEV && (
    <RailLink to={'/settings' as never} label='Studio settings' active={pathname === '/settings'}>
      <HugeiconsIcon icon={Settings01Icon} size={16} />
    </RailLink>
  );
  const menuButton = sectionNav && (
    <RailButton
      label={`${sectionNav.open ? 'Hide' : 'Show'} navigation`}
      onClick={sectionNav.toggle}
      expanded={sectionNav.open}
    >
      <HugeiconsIcon icon={sectionNav.open ? Cancel01Icon : Menu01Icon} size={18} />
    </RailButton>
  );
  if (standalone)
    return phone && menuButton ? (
      <TooltipSide.Provider value='bottom'>
        <nav
          aria-label='Main'
          data-testid='main-nav'
          className='flex h-12 shrink-0 items-center justify-end border-b border-sidebar-border bg-sidebar px-2 [&_button]:size-10'
        >
          {menuButton}
        </nav>
      </TooltipSide.Provider>
    ) : null;
  if (phone)
    return (
      <TooltipSide.Provider value='bottom'>
        <nav
          aria-label='Main'
          data-testid='main-nav'
          className='flex h-12 shrink-0 items-center gap-1 border-b border-sidebar-border bg-sidebar px-2 [&_a]:size-10 [&_button]:size-10'
        >
          <RailLink to='/' label={APP_NAME} className='active:scale-95'>
            <Logo className='h-3.5 w-auto' />
          </RailLink>
          <div className='flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
            {moduleLinks('top')}
            {moduleLinks('bottom')}
            {settingsLink}
          </div>
          <RailButton label='Search' onClick={openPalette}>
            <HugeiconsIcon icon={Search01Icon} size={16} />
          </RailButton>
          {menuButton}
        </nav>
      </TooltipSide.Provider>
    );
  return (
    <nav
      aria-label='Main'
      data-testid='main-nav'
      className='flex w-12 shrink-0 flex-col items-center gap-1 border-r border-sidebar-border bg-sidebar py-3'
    >
      <RailLink to='/' label={APP_NAME} className='active:scale-95'>
        <Logo className='h-3.5 w-auto' />
      </RailLink>
      <RailButton label='Search (⌘K)' onClick={openPalette}>
        <HugeiconsIcon icon={Search01Icon} size={16} />
      </RailButton>
      <div className='h-2' />
      {/* With many modules the top group scrolls, so none is ever out of reach. */}
      <div className='flex min-h-0 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
        {moduleLinks('top')}
      </div>

      <div className='mt-auto' />
      {sectionNav && (
        <RailButton
          label={`${sectionNav.open ? 'Hide' : 'Show'} navigation (⌘;)`}
          onClick={sectionNav.toggle}
          expanded={sectionNav.open}
        >
          <HugeiconsIcon icon={sectionNav.open ? PanelLeftCloseIcon : PanelLeftOpenIcon} size={16} />
        </RailButton>
      )}
      {moduleLinks('bottom')}
      {settingsLink}
    </nav>
  );
}
