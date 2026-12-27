// A canvas on a card: the whole of it as one drawing, its notes, arrows and frames, with each view a block that says its
// name. It has no editor and boots no views, so a page of cards can hold several, on a phone too.
import { useEffect, useRef, useState } from 'react';
import { convertToExcalidrawElements, exportScene } from '@excalidraw/excalidraw';
import type { EmbedProps } from '@/platform/app/data/fileTypeModule';
import { artifactLabel } from '@/platform/app/data/manifest';
import { useManifest } from '@/platform/app/data/useManifest';
import { inspect } from './embeds';
import { useCanvasDark } from './theme';
import { useScene } from './useScene';

type SceneElement = NonNullable<ReturnType<typeof useScene>['scene']>['elements'][number];

/** A view on the canvas as a block with its name in it, in the view's place and frame. */
function block(view: SceneElement, name: string) {
  const { id, x, y, width, height, frameId } = view;
  return convertToExcalidrawElements([
    {
      type: 'rectangle',
      ...{ id, x, y, width, height, frameId },
      strokeColor: '#adb5bd',
      backgroundColor: '#e9ecef',
      fillStyle: 'solid',
      roughness: 0,
      label: { text: name, fontSize: Math.max(16, width / 16), strokeColor: '#868e96', fontFamily: 2 },
    },
  ]).map(element => ({ ...element, frameId })) as SceneElement[];
}

export function CanvasDrawing({ proto, item, width, height }: EmbedProps) {
  const manifest = useManifest();
  const dark = useCanvasDark();
  const { scene, error } = useScene(proto, item);
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<unknown>();
  useEffect(() => {
    if (!scene) return;
    let active = true;
    const draw = async () => {
      const elements = scene.elements.filter(element => !element.isDeleted);
      const drawn = await exportScene({
        type: 'svg',
        data: {
          elements: elements.flatMap<SceneElement>(element => {
            if (element.type !== 'embeddable') return element;
            const view = inspect(manifest, element.link, proto);
            const name = view.state === 'resolved' ? artifactLabel(view.target.item.path) : 'File';
            return block(element, name);
          }) as never,
          appState: { viewBackgroundColor: scene.background } as never,
          files: {},
        },
        config: { width: 1440, height: 900, padding: 48, theme: dark ? 'dark' : 'light' },
      });
      drawn.setAttribute('width', '100%');
      drawn.setAttribute('height', '100%');
      if (!active) return;
      box.current?.replaceChildren(drawn);
      setReady(true);
    };
    draw().catch(error => active && setFailed(error));
    return () => {
      active = false;
    };
  }, [scene, manifest, proto, item, dark]);
  // The host shows what went wrong (ArtifactHost).
  if (error || failed) throw failed ?? new Error('This canvas could not load.');
  return <div ref={box} data-preview-state={ready ? 'ready' : 'loading'} aria-hidden style={{ width, height }} />;
}
