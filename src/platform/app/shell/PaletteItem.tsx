// One entry in the ⌘K palette and the front page's search, for the shell and for a module's `palette` groups. It is
// found by the words a person sees, its label and any keywords, and never by its `id`, which only tells entries
// apart: a permanent ID's random letters would otherwise match what you type ("by" finding a project whose ID has a b
// and a y). The entry for the page you're on is `current`, shown but not offered.
import { defaultFilter } from 'cmdk';
import { CommandItem } from '@/platform/systems/studio/components/command';

export function PaletteItem({
  id,
  label,
  keywords = [],
  current = false,
  detail,
  onSelect,
}: {
  /** Unique among all the palette's entries: start it with the module's ID ("prototypes:parker/echo"). */
  id: string;
  label: string;
  /** Other words it is found by, such as a project's line. */
  keywords?: readonly string[];
  current?: boolean;
  /** A few quiet words at the end of the row, such as "Current". */
  detail?: string;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={id} keywords={[label, ...keywords]} disabled={current} onSelect={onSelect}>
      <span className='truncate'>{label}</span>
      {detail && <span className='ml-auto shrink-0 text-xs text-muted-foreground'>{detail}</span>}
    </CommandItem>
  );
}

/** The palette's search: an entry with keywords (every PaletteItem) is found by them alone; one without, by its value. */
export const paletteFilter = (value: string, search: string, keywords?: string[]) =>
  keywords?.length ? defaultFilter(keywords.join(' '), search) : defaultFilter(value, search);
