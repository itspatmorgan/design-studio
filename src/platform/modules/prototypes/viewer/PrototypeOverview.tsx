// A prototype's Overview, where it opens (/prototypes/<id>): every artifact as a card, in its navigation's order, to see
// the whole of it. Built from the collection pieces, as the gallery is. Each card names its artifact's type beside the icon
// it has in the navigation, and artifacts in a folder are grouped under the folder's name.
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { CursorInWindowIcon, GridViewIcon } from '@hugeicons/core-free-icons';
import { canChangePrototype, useMe } from '@/platform/app/data/files';
import { artifactFolder, artifactLabel, artifactLink, formatDate } from '@/platform/app/data/manifest';
import { FILE_TYPES, fileTypeModules } from '@/platform/app/data/fileTypes';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { CollectionCard } from '@/platform/app/items/CollectionCard';
import { CoverIcon, ItemCover, useCoverPicture } from '@/platform/app/items/ItemCover';
import { ItemGrid } from '@/platform/app/items/ItemGrid';
import { ContributorAvatar } from '@/platform/app/shell/ContributorAvatar';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/platform/systems/studio/components/empty';
import { PageScroll } from '@/platform/app/shell/PageScroll';

// The prototype's artifacts by the folder each is in ('' for none), in its order.
function groupsOf(proto: Prototype) {
  const groups = new Map<string, Artifact[]>();
  for (const item of proto.artifacts) {
    const folder = artifactFolder(item.path);
    groups.set(folder, [...(groups.get(folder) ?? []), item]);
  }
  return [...groups].map(([folder, items]) => ({ folder, items }));
}

export default function PrototypeOverview({ proto }: { proto: Prototype }) {
  const me = useMe();
  const groups = groupsOf(proto);
  const name = proto.contributor || proto.contributorKey;

  return (
    <PageScroll>
      <div className='mx-auto w-full max-w-5xl px-6 pt-12 pb-16'>
        <header className='mb-8'>
          <h1 className='text-2xl font-semibold tracking-tight text-foreground'>{proto.title}</h1>
          <p className='mt-0.5 flex min-w-0 items-center gap-1.5 text-sm leading-8 text-muted-foreground'>
            <ContributorAvatar name={name} github={proto.contributorGithub} avatar={proto.contributorAvatar} />
            <span className='truncate'>{name.split(' ')[0]}</span>
            {proto.created && <span className='shrink-0'>· {formatDate(proto.created)}</span>}
          </p>
        </header>
        {!groups.length && <NothingYet editable={import.meta.env.DEV && canChangePrototype(proto, me)} />}
        {groups.map(group => (
          <section
            key={group.folder}
            className='mb-10'
            aria-label={
              group.folder
                ? group.folder
                    .split('/')
                    .map(f => artifactLabel(f))
                    .join(', ')
                : 'Artifacts'
            }
          >
            {group.folder && <FolderHeading folder={group.folder} />}
            <ItemGrid>
              {group.items.map(item => (
                <li key={item.path}>
                  <CollectionCard
                    link={artifactLink(proto, item)}
                    icon={iconOf(item)}
                    title={artifactLabel(item.path, proto)}
                    description={<Type icon={iconOf(item)} label={FILE_TYPES[item.fileType]?.label} />}
                    cover={<ArtifactPicture proto={proto} item={item} />}
                  />
                </li>
              ))}
            </ItemGrid>
          </section>
        ))}
      </div>
    </PageScroll>
  );
}

// A prototype just started: what will be here, and where to start.
const NothingYet = ({ editable }: { editable: boolean }) => (
  <Empty className='border border-dashed py-16'>
    <EmptyHeader>
      <EmptyMedia variant='icon'>
        <HugeiconsIcon icon={GridViewIcon} />
      </EmptyMedia>
      <EmptyTitle>No artifacts yet</EmptyTitle>
      <EmptyDescription>
        Everything in this prototype shows here.
        {editable && ' Ask your agent for the first screen, or choose New (+) beside Artifacts.'}
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

// A folder in a folder names its parents first, quietly, so "Explored" reads as About's.
function FolderHeading({ folder }: { folder: string }) {
  const names = folder.split('/').map(part => artifactLabel(part));
  return (
    <h2 className='mb-3 text-sm font-semibold text-foreground'>
      {names.slice(0, -1).map((name, i) => (
        <span key={i} className='font-normal text-muted-foreground'>
          {name} /{' '}
        </span>
      ))}
      {names.at(-1)}
    </h2>
  );
}

const iconOf = (item: Artifact) => fileTypeModules[item.fileType]?.icon ?? CursorInWindowIcon;

// What type of artifact a card is, with the icon its row has in the navigation, so the two read as the same thing. The icon
// hangs a whole 3px below the text's baseline, which centres it on the capitals: a card can start at a fraction of a pixel,
// and centring the two as boxes (items-center) let each round its own way, up to a pixel apart from one card to the next.
const Type = ({ icon, label }: { icon: IconSvgElement; label?: string }) => (
  <span className='block truncate'>
    <HugeiconsIcon icon={icon} size={14} className='mr-1.5 inline align-[-3px]' aria-hidden />
    {label}
  </span>
);

// A file's picture on its card: the one taken of it. Until there is one, a file a card can show is drawn live, as on the
// gallery, and any other (a plain file) shows its type's icon.
function ArtifactPicture({ proto, item }: { proto: Prototype; item: Artifact }) {
  const picture = useCoverPicture(item.studioId);
  const type = FILE_TYPES[item.fileType];
  if (picture || type?.capabilities.embeds.includes('prototypes/card'))
    return <ItemCover item={proto} file={item.studioId} icon={iconOf(item)} />;
  return <CoverIcon icon={iconOf(item)} />;
}
