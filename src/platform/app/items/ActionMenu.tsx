// The "…" menu on an item's card, row or page header: a trigger and its actions in groups, with a divider between
// groups. Any item uses it (a prototype, a system, a module's own item); what it offers is the caller's,
// decided by who may do what, so only actions that apply are passed (false, null and undefined are dropped, then empty
// groups, as menuGroups does). Actions run after the menu has closed, so a dialog they open isn't closed by the same
// click. Dialogs an action opens go in `children`.
//
// `placement`: on a card, it sits in the card's top right corner; in a row, where it is drawn. On a card or row it shows
// when the pointer is over the item or focus is in it, so place it in a wrapper with the group class "card-wrap",
// beside the item's link rather than inside it. In a page header it always shows.
import { Fragment, type ReactNode } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { MoreHorizontalIcon } from '@hugeicons/core-free-icons';
import { cn } from '#studio/runtime';
import { menuGroups } from '@/platform/app/shell/menuGroups';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/platform/systems/studio/components/dropdown-menu';

/** One entry in an ActionMenu. */
export type MenuAction = {
  label: string;
  icon: typeof MoreHorizontalIcon;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

// On a card it sits over any picture, so it carries its own surface: the card's color, solid, with the card's hairline.
// Hover and open darken the surface itself (lighten it, in dark mode), so they show on a light cover and a dark one alike.
const ON_CARD =
  'border border-foreground/10 bg-card text-foreground shadow-sm hover:bg-[color-mix(in_oklab,var(--foreground)_12%,var(--card))] data-[popup-open]:bg-[color-mix(in_oklab,var(--foreground)_12%,var(--card))]';

export function ActionMenu({
  label,
  groups,
  placement,
  children,
}: {
  /** What the menu is for, read out on its trigger: "Actions for Checkout". */
  label: string;
  groups: (MenuAction | false | null | undefined)[][];
  placement: 'card' | 'row' | 'header';
  children?: ReactNode;
}) {
  const shown = menuGroups(groups);
  if (!shown.length) return <>{children}</>;
  return (
    <div className={placement === 'card' ? 'absolute top-2 right-2' : undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={label}
          className={cn(
            'inline-flex size-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring',
            placement !== 'header' &&
              'opacity-0 transition-opacity focus-visible:opacity-100 group-hover/card-wrap:opacity-100 group-focus-within/card-wrap:opacity-100 data-[popup-open]:opacity-100 [@media(hover:none)]:opacity-100',
            placement === 'card' ? ON_CARD : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} size={16} />
        </DropdownMenuTrigger>
        {/* Wide enough for its longest entry, so none wraps. */}
        <DropdownMenuContent align='end' className='w-auto min-w-44'>
          {shown.map((group, g) => (
            <Fragment key={g}>
              {g > 0 && <DropdownMenuSeparator />}
              {group.map(action => (
                <DropdownMenuItem
                  key={action.label}
                  disabled={action.disabled}
                  variant={action.destructive ? 'destructive' : 'default'}
                  onClick={() => setTimeout(action.onSelect)}
                >
                  <HugeiconsIcon icon={action.icon} /> {action.label}
                </DropdownMenuItem>
              ))}
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {children}
    </div>
  );
}
