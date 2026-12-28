// Which versions of each hosted file this copy of the studio has already uploaded or downloaded. Git ignores hosted files, so
// switching branches or pulling a teammate's change leaves the old ones behind. This tells such a leftover, which is safe in
// the bucket, from new work that exists only here: Media replaces the first and never the second. It's a cache: without
// it, a file whose history isn't known counts as new work.
import fs from 'node:fs';
import path from 'node:path';

type Kept = Record<string, string[]>;
// Enough to recognize a file from any branch someone is moving between.
const VERSIONS = 50;

const cacheFile = (root: string) => path.join(root, 'node_modules/.cache/studio-media/kept.json');
const nameOf = (root: string, file: string) => path.relative(root, file).split(path.sep).join('/');

function read(root: string): Kept {
  try {
    return JSON.parse(fs.readFileSync(cacheFile(root), 'utf8')) as Kept;
  } catch {
    return {};
  }
}

/** Records versions that are in the bucket, by full path and hash. */
export function remember(root: string, versions: { file: string; sha256: string }[]) {
  const kept = read(root);
  let changed = false;
  for (const { file, sha256 } of versions) {
    const name = nameOf(root, file);
    if (kept[name]?.at(-1) === sha256) continue;
    kept[name] = [...(kept[name] ?? []).filter(each => each !== sha256), sha256].slice(-VERSIONS);
    changed = true;
  }
  if (!changed) return;
  const target = cacheFile(root);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const partial = `${target}.${process.pid}`;
  fs.writeFileSync(partial, JSON.stringify(kept));
  fs.renameSync(partial, target);
}

/** Whether this version of a file, by full path and hash, came from the bucket or went to it. */
export function wasKept(root: string) {
  const kept = read(root);
  return (file: string, sha256: string) => Boolean(kept[nameOf(root, file)]?.includes(sha256));
}
