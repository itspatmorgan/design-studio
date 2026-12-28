// Puts `artifact` into `into`, a file of the same prototype whose type can take others (FileTypeModule.place): a version
// onto a canvas, say. Throws when the file's type can't, or is off. The renderers are loaded only when it's called, so the
// public data API that exports this never pulls them in.
import type { Artifact, Manifest, Prototype } from '@/platform/app/data/types';

export async function placeArtifact(manifest: Manifest, proto: Prototype, into: Artifact, artifact: Artifact) {
  const { fileTypeModules } = await import('./fileTypes');
  const place = fileTypeModules[into.fileType]?.place;
  if (!place) throw new Error(`${into.path} can't take other files.`);
  await place({ manifest, proto, item: into, artifact });
}
