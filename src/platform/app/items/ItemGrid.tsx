import type { ReactNode } from 'react';
import { cn } from '#studio/runtime';

// The grid of cards on a collection's index (/prototypes, /examples, ...), so each looks like the others. Its
// children are <li>s, one card each; a module draws its own cards. `columns` is the most it goes to, for a page that shows two.
export function ItemGrid({ columns = 3, children }: { columns?: 2 | 3; children: ReactNode }) {
  return <ul className={cn('grid grid-cols-1 gap-3 md:grid-cols-2', columns === 3 && 'xl:grid-cols-3')}>{children}</ul>;
}
