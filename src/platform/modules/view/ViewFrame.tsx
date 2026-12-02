// Host-side descriptor only. Prototype components execute in the child runtime.
// A page fills the space beside the navigation, live at that width. On a phone, a view whose system declares
// no screen that narrow is laid out at its narrowest screen and scaled to fit the width instead, so it shows
// the layout it was designed at rather than a squeezed one (pinch to read it closer).
import { useLayoutEffect, useRef, useState } from 'react';
import { usePhone } from '@/platform/app/shell/appPrefs';
import PreviewHost from './preview/PreviewHost';
import { prototypeScopeOf } from './preview/protocol';
import type { loadPreview } from './preview/target';

export default function ViewFrame({ target, href, title, screens }: ReturnType<typeof loadPreview>) {
  const phone = usePhone();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const narrowest = Math.min(...screens.map(screen => screen.width));
  const scale = phone && size && size.width > 0 && size.width < narrowest ? size.width / narrowest : null;
  // The same element either way, so switching between live and scaled never reloads the view.
  return (
    <div ref={box} className='relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'>
      <div
        data-view-scale={scale ?? undefined}
        className={
          scale ? 'absolute left-0 top-0 flex origin-top-left flex-col' : 'flex min-h-0 min-w-0 flex-1 flex-col'
        }
        style={
          scale && size ? { width: narrowest, height: size.height / scale, transform: `scale(${scale})` } : undefined
        }
      >
        <PreviewHost
          key={prototypeScopeOf(target)}
          target={target}
          href={href}
          title={title}
          surface='page'
          still={false}
        />
      </div>
    </div>
  );
}
