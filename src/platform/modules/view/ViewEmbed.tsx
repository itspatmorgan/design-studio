// Preview laid out at a screen width (the surface's, or the prototype's default screen), scaled to fit
// the embedding surface's width and cropped at its height. Inert, unless its host makes it interactive. It starts once it's within a
// screen of being seen, and stays, so a document or canvas with many views opens on the ones in front rather than all at once.
import { useEffect, useRef, useState } from 'react';
import type { EmbedProps } from '@/platform/app/data/fileTypeModule';
import PreviewHost from './preview/PreviewHost';
import { prototypeScopeOf } from './preview/protocol';
import { loadPreview } from './preview/target';

/** The nearest ancestor that scrolls, or none for the window. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let at = el.parentElement; at; at = at.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

export default function ViewEmbed({
  proto,
  item,
  width,
  height,
  viewport,
  still,
  interactive = false,
  search,
}: EmbedProps) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    // Watched against what it scrolls in, since a margin on the window doesn't reach past a scrolling pane's edge.
    const seen = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), {
      root: scroller(el),
      rootMargin: '100% 0px',
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [near]);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const screen = viewport ?? proto.screens[0].width;
  const scale = width / screen;
  const preview = loadPreview({ proto, item });
  // The view opens at its own address plus the host's query, as a shared link with settings would open it.
  const href = search ? preview.href + (search.startsWith('?') ? search : `?${search}`) : preview.href;
  return (
    <div
      ref={box}
      aria-hidden={!interactive || undefined}
      inert={!interactive || undefined}
      className='relative overflow-hidden bg-background'
      style={{ width, height }}
    >
      <div
        className='absolute left-0 top-0 flex origin-top-left'
        style={{ width: screen, height: height / scale, transform: 'scale(' + scale + ')' }}
      >
        {near && (
          <PreviewHost
            key={prototypeScopeOf(preview.target)}
            {...preview}
            href={href}
            surface='embed'
            still={still}
            interactive={interactive}
            reduced={scale < 0.5}
            width={screen}
            height={height / scale}
          />
        )}
      </div>
    </div>
  );
}
