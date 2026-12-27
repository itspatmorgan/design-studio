// A fitted, read-only picture of a canvas. No editor, saving, remembered camera, or agent API.
import { useEffect, useRef, useState } from 'react';
import { Excalidraw, CaptureUpdateAction, getCommonBounds } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { EmbedProps } from '@/platform/app/data/fileTypeModule';
import { useManifest } from '@/platform/app/data/useManifest';
import { CanvasItem, openingEmbedIds, pictureOf, validateEmbed, wantsSharp } from './embeds';
import { useCanvasOpening, CanvasOpeningSurface } from './CanvasOpening';
import { useCanvasDark } from './theme';
import { CanvasDrawing } from './CanvasDrawing';
import { usePictures } from './usePictures';
import { useScene } from './useScene';
import '@excalidraw/excalidraw/index.css';
import './canvas.css';

export default function CanvasEmbed(props: EmbedProps) {
  const key = `${props.proto.contributorKey}/${props.proto.id}/${props.item.path}`;
  // A card asks for it at a screen's size (`viewport`): a drawing, which costs no editor and no live views.
  return props.viewport ? <CanvasDrawing key={key} {...props} /> : <FittedCanvas key={key} {...props} />;
}

function FittedCanvas({ proto, item, width, height, loadingStartedAt }: EmbedProps) {
  const manifest = useManifest();
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const dark = useCanvasDark();
  const container = useRef<HTMLDivElement>(null);
  usePictures(api, proto, item);
  const { revealed, openingStatus } = useCanvasOpening(
    container,
    api,
    () => openingEmbedIds(api!.getSceneElements(), api!.getAppState(), manifest, proto, false),
    loadingStartedAt,
  );
  const { scene, error } = useScene(proto, item);
  // The whole scene, fitted with a margin and never past 100%.
  useEffect(() => {
    if (!api || !scene) return;
    api.updateScene({
      elements: scene.elements,
      appState: { viewBackgroundColor: scene.background },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    if (!scene.elements.length) return;
    const [left, top, right, bottom] = getCommonBounds(scene.elements);
    const [w, h] = [right - left, bottom - top];
    // After the editor has loaded its first scene, which would otherwise reset the camera.
    let active = true;
    void api.onEvent('editor:initialize').then(ready => {
      if (active)
        ready.setViewport({
          target: { x: left - w * 0.05, y: top - h * 0.05, width: w * 1.1, height: h * 1.1 },
          fit: 'scale-down',
          animation: false,
        });
    });
    return () => {
      active = false;
    };
  }, [api, scene, width, height]);
  if (error)
    return (
      <p role='alert' className='p-4 text-sm'>
        This canvas could not load. Open it to inspect its source.
      </p>
    );
  return (
    <div
      ref={container}
      className='canvas canvas-preview relative overflow-hidden bg-muted/30'
      data-canvas-opening={revealed ? 'ready' : 'loading'}
      style={{ width, height, pointerEvents: 'none' }}
      aria-hidden
    >
      {!revealed && <CanvasOpeningSurface visible={openingStatus} />}
      <div className='canvas-scene absolute inset-0' style={{ opacity: revealed ? 1 : 0 }}>
        {scene && (
          <Excalidraw
            onExcalidrawAPI={setApi}
            initialData={{
              elements: scene.elements,
              appState: { theme: dark ? 'dark' : 'light', viewBackgroundColor: scene.background },
            }}
            interaction={false}
            ui={false}
            theme={dark ? 'dark' : 'light'}
            validateEmbeddable={validateEmbed}
            renderEmbeddable={(element, appState) => (
              <CanvasItem
                element={element}
                manifest={manifest}
                current={proto}
                item={item}
                offscreen={false}
                overview={false}
                mounted={!pictureOf(element, manifest)}
                waiting={false}
                playing={false}
                picture={pictureOf(element, manifest)}
                sharp={wantsSharp(element, appState)}
                dark={dark}
              />
            )}
          />
        )}
      </div>
    </div>
  );
}
