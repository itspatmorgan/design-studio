// Adding images to a canvas, on Excalidraw's own support for it: its toolbar button (9), pasting and dropping. By itself
// Excalidraw would store each image's bytes in the canvas file. Here each one is saved as a file in the prototype
// first, and the canvas keeps its path (pictures.ts), as for a picture an agent adds.
import { useMemo, useRef } from 'react';
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from '@excalidraw/excalidraw/types';
import { saveImage } from '@/platform/app/data/files';
import { CONFIG } from '@/platform/app/data/config';
import type { Artifact, Prototype } from '@/platform/app/data/types';
import { toast } from '@/platform/systems/studio/components/toast';
import { pictureFrom, pictureOf } from './pictures';
import { canvasPath, pictureFiles } from './usePictures';

// Longest sides to try, in pixels, until the file is under the studio's limit. The first is a full-size laptop screenshot.
const SIDES = [2400, 1600, 1000];
// Kept as they are when they fit: a GIF may move, and the others are already small for what they show.
const KEEP = new Set(['image/gif', 'image/webp', 'image/avif']);

const UNREADABLE = 'This image couldn’t be read. Save it as a PNG or JPEG and add it again.';

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.85));

/** An image ready to be a file: WebP, no larger than a canvas can use. Where the browser can't write WebP (Safari), a
 * JPEG if that is smaller than its PNG and nothing in the image is see-through. */
async function shrink(image: Blob): Promise<Blob> {
  const limit = CONFIG.assetLimitKB * 1024;
  if (image.type === 'image/gif') return image;
  const url = URL.createObjectURL(image);
  try {
    const source = new Image();
    source.src = url;
    await source.decode().catch(() => {
      throw new Error(UNREADABLE);
    });
    const longest = Math.max(source.naturalWidth, source.naturalHeight);
    if (KEEP.has(image.type) && longest <= SIDES[0]! && image.size <= limit) return image;
    let best: Blob | null = null;
    for (const side of SIDES) {
      const scale = Math.min(1, side / longest);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
      const context = canvas.getContext('2d')!;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      best = await encode(canvas, 'image/webp');
      if (best && best.type !== 'image/webp' && opaque(context)) {
        const jpeg = await encode(canvas, 'image/jpeg');
        if (jpeg && jpeg.size < best.size) best = jpeg;
      }
      if (best && best.size <= limit) break;
    }
    if (!best) throw new Error(UNREADABLE);
    return best;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function opaque(context: CanvasRenderingContext2D) {
  const { data } = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 255) return false;
  return true;
}

type Pasted = Parameters<NonNullable<ExcalidrawProps['onPaste']>>[0];

/** The props that make Excalidraw's own ways of adding an image save files. */
export function useAddPictures(api: ExcalidrawImperativeAPI | null, proto: Prototype, item: Artifact) {
  const apiRef = useRef(api);
  apiRef.current = api;
  return useMemo(() => {
    const canvas = canvasPath(proto, item);
    // Saves an image, and hands Excalidraw the file's address before it asks for one, so it draws the file and never
    // reads the bytes in.
    const add = async (image: Blob, name: string) => {
      const picture = pictureFrom(item.path, await saveImage(proto, await shrink(image), name));
      apiRef.current?.addFiles(await pictureFiles(canvas, [picture]));
      return picture;
    };
    return {
      // Excalidraw names an image's bytes with this ID, and shows the message of an error thrown here.
      generateIdForFile: (file: File) => add(file, file.name),
      // Shapes copied from another canvas, here or on excalidraw.com, bring their images along, so each is saved here
      // too. One this canvas can already reach by the same path keeps it.
      onPaste: async (pasted: Pasted) => {
        const images = pasted.elements?.filter(el => el.type === 'image' && el.fileId) ?? [];
        const saved = new Map<string, Promise<string | null>>();
        const save = async (id: string) => {
          const from = pasted.files?.[id]?.dataURL as string | undefined;
          if (!from) return null;
          const [here] = pictureOf({ type: 'image', fileId: id }) ? await pictureFiles(canvas, [id]) : [];
          if (here?.dataURL === from) return id;
          // Only the image itself, or a file this studio serves: never an address the clipboard names elsewhere.
          if (!from.startsWith('data:image/') && new URL(from, location.href).origin !== location.origin) return null;
          const reply = await fetch(from);
          if (!reply.ok) return null;
          return add(await reply.blob(), pictureOf({ type: 'image', fileId: id })?.split('/').pop() ?? 'image');
        };
        for (const el of images) {
          const id = (el as { fileId: string }).fileId;
          if (!saved.has(id))
            saved.set(
              id,
              save(id).catch(() => null),
            );
          Object.assign(el, { fileId: await saved.get(id) });
        }
        if (images.some(el => !(el as { fileId: unknown }).fileId)) {
          toast.add({ type: 'error', title: "Couldn't copy an image here. Add it from its file instead." });
          pasted.elements = pasted.elements!.filter(el => el.type !== 'image' || el.fileId);
        }
        if (images.length) pasted.files = undefined;
        return true;
      },
    } satisfies ExcalidrawProps;
  }, [proto, item]);
}
