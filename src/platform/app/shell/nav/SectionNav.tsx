// The container every section's navigation is built in: the panel beside the page (Prototypes, the
// system content, Systems, and any module's section). It supplies the sidebar colors, the border, an accessible name, and a
// width you can drag (remembered, and the same for every section), and it hides when the rail's
// toggle (or ⌘;) hides navigation, for every section alike. What goes inside is up to the
// section: a NavHeader (NavHeader.tsx) on top, then a list or tree (NavList.tsx, FileTree.tsx).
// On a phone it is a sheet below the top bar instead, filling the screen; following a link in it closes it.
// The sheet scales everything in it by the same step (text, icons, spacing), so it keeps the desktop
// navigation's balance at a size read and tapped on a phone; rows also get more height (navRow.ts).
import { useContext, useEffect, type ReactNode } from 'react';
import {
  NAV_WIDTH,
  SectionNavPresenceContext,
  usePhone,
  useSectionNavState,
  useSectionNavWidth,
} from '@/platform/app/shell/appPrefs';
import { cn } from '#studio/runtime';

export function SectionNav({ label, children }: { label: string; children: ReactNode }) {
  const { width, resizing, handleProps } = useSectionNavWidth();
  const { open, close } = useSectionNavState();
  const phone = usePhone();
  // Present on the page even while hidden, so the rail can offer to show it again.
  const register = useContext(SectionNavPresenceContext);
  useEffect(() => {
    register(true);
    return () => register(false);
  }, [register]);
  if (!open) return null;
  if (phone)
    return (
      <aside
        aria-label={label}
        onClick={e => e.target instanceof Element && e.target.closest('a[href]') && close()}
        className='fixed inset-x-0 bottom-0 top-12 z-40 flex flex-col overflow-hidden border-t border-sidebar-border bg-sidebar text-sidebar-foreground'
      >
        <div style={{ zoom: 7 / 6 }} className='flex min-h-0 flex-1 flex-col'>
          {children}
        </div>
      </aside>
    );
  return (
    <aside
      aria-label={label}
      style={{ width }}
      className='relative flex shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground'
    >
      {children}
      {/* The resize handle: a thin strip over the right border that highlights on hover. */}
      <div
        role='separator'
        aria-orientation='vertical'
        aria-label={`Resize ${label.toLowerCase()}`}
        aria-valuenow={width}
        aria-valuemin={NAV_WIDTH.min}
        aria-valuemax={NAV_WIDTH.max}
        title='Drag to resize. Double-click to reset.'
        tabIndex={0}
        {...handleProps}
        className={cn(
          'absolute inset-y-0 right-0 z-20 w-1.5 cursor-col-resize touch-none',
          'after:absolute after:inset-y-0 after:right-0 after:w-px after:transition-colors',
          'hover:after:bg-sidebar-ring focus-visible:outline-none focus-visible:after:bg-sidebar-ring',
          resizing && 'after:bg-sidebar-ring',
        )}
      />
    </aside>
  );
}
