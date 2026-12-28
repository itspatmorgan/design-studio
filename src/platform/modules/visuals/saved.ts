// A prototype's saved exports: image files kept with the prototype in its hosted-media/exports/ folder (which Media keeps in the
// cloud), recorded in the prototype's exports.json so each file says which version it was drawn from, at which format, in which
// file type, at what size and in which theme, and whether that version's drawing has changed since. Plain data and pure
// functions, so the build, the routes, the command line and the browser share them.
import { FORMATS, type FormatId } from './lib/formats.ts';
import { isFileType, type FileType, type Scale, type Theme } from './exportPlan.ts';

/** The record, at the top of each prototype that has saved exports: src/prototypes/<person>/<prototype>/exports.json. */
export const EXPORTS_FILE = 'exports.json';
/** Where saved files go, inside the prototype. Media keeps any hosted-media/ folder out of Git and in the cloud. */
export const SAVED_DIR = 'hosted-media/exports';

export type SavedEntry = {
  /** Its file name in SAVED_DIR, such as auto-accepted-v07-800x450@2x.webp (fileName in exportPlan.ts). */
  file: string;
  /** The version it was drawn from (its permanent ID). */
  version: string;
  /** The format it was drawn at: the version's own, or one of its others. */
  format: FormatId;
  type: FileType;
  scale: Scale;
  theme: Theme;
  /** Its size in bytes. */
  bytes: number;
  /** The SHA-256 of the version's drawing when it was saved (drawingHash in node/drawing.ts). */
  drawing: string;
  /** When it was saved, as an ISO date and time. */
  saved: string;
  /** Who saved it (their permanent contributor ID), or null when it was saved from the command line. */
  by: string | null;
};

export type SavedFile = { formatVersion: 1; exports: SavedEntry[] };

const SCALES: readonly unknown[] = [1, 2];
const THEMES: readonly unknown[] = ['light', 'dark'];
/** A saved file's name. */
export const SAVED_NAME = /^[a-z0-9][a-z0-9.@-]*\.(webp|jpg|png)$/;

/** What's wrong with an exports.json's contents, if anything. */
export function savedProblems(value: unknown): string[] {
  const file = value as SavedFile;
  if (!file || file.formatVersion !== 1 || !Array.isArray(file.exports))
    return [
      'should be { "formatVersion": 1, "exports": [{ "file", "version", "format", "type", "scale", "theme", "bytes", "drawing", "saved", "by" }] }.',
    ];
  return file.exports.flatMap((entry, i) => {
    const where = `exports[${i}]`;
    if (!entry || typeof entry !== 'object') return [`${where} isn't an entry.`];
    const problems: string[] = [];
    if (typeof entry.file !== 'string' || !SAVED_NAME.test(entry.file))
      problems.push(`${where} needs "file": a .webp, .jpg or .png file name.`);
    if (typeof entry.version !== 'string')
      problems.push(`${where} needs "version": the permanent ID of the version it shows.`);
    if (!(entry.format in FORMATS)) problems.push(`${where} needs "format": a format from lib/formats.ts.`);
    if (!isFileType(entry.type)) problems.push(`${where} needs "type": "webp", "jpeg" or "png".`);
    if (!Number.isInteger(entry.bytes) || entry.bytes <= 0) problems.push(`${where} needs "bytes": its size.`);
    if (!SCALES.includes(entry.scale)) problems.push(`${where} needs "scale": 1 or 2.`);
    if (!THEMES.includes(entry.theme)) problems.push(`${where} needs "theme": "light" or "dark".`);
    if (typeof entry.drawing !== 'string' || !/^[0-9a-f]{64}$/.test(entry.drawing))
      problems.push(`${where} needs "drawing": a SHA-256.`);
    if (typeof entry.saved !== 'string' || Number.isNaN(Date.parse(entry.saved)))
      problems.push(`${where} needs "saved": when, as an ISO date.`);
    if (entry.by !== null && typeof entry.by !== 'string')
      problems.push(`${where} needs "by": a contributor ID, or null.`);
    return problems;
  });
}

/** The record with these entries in it, each replacing one for the same file, kept in file order. */
export function withSaved(file: SavedFile | undefined, entries: SavedEntry[]): SavedFile {
  const kept = (file?.exports ?? []).filter(entry => !entries.some(e => e.file === entry.file));
  return { formatVersion: 1, exports: [...kept, ...entries].sort((a, b) => a.file.localeCompare(b.file)) };
}

/** The record without these files. */
export function withoutSaved(file: SavedFile | undefined, files: readonly string[]): SavedFile {
  return { formatVersion: 1, exports: (file?.exports ?? []).filter(entry => !files.includes(entry.file)) };
}
