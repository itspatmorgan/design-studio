import type { ComponentPropsWithoutRef } from 'react';
import { cn } from '#studio/runtime';

type Props = ComponentPropsWithoutRef<'main'> & {
  /** `div` inside a page that already has its `main`. */
  as?: 'main' | 'div';
};

/** A page that scrolls by itself. With the navigation floating it reaches the window's top, and the room that clears the
 * bar scrolls away with the content, so the window cuts the page off and never a band above it. Beside a docked rail
 * there's no bar and no room. A heading that is scrolled to stops below the bar. */
export function PageScroll({ as: Tag = 'main', className, ...props }: Props) {
  return (
    <Tag
      data-full-bleed=''
      className={cn(
        'min-h-0 min-w-0 flex-1 overflow-y-auto scroll-pt-(--studio-bar-room) pt-(--studio-bar-room)',
        className,
      )}
      {...props}
    />
  );
}
