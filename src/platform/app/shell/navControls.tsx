// The controls the main navigation is made of, shared by the rail, a phone's top bar (MainNav.tsx) and the immersive bar
// (ImmersiveBar.tsx), so a control looks and reads the same in each.
import { createContext, useContext, type ReactNode } from 'react';
import { Link, useNavigate, type LinkProps } from '@tanstack/react-router';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, SidebarLeftIcon } from '@hugeicons/core-free-icons';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/platform/systems/studio/components/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/platform/systems/studio/components/dropdown-menu';
import { cn } from '#studio/runtime';
import type { Place } from '@/platform/app/shell/places';

const railShape =
  'flex size-8 items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring';
export const railButton = cn(
  railShape,
  'text-sidebar-foreground transition-colors hover:bg-sidebar-foreground/5 hover:text-sidebar-accent-foreground',
);

// Where the rail's tooltips open: beside a rail, below a phone's top bar.
export const TooltipSide = createContext<'right' | 'bottom'>('right');

// One square button on the rail: a link with a tooltip to its right.
type RailLinkProps = { to: LinkProps['to']; label: string; active?: boolean; children: ReactNode; className?: string };

export function RailLink({ to, label, active, children, className }: RailLinkProps) {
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
export function RailButton({
  label,
  onClick,
  expanded,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  expanded?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type='button'
            onClick={onClick}
            aria-label={label}
            aria-expanded={expanded}
            className={cn(railButton, className)}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={useContext(TooltipSide)}>{label}</TooltipContent>
    </Tooltip>
  );
}

/** A page's navigation, when it has one to show or hide. */
export type SectionNavControl = { open: boolean; toggle: () => void };

// The page's navigation (a section's list, an item's files) has one button everywhere: the standard sidebar icon,
// on the rail, the immersive bar and a phone's top bar alike. Never a hamburger, which reads as the site's menu.
// Where it opens over the page, its button looks pressed while it's open, rather than turning into another icon;
// the rail's stays plain, so it isn't read as a second current place.
export function NavButton({
  nav,
  shortcut,
  className,
}: {
  nav: SectionNavControl;
  shortcut?: string;
  className?: string;
}) {
  return (
    <RailButton
      label={`${nav.open ? 'Hide' : 'Show'} navigation${shortcut ? ` (${shortcut})` : ''}`}
      onClick={nav.toggle}
      expanded={nav.open}
      className={className}
    >
      <HugeiconsIcon icon={SidebarLeftIcon} size={16} />
    </RailButton>
  );
}

// On a phone, the places live in one menu named after the current one, so the top bar stays the same four
// controls however many modules are on.
export function PlaceMenu({ places, className }: { places: Place[]; className?: string }) {
  const navigate = useNavigate();
  const current = places.find(p => p.active);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={current ? `${current.label}, go to another place` : 'Go to a place'}
        className={cn(
          railShape,
          'h-10 w-auto min-w-0 gap-1.5 px-2.5 text-sm font-medium text-sidebar-accent-foreground hover:bg-sidebar-foreground/5 data-popup-open:bg-sidebar-foreground/10',
          className,
        )}
      >
        {current && <HugeiconsIcon icon={current.icon} size={16} className='shrink-0' />}
        <span className='truncate'>{current?.label ?? 'Places'}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={14} className='shrink-0' />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-auto min-w-48'>
        {places.map(p => (
          <DropdownMenuItem
            key={p.key}
            onClick={() => navigate({ to: p.to as never })}
            className={cn('py-2', p.active && 'bg-accent/60 font-medium')}
          >
            <HugeiconsIcon icon={p.icon} size={16} />
            {p.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
