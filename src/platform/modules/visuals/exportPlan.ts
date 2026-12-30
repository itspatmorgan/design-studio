// What an export writes, decided without a browser: which versions, at which formats, sizes and themes, in which file type,
// and each file's name. The Export dialog (ExportDialog.tsx) shows this plan before anything is drawn, and the drawing
// (node/export.ts) follows it, so what the dialog lists is what's downloaded or saved.
import { FORMATS, type FormatId } from './lib/formats.ts';
import type { Visual, VisualVersion, VisualsContribution } from './visuals.ts';

/** The file types an export writes, each encoded for the web (node/export.ts). Each note is a few words that hold for
 * every visual. */
export const FILE_TYPES = {
  webp: { label: 'WebP', extension: 'webp', mime: 'image/webp', note: 'Smallest file' },
  jpeg: { label: 'JPEG', extension: 'jpg', mime: 'image/jpeg', note: 'Opens anywhere' },
  png: { label: 'PNG', extension: 'png', mime: 'image/png', note: 'Lossless, larger file' },
} as const;
export type FileType = keyof typeof FILE_TYPES;
export const isFileType = (value: unknown): value is FileType => typeof value === 'string' && value in FILE_TYPES;

/** Device pixels per CSS pixel: 1 for the format's exact size, 2 for a sharper file at twice the size. */
export type Scale = 1 | 2;
export type Theme = 'light' | 'dark';

/** What an export draws at: one file type, and one or more scales and themes (a file for each). */
export type ExportSettings = { type: FileType; scales: Scale[]; themes: Theme[] };

/** One file an export writes. */
export type PlannedFile = {
  visual: Visual;
  version: VisualVersion;
  format: FormatId;
  type: FileType;
  scale: Scale;
  theme: Theme;
  /** The file's size in pixels: the format's, times the scale. */
  width: number;
  height: number;
  name: string;
};

const versionFile = (version: VisualVersion) =>
  version.path
    .split('/')
    .at(-1)!
    .replace(/\.tsx$/, '');

/** The version a prototype or visual stands for: the one its card shows, its pick, or else its newest that isn't rejected. */
export const leadOf = (visual: Visual) =>
  visual.selected ?? visual.versions.findLast(v => v.status !== 'rejected') ?? visual.versions.at(-1)!;

/** A file's name: the visual's folder (its slashes as dashes), the version, the format when the version has more than
 * one, the format's size, then the theme and scale when they aren't the default. scenes/team-control's v03 at 1120 × 720,
 * dark, doubled, as WebP: scenes-team-control-v03-1120x720-dark@2x.webp. */
export function fileName(
  visual: Visual,
  version: VisualVersion,
  { format = version.format, type, scale, theme }: { format?: FormatId; type: FileType; scale: Scale; theme: Theme },
) {
  const { width, height } = FORMATS[format];
  return [
    visual.folder.replaceAll('/', '-'),
    `-${versionFile(version)}`,
    version.formats.length > 1 ? `-${format}` : '',
    `-${width}x${height}`,
    theme === 'dark' ? '-dark' : '',
    scale === 2 ? '@2x' : '',
    `.${FILE_TYPES[type].extension}`,
  ].join('');
}

/** What to draw: each named prototype's or visual's lead version, or the named version, each once. */
export function chooseVersions(index: VisualsContribution, what: string[]) {
  const chosen: { visual: Visual; version: VisualVersion }[] = [];
  const add = (visual: Visual, version = leadOf(visual)) => {
    if (!chosen.some(c => c.version.studioId === version.studioId)) chosen.push({ visual, version });
  };
  for (const name of what) {
    const prototype = index.prototypes.find(p => p.id === name || p.studioId === name);
    const visual = index.visuals.find(v => v.id === name);
    const owner = index.visuals.find(v => v.versions.some(version => version.studioId === name));
    if (prototype) index.visuals.filter(v => v.prototype === prototype.id).forEach(v => add(v));
    else if (visual) add(visual);
    else if (owner) add(owner, owner.versions.find(v => v.studioId === name)!);
    else throw new Error(`Nothing called “${name}”: name a prototype, a visual (prototype/folder) or a version’s ID.`);
  }
  return chosen;
}

/** Every file an export of `what` writes with these settings: one for each format of each chosen version, in each theme
 * and at each scale. */
export function planExport(
  index: VisualsContribution,
  what: string[],
  { type, scales, themes }: ExportSettings,
): PlannedFile[] {
  return chooseVersions(index, what).flatMap(({ visual, version }) =>
    version.formats.flatMap(format =>
      themes.flatMap(theme =>
        scales.map(scale => ({
          visual,
          version,
          format,
          type,
          scale,
          theme,
          width: FORMATS[format].width * scale,
          height: FORMATS[format].height * scale,
          name: fileName(visual, version, { format, type, scale, theme }),
        })),
      ),
    ),
  );
}

export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
