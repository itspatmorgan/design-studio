// Featuring on the front page, from the app: Add to Featured and Remove from Featured on a prototype's menu and an
// artifact's, and Move earlier, Move later and Remove on a tile's menu on the board (Board.tsx). Each writes
// src/prototypes/featured.json through the module's route (server.ts, featured), for the studio's Admins.
import { StarIcon, StarOffIcon } from '@hugeicons/core-free-icons';
import { callModuleMutation, isAdmin, useMe } from '@/platform/app/data/files';
import type { MenuAction } from '@/platform/app/items/ActionMenu';
import type { Manifest } from '@/platform/app/data/types';
import { useManifest } from '@/platform/app/data/useManifest';
import { toast } from '@/platform/systems/studio/components/toast';

// Whether this person may change the board here: an Admin, in a running studio (the deployed site changes nothing).
export const canFeature = (me: string | null) => import.meta.env.DEV && isAdmin(me);

// What the peek says, for featured.json: each field as new words, or null to follow the prototype again.
export type FeaturedWords = {
  line: string | null;
  title: string | null;
  summary: string | null;
  links: { label: string; href: string }[] | null;
};

export type FeaturedChange =
  | { op: 'add'; prototype: string; artifact?: string }
  | { op: 'remove'; id: string }
  | { op: 'move'; id: string; by: -1 | 1 }
  | { op: 'edit'; id: string; words: FeaturedWords };

// Resolves whether the change was saved.
export async function changeFeatured(change: FeaturedChange) {
  try {
    await callModuleMutation<{ manifest: Manifest }>('prototypes', 'featured', change);
    if (change.op === 'add') toast.add({ title: 'Added to Featured' });
    if (change.op === 'remove') toast.add({ title: 'Removed from Featured' });
    if (change.op === 'edit') toast.add({ title: 'Saved' });
    return true;
  } catch (error) {
    toast.add({ type: 'error', title: error instanceof Error ? error.message : 'Couldn’t change the front page.' });
    return false;
  }
}

/** The menu entry that features a prototype, or one of its artifacts, or takes it off the board; or false for someone who
 * can't, and for one with nothing a tile can play. A hook. */
export function useFeatureAction(what: { prototype?: string; cover?: string; artifact?: string }): MenuAction | false {
  const me = useMe();
  const { featured } = useManifest();
  const { prototype, cover, artifact } = what;
  if (!canFeature(me) || !prototype || !(artifact ?? cover)) return false;
  // An artifact is on the board by whichever entry plays it, and a prototype by its own entry or by one that plays its cover,
  // which is the tile adding it would make.
  const entry = featured.find(f => f.artifact === (artifact ?? cover) || (!artifact && f.id === prototype));
  return entry
    ? {
        label: 'Remove from Featured',
        icon: StarOffIcon,
        onSelect: () => void changeFeatured({ op: 'remove', id: entry.id }),
      }
    : {
        label: 'Add to Featured',
        icon: StarIcon,
        onSelect: () => void changeFeatured({ op: 'add', prototype, ...(artifact && { artifact }) }),
      };
}
