// A prototype's file drawn live in a box: over its picture until it has drawn, then in its place. For a page that plays the
// work itself (the front page's board, a folder artifact's page), where a card shows only the picture (ItemCover).
import { useRef } from 'react';
import { ArtifactHost } from '@/platform/app/artifacts/ArtifactHost';
import type { ArtifactContext } from '@/platform/app/data/fileTypeModule';
import type { IconSvgElement } from '@hugeicons/react';
import { useDrawn } from '@/platform/app/items/arrival';
import { CoverIcon, CoverPicture, useCoverPicture } from '@/platform/app/items/ItemCover';
import { cn } from '#studio/runtime';

export function LivePreview({
  origin,
  picture: pictured,
  viewport,
  search,
  label,
  icon,
  width,
  height,
  interactive = false,
  still = false,
  pictureOnly = false,
  first,
}: {
  /** The file, and the prototype it's in: until both are loaded, only its picture shows. */
  origin?: ArtifactContext;
  /** The file its picture is of, by permanent ID. */
  picture?: string;
  /** The width it's laid out at, scaled to the box. */
  viewport: number;
  /** The query it opens with (EmbedProps.search). */
  search?: string;
  label: string;
  /** What it is, shown in its place while there's neither a picture nor a drawing. */
  icon?: IconSvgElement;
  width: number;
  height: number;
  interactive?: boolean;
  /** Holds its motion, so it costs nothing while nobody is looking at it. Turning it off plays it from where it stopped. */
  still?: boolean;
  /** Show only its picture for now, so the live view can start when nothing else is moving. */
  pictureOnly?: boolean;
  /** The page opens on it, so its picture downloads ahead of the rest. */
  first?: boolean;
}) {
  // Its picture shows until the preview has drawn, or without one a quiet placeholder with its icon, and the preview fades
  // in over it once it has drawn, its pictures included. One that fails leaves it there, except where it's worked on
  // (`interactive`), which shows the error. Either stays underneath, so the fade never passes through an
  // empty frame. The picture arrives long before the preview can, so the work shows at once and the live view takes over
  // in place.
  const picture = useCoverPicture(pictured);
  const frame = useRef<HTMLDivElement>(null);
  const live = Boolean(origin && width && !pictureOnly);
  const drawn = useDrawn(frame, live, { errors: interactive });
  return (
    <div ref={frame} className='relative h-full w-full'>
      {picture ? (
        <CoverPicture coverKey={picture} first={first} className='absolute inset-0 h-full w-full' />
      ) : (
        <div aria-hidden className='absolute inset-0 grid place-items-center bg-muted'>
          {icon && <CoverIcon icon={icon} />}
        </div>
      )}
      {live && (
        <div
          className={cn(
            // Slow enough that the swap from its picture doesn't read as a change, and that one with no picture yet arrives
            // rather than appears.
            'relative h-full w-full transition-opacity duration-500 ease-out motion-reduce:transition-none',
            drawn ? 'opacity-100' : 'opacity-0',
          )}
        >
          <ArtifactHost
            request={{ reference: origin!.item.path.split('/').at(-1)!, origin: origin!, surface: 'prototypes/card' }}
            width={width}
            height={height}
            viewport={viewport}
            search={search}
            chrome='bare'
            interaction={interactive ? 'interactive' : 'inert'}
            still={still}
            label={label}
            className='h-full w-full'
          />
        </div>
      )}
    </div>
  );
}
