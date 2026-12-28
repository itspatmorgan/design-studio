// Markdown owns responsive measurement; shared artifact services own resolution and presentation.
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { DocArtifact } from '../docs/DocBase';
import { useManifest } from '../data/useManifest';
import { ArtifactHost } from './ArtifactHost';
import { inspectArtifact } from './resolveArtifact';

// The embed's border, which the body sits inside (EmbedFrame).
const BORDER = 2;

// A file embedded in a document fills the column. A file drawn at one fixed size (such as a banner: its one screen,
// with a height) is laid out at that size and shown whole at the column's width, so the frame is its exact shape, as on a
// canvas (screenBox in the canvas tools). Anything else is a box 0.6 of the column's width tall, 220 to 440px, at its
// system's default screen.
export default function ArtifactEmbed({ source, label = 'Artifact' }: { source: string; label?: string }) {
  const origin = useContext(DocArtifact);
  const manifest = useManifest();
  const [width, setWidth] = useState(640);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (container.current) setWidth(Math.max(1, container.current.getBoundingClientRect().width));
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(1, entry.contentRect.width)));
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const request = origin && ({ reference: source, origin, surface: 'document' } as const);
  const resolved = request ? inspectArtifact(request, manifest) : undefined;
  const screens = resolved?.state === 'resolved' ? resolved.screens : undefined;
  const fixed =
    screens?.length === 1 && screens[0]!.height ? { width: screens[0]!.width, height: screens[0]!.height } : null;
  return (
    <figure className='not-studio-prose my-6 min-w-0' ref={container}>
      {request ? (
        <ArtifactHost
          request={request}
          label={label}
          width={width}
          height={
            fixed
              ? Math.round(((width - BORDER) * fixed.height) / fixed.width)
              : Math.max(220, Math.min(440, width * 0.6))
          }
          viewport={fixed?.width}
          interaction='inert'
        />
      ) : (
        <p role='status' className='p-4 text-sm text-muted-foreground'>
          Choose a file inside this prototype.
        </p>
      )}
    </figure>
  );
}
