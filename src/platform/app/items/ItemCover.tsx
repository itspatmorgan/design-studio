import { useEffect, useState } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import { CursorInWindowIcon } from '@hugeicons/core-free-icons';
import { ArtifactHost } from '@/platform/app/artifacts/ArtifactHost';
import { embeddedPicture } from '@/platform/app/data/downloaded';
import { arrivalClass, useArrival, useDrawn } from '@/platform/app/items/arrival';
import { useNear, useSize } from '@/platform/app/items/onScreen';
import { withItems } from '@/platform/app/data/manifest';
import type { ArtifactContext } from '@/platform/app/data/fileTypeModule';
import type { PrototypeInfo } from '@/platform/app/data/types';
import { useManifest } from '@/platform/app/data/useManifest';
import { COVERS_PATH, COVER_THEMES, coverPictureName } from '@/platform/core/cover';
import { cn } from '#studio/runtime';

// An item's cover on its collection card (CollectionCard's `cover`): the file its meta.json "cover" resolves to
// (src/platform/core/cover.ts). A picture of it when one has been taken for what it is now (the manifest's `covers` has
// its key; src/platform/node/lib/covers.ts), in the app's colour mode, which costs an index what an image does.
// Otherwise it's drawn live at the item's first screen width and scaled into the card, showing the top of the page,
// until a picture is taken: it mounts only near the screen and lets go well off it, so an index keeps a screenful or two
// alive, plays its entrance for SETTLE ms, then holds still, and plays again while the pointer is on it.
const SETTLE = 2500;
export function ItemCover({ item, file = item.cover, icon = CursorInWindowIcon, aspect = ASPECT }: ItemCoverProps) {
  const picture = useCoverPicture(file);
  if (picture) return <CoverPicture coverKey={picture} aspect={aspect} />;
  return <LiveCover item={item} file={file} icon={icon} aspect={aspect} />;
}
type ItemCoverProps = {
  item: PrototypeInfo;
  /** The file it shows, by its permanent ID, in place of the item's cover (an artifact's card on the Overview). */
  file?: string;
  /** What it is, shown in its place until it has drawn. */
  icon?: IconSvgElement;
  aspect?: number;
};
const ASPECT = 16 / 10;

/** A cover's box with what the item is in it: for one with nothing to draw, beside others that have, and under a live one
 * until it has drawn. */
export function CoverIcon({ icon, aspect = ASPECT }: { icon: IconSvgElement; aspect?: number }) {
  return (
    <div className='grid place-items-center text-muted-foreground' style={{ aspectRatio: aspect }} aria-hidden>
      <HugeiconsIcon icon={icon} size={24} strokeWidth={1.5} />
    </div>
  );
}

/** The key of the picture of a file, by its permanent ID, when one has been taken of it as it is now. */
export function useCoverPicture(studioId: string | undefined): string | undefined {
  const { covers } = useManifest();
  return studioId ? covers?.[studioId] : undefined;
}

/** Where a picture is: in the page itself for a downloaded prototype, or beside the app. */
export const pictureSrc = (name: string) =>
  embeddedPicture(name) ?? `${import.meta.env.BASE_URL}${COVERS_PATH}/${name}`;

/** A cover's picture, in both colour modes; only the one showing loads. */
export function CoverPicture({
  coverKey,
  aspect,
  className,
  first = false,
}: {
  coverKey: string;
  /** Its shape, unless the page gives it one with `className`. */
  aspect?: number;
  className?: string;
  /** The page opens on it, so it downloads ahead of the rest. */
  first?: boolean;
}) {
  return (
    <div className={cn('relative overflow-hidden bg-muted', className)} style={{ aspectRatio: aspect }}>
      {COVER_THEMES.map(theme => {
        const src = pictureSrc(coverPictureName(coverKey, theme));
        return (
          <Picture
            key={src}
            src={src}
            first={first}
            className={theme === 'light' ? 'dark:hidden' : 'hidden dark:block'}
          />
        );
      })}
    </div>
  );
}

function Picture({ src, first, className }: { src: string; first: boolean; className: string }) {
  const [arrived, arrive] = useArrival(src);
  // One already here is painted with the page, not a frame after it.
  const [decoding] = useState<'sync' | 'async'>(arrived ? 'sync' : 'async');
  return (
    <img
      src={src}
      alt=''
      // Still lazy, so the other mode's picture, which isn't shown, is never downloaded.
      loading='lazy'
      fetchPriority={first ? 'high' : undefined}
      decoding={decoding}
      draggable={false}
      // Decoded before it fades, so the fade never starts on an empty picture. One that fails leaves the box as it is.
      onLoad={event => void event.currentTarget.decode().then(arrive, arrive)}
      className={cn('absolute inset-0 h-full w-full object-cover object-top', arrivalClass(arrived), className)}
    />
  );
}

function LiveCover({
  item,
  file: shown,
  icon,
  aspect,
}: Required<Pick<ItemCoverProps, 'item' | 'icon' | 'aspect'>> & { file?: string }) {
  const [box, { width }] = useSize<HTMLDivElement>();
  const near = useNear(box, { release: true });
  const [origin, setOrigin] = useState<ArtifactContext>();
  const [settled, setSettled] = useState(false);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!near || origin || !shown) return;
    let live = true;
    void withItems(item).then(proto => {
      const file = proto.artifacts.find(a => a.studioId === shown);
      if (live && file) setOrigin({ proto, item: file });
    });
    return () => {
      live = false;
    };
  }, [near, origin, item, shown]);
  useEffect(() => {
    if (!origin || settled) return;
    const timer = setTimeout(() => setSettled(true), SETTLE);
    return () => clearTimeout(timer);
  }, [origin, settled]);
  const live = Boolean(near && origin && width);
  const drawn = useDrawn(box, live);
  const viewport = item.screens[0]?.width ?? 1440;
  const height = width / aspect;
  return (
    <div
      ref={box}
      onPointerEnter={() => setPlaying(true)}
      onPointerLeave={() => setPlaying(false)}
      className='relative overflow-hidden bg-muted/50'
      style={{ aspectRatio: aspect }}
    >
      {!drawn && (
        <div className='absolute inset-0'>
          <CoverIcon icon={icon} aspect={aspect} />
        </div>
      )}
      {live && (
        <ArtifactHost
          request={{ reference: origin!.item.path.split('/').at(-1)!, origin: origin!, surface: 'prototypes/card' }}
          width={width}
          height={height}
          viewport={viewport}
          chrome='bare'
          interaction='inert'
          still={settled && !playing}
          className={cn('relative h-full w-full', arrivalClass(drawn))}
        />
      )}
    </div>
  );
}
