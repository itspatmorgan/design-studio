import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Frame } from './Frame';
import { FORMATS, type FormatId } from './formats';

const MARGIN = 24;

// A composition centred on a format's canvas, with a margin: how a scene made for a page (a product
// screen, say) becomes a visual. `className` sets the canvas's own look, such as a product's stylesheet namespace and
// background; `inner` styles the block that holds the children. A scene drawn for a page has its own natural size, so
// one taller or wider than the format's canvas inside the margin is scaled down, whole, to fit it, never cropped.
export function Stage({
  format,
  className,
  inner = 'w-full',
  children,
}: {
  format: FormatId;
  className?: string;
  inner?: string;
  children: ReactNode;
}) {
  const block = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const { width, height } = FORMATS[format];
  useLayoutEffect(() => {
    const el = block.current;
    if (!el) return;
    // Layout sizes, which the canvas's own scaling and this block's transform leave alone.
    const measure = () => {
      const w = Math.max(el.offsetWidth, el.scrollWidth);
      const h = Math.max(el.offsetHeight, el.scrollHeight);
      if (!w || !h) return;
      setScale(Math.min(1, (width - 2 * MARGIN) / w, (height - 2 * MARGIN) / h));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height]);
  return (
    <Frame format={format} className={className}>
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: '100%',
          alignItems: 'center',
          justifyContent: 'center',
          padding: MARGIN,
        }}
      >
        <div
          ref={block}
          className={inner}
          style={scale < 1 ? { transform: `scale(${scale})`, flexShrink: 0 } : { flexShrink: 0 }}
        >
          {children}
        </div>
      </div>
    </Frame>
  );
}
