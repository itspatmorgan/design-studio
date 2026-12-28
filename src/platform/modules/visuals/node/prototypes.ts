// The folders that may hold visuals (places.ts), read from disk.
import fs from 'node:fs';
import path from 'node:path';
import { prototypeDir } from '../places.ts';

const FOLDER = /^[a-z0-9][a-z0-9-]*$/;
const foldersIn = (dir: string) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && FOLDER.test(entry.name))
        .map(entry => entry.name)
        .sort((a, b) => a.localeCompare(b))
    : [];

/** The ID of every prototype in the studio at `root`. */
export const prototypeIds = (root: string): string[] => {
  const all = path.join(root, 'src', 'prototypes');
  return foldersIn(all).flatMap(person => foldersIn(path.join(all, person)).map(id => `${person}/${id}`));
};

/** A prototype's folder on this computer. */
export const prototypePath = (root: string, prototype: string) => path.join(root, prototypeDir(prototype));

/** The prototype a file is directly in, or null for any other file. */
export const prototypeOf = (root: string, file: string): string | null => {
  const id = path.relative(path.join(root, 'src', 'prototypes'), path.dirname(file)).split(path.sep);
  return id.length === 2 && id[0] !== '..' ? id.join('/') : null;
};
