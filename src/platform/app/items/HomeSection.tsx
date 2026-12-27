import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon } from '@hugeicons/core-free-icons';

// One line of grey text for a section with nothing in it yet, on the same left edge as the heading above it.
export function HomeHint({ children }: { children: ReactNode }) {
  return <p className='px-1 text-sm text-muted-foreground'>{children}</p>;
}

// A block of the front page, below its search: a heading, then what the module chose to show, across the page. With `to`,
// the heading links to the module's own page (the chevron says so), and `action` sits across from it. A module's `overview` (src/platform/app/modules.ts)
// draws one or more of these, so every block shares one width, edge and heading.
export function HomeSection({
  title,
  to,
  action,
  children,
}: {
  title: string;
  to?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className='mx-auto w-full max-w-[1600px] px-4 sm:px-6'>
      <div className='mb-4 flex min-h-5 items-center justify-between gap-4 px-1'>
        <h2 className='text-sm font-medium text-foreground'>
          {to ? (
            <Link
              to={to as never}
              className='group/title -mx-1 inline-flex items-center gap-0.5 rounded px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring'
            >
              {title}
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={14}
                className='text-muted-foreground transition-[translate,color] group-hover/title:translate-x-0.5 group-hover/title:text-foreground motion-reduce:transition-none'
              />
            </Link>
          ) : (
            title
          )}
        </h2>
        {action && <div className='-my-2'>{action}</div>}
      </div>
      {children}
    </section>
  );
}
