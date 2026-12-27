import { CursorInWindowIcon } from '@hugeicons/core-free-icons';
import { ContributorAvatar } from '@/platform/app/shell/ContributorAvatar';
import { CollectionCard } from '@/platform/app/items/CollectionCard';
import { CoverIcon, ItemCover } from '@/platform/app/items/ItemCover';
import { ItemRow } from '@/platform/app/items/ItemRow';
import { formatDate, prototypeLink } from '@/platform/app/data/manifest';
import type { PrototypeInfo } from '@/platform/app/data/types';
import PrototypeCardMenu from './PrototypeCardMenu';

/** Whether a list of prototypes shows covers: when any of them has one. */
export const showsCovers = (prototypes: readonly PrototypeInfo[]) => prototypes.some(p => p.cover);

const nameOf = (p: PrototypeInfo) => p.contributor || p.contributorKey;

// A prototype's card, on the gallery and the front page. `covers` says the cards beside it have covers, so one without shows
// its icon in a cover's place and the row stays even. Where none has, the cards are small, with no empty pictures.
export default function PrototypeCard({ prototype: p, covers }: { prototype: PrototypeInfo; covers: boolean }) {
  return (
    <CollectionCard
      link={prototypeLink(p)}
      icon={CursorInWindowIcon}
      title={p.title}
      cover={
        !covers ? undefined : p.cover ? <ItemCover key={p.cover} item={p} /> : <CoverIcon icon={CursorInWindowIcon} />
      }
      archived={p.status === 'archived'}
      meta={
        <>
          <ContributorAvatar name={nameOf(p)} github={p.contributorGithub} avatar={p.contributorAvatar} />
          <span className='truncate'>{nameOf(p).split(' ')[0]}</span>
          {p.created && <span>· {formatDate(p.created)}</span>}
        </>
      }
      menu={<PrototypeCardMenu proto={p} />}
    />
  );
}

// A prototype's row, in the gallery's list view and on the front page. `byline` adds who made it.
export function PrototypeRow({
  prototype: p,
  byline = true,
  showCreated = false,
}: {
  prototype: PrototypeInfo;
  byline?: boolean;
  showCreated?: boolean;
}) {
  return (
    <ItemRow
      link={prototypeLink(p)}
      icon={CursorInWindowIcon}
      title={p.title}
      meta={
        byline || (showCreated && p.created) ? (
          <>
            {byline && nameOf(p).split(' ')[0]}
            {showCreated && p.created && (
              <span>
                {byline && ' · '}
                {formatDate(p.created)}
              </span>
            )}
          </>
        ) : undefined
      }
      archived={p.status === 'archived'}
      menu={<PrototypeCardMenu proto={p} inline />}
    />
  );
}
