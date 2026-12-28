// Add to canvas, on a version's menu in the versions panel (VisualPage.tsx): puts the version on one of the prototype's
// canvases, or on a new one, to review versions side by side or with other visuals. Each lands to the right of the last
// thing added, so a few added in a row line up (placeArtifact: the canvas places it with its own tools). Only while Canvas is on.
import {
  allPrototypes,
  artifactLabel,
  fileOp,
  isEnabled,
  placeArtifact,
  withItems,
  type Artifact,
  type Manifest,
  type Prototype,
} from '#studio/data';
import { toast } from '#studio/components';
import { versionName, visualName } from './shared.tsx';
import type { Visual, VisualVersion } from './visuals.ts';

const CANVAS = '.excalidraw';

// The prototype's canvases, in its order, or null while Canvas is off.
export const canvasesOf = (proto: Prototype): Artifact[] | null =>
  isEnabled('canvas') ? proto.artifacts.filter(a => a.fileType === 'canvas') : null;

// Adds the version to `canvas`, or to a new canvas at the prototype's top level ("Review", numbered when taken).
export async function addVersionToCanvas(
  manifest: Manifest,
  proto: Prototype,
  visual: Visual,
  version: VisualVersion,
  canvas?: Artifact,
) {
  const label = `${visualName(visual)} ${versionName(version)}`;
  try {
    let into = canvas;
    let current = manifest;
    let owner = proto;
    if (!into) {
      const taken = new Set(proto.artifacts.map(a => a.path));
      let name = 'review';
      for (let n = 2; taken.has(name + CANVAS); n++) name = `review-${n}`;
      const made = await fileOp(proto, { op: 'create', path: '', name: name + CANVAS });
      current = made.manifest;
      const entry = allPrototypes(current).find(p => p.contributorKey === proto.contributorKey && p.id === proto.id);
      if (!entry) throw new Error('This prototype is no longer in the studio.');
      owner = await withItems(entry);
      into = owner.artifacts.find(a => a.path === made.path);
      if (!into) throw new Error('The new canvas didn’t appear.');
    }
    const item = owner.artifacts.find(a => a.studioId === version.studioId);
    if (!item) throw new Error(`${label} is no longer in this prototype.`);
    await placeArtifact(current, owner, into, item);
    toast.add({ title: `Added ${label} to ${artifactLabel(into.path)}` });
  } catch (error) {
    toast.add({
      type: 'error',
      title: error instanceof Error ? error.message : `Couldn’t add ${label} to the canvas.`,
    });
  }
}
