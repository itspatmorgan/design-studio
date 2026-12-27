// Hands Excalidraw the pictures a canvas shows (pictures.ts), by address, as they're needed.
import { useEffect } from 'react';
import type { BinaryFileData, ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { rootOf } from '@/platform/core/roots';
import { canvasPictures } from './loader';
import { pictureAddress, pictureOf } from './pictures';

export const canvasPath = (proto: Prototype, item: Artifact) =>
  `/${rootOf(proto.contributorKey, proto.id)}/${item.path}`;

/** The pictures a canvas names, as the files Excalidraw draws. The dev server serves them where they are, so one added a
 * moment ago shows. The published site has only those its canvases had when it was built, under the names it gave them. */
export async function pictureFiles(canvas: string, pictures: readonly string[]) {
  const published = import.meta.env.DEV ? undefined : await canvasPictures[canvas]?.();
  const addressOf = (picture: string) =>
    import.meta.env.DEV
      ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${new URL(pictureAddress(picture), `http://canvas${encodeURI(canvas)}`).pathname}`
      : published?.[picture];
  // Excalidraw sets an image's source to `dataURL`, so an address does as well as the bytes.
  return pictures
    .map(picture => ({ id: picture, dataURL: addressOf(picture), mimeType: 'image/webp', created: 0 }))
    .filter(file => file.dataURL) as unknown as BinaryFileData[];
}

export function usePictures(api: ExcalidrawImperativeAPI | null, proto: Prototype, item: Artifact) {
  const canvas = canvasPath(proto, item);
  useEffect(() => {
    if (!api) return undefined;
    let active = true;
    const asked = new Set<string>();
    const add = async () => {
      const wanted = api.getSceneElements().flatMap(el => pictureOf(el) ?? []);
      const fresh = [...new Set(wanted)].filter(picture => !asked.has(picture));
      if (!fresh.length) return;
      for (const picture of fresh) asked.add(picture);
      const files = await pictureFiles(canvas, fresh);
      if (active) api.addFiles(files);
    };
    void add();
    const stop = api.onChange(() => void add());
    return () => {
      active = false;
      stop();
    };
  }, [api, canvas]);
}
