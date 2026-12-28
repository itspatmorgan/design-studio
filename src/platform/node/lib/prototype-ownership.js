// Whether a prototype is its folder's person's, by permanent ID: a folder copied or moved into someone else's by hand is
// nobody's to change until its meta.json says whose it is. The dev server's file operations and module routes both ask.
import fs from 'node:fs';
import path from 'node:path';
import { jsonIdentity, resourceId } from '../../core/resourceIdentity.ts';
import { readContributors } from './contributors.js';
import { canonicalDirectory } from './safe-paths.js';

export function prototypeOwnershipMatches(contributor, dir, root) {
  const relative = path.relative(root, dir).split(path.sep).join('/');
  const prototype = /^src\/prototypes\/([^/]+)\/[^/]+$/.exec(relative);
  if (!prototype) return true; // Shared resources use their independent grant policy.
  if (prototype[1] !== contributor) return false;
  if (!fs.existsSync(dir)) return true; // Creation is authorized before the folder exists.
  if (!canonicalDirectory(dir, root)) return false;
  try {
    const file = path.join(dir, 'meta.json');
    if (!fs.lstatSync(file).isFile() || fs.lstatSync(file).isSymbolicLink()) return false;
    const text = fs.readFileSync(file, 'utf8'),
      id = jsonIdentity(text),
      meta = JSON.parse(text);
    if (id && meta.ownerContributorId === undefined) return false;
    if (meta.ownerContributorId === undefined) return true; // Transitional unidentified source.
    const { contributors, problems } = readContributors(root);
    return !problems.length && resourceId(meta.ownerContributorId) === resourceId(contributors[contributor]?.studioId);
  } catch {
    return false;
  }
}
