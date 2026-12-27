import { defineReferenceAdapter, type CopyReferenceContext } from '#studio/references';
import { pictureAddress, pictureOf } from './pictures.ts';

function rewrite(
  source: string,
  target: (value: string) => string,
  update: CopyReferenceContext['sceneUpdate'] = {},
  // A picture's path from the canvas. Copies keep theirs: the pictures are copied with it.
  picture: (value: string) => string = value => value,
) {
  const scene = JSON.parse(source);
  let changed = false;
  for (const element of scene.elements ?? []) {
    const field = pictureOf(element) ? 'fileId' : 'link';
    if (typeof element[field] !== 'string') continue;
    const next = field === 'fileId' ? picture(element.fileId) : target(element.link);
    if (next === element[field]) continue;
    element[field] = next;
    element.version = (element.version ?? 0) + 1;
    element.versionNonce = update.nonce?.(element, next) ?? Math.floor(Math.random() * 2 ** 31);
    element.updated = update.updated ?? Date.now();
    changed = true;
  }
  return changed ? JSON.stringify(scene, null, 2) + '\n' : source;
}

export default [
  defineReferenceAdapter({
    extensions: ['.excalidraw'],
    move(source, _path, context) {
      try {
        return rewrite(source, context.appTarget, {}, picture => {
          const next = decodeURIComponent(context.relativeTarget(pictureAddress(picture)));
          // Coming up out of a folder drops the "./" that makes this a picture's path.
          return next.startsWith('.') ? next : `./${next}`;
        });
      } catch {
        return source;
      } // Retain the existing move behavior for a broken scene.
    },
    copy: (source, _path, context) => rewrite(source, context.target, context.sceneUpdate),
  }),
];
