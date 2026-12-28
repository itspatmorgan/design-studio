// Puts an artifact on a canvas from outside it (FileTypeModule.place), such as from another module's menu. It runs the
// canvas's own `create` tool (tools.ts), the one an agent uses, on the canvas file: the artifact goes to the right of the
// last artifact placed there, so things added one after another line up in a row to compare, or below everything on a
// canvas with none yet. The file is written against the version that was read, so a canvas changed in between isn't
// overwritten, and an open canvas takes the change in as it does an agent's.
import { inspectArtifact } from '@/platform/app/artifacts/resolveArtifact';
import { readSource, writeSource } from '@/platform/app/data/files';
import type { Artifact, Manifest, Prototype } from '@/platform/app/data/types';
import { artifactLabel } from '@/platform/app/data/manifest';
import { appPathOf, artifactPath } from '@/platform/app/artifacts/artifactLinks';
import { prototypeAddress, resourceId } from '#studio/files';
import { canvasIdentity } from './identity';
import { stringifyScene } from './slim';
import { run, type Ctx, type El } from './tools';

export async function addToCanvas(manifest: Manifest, proto: Prototype, canvas: Artifact, item: Artifact) {
  const { content, version } = await readSource(proto, canvas.path);
  const scene = JSON.parse(content) as {
    elements?: El[];
    appState?: { viewBackgroundColor?: string; gridSize?: number | null };
  };
  if (!Array.isArray(scene.elements)) throw new Error(`${artifactLabel(canvas.path)} isn't a canvas Studio can read.`);
  const ctx: Ctx = {
    base: prototypeAddress(resourceId(proto.studioId)),
    artifact(path) {
      const resolution = inspectArtifact(
        { reference: path, origin: { proto, item: canvas }, surface: 'canvas' },
        manifest,
      );
      if (resolution.state !== 'resolved') return null;
      return {
        path,
        sourcePath: resolution.target.item.path,
        title: resolution.label ?? artifactLabel(resolution.target.item.path),
        type: resolution.target.item.fileType,
        typeLabel: resolution.typeLabel,
        preview: resolution.preview.available,
        ...(resolution.screens && { screens: resolution.screens }),
      };
    },
    linkPath: appPathOf,
  };
  const last = scene.elements.filter(el => el.type === 'embeddable' && !el.isDeleted).at(-1);
  const { elements } = run(
    scene.elements,
    'create',
    { elements: [{ type: 'artifact', artifact: artifactPath(proto, item), ...(last && { rightOf: last.id }) }] },
    ctx,
  );
  await writeSource(
    proto,
    canvas.path,
    stringifyScene(elements, scene.appState, undefined, canvasIdentity.read(content)),
    version,
  );
}
