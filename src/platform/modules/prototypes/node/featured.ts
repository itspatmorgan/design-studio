// The front page's board in the manifest (featured/featured.ts): each entry of src/prototypes/featured.json with what it
// leaves out filled in from its prototype. Run by the manifest build once modules have placed their folder artifacts, so
// an entry plays what stands for the artifact it names.
import fs from 'node:fs';
import path from 'node:path';
import { leadOf, type ArtifactDescription, type PlacedFolderArtifact } from '../../../core/modules/index.ts';
import { coverOf } from '../../../node/lib/file-types.js';
import {
  FEATURED_FILE,
  FEATURED_LIMITS,
  featuredDefaults,
  featuredId,
  isFeaturedLink,
  type FeaturedEntry,
  type FeaturedFile,
  type FeaturedItem,
} from '../featured/featured.ts';

/** What the board reads of a prototype's manifest entry. */
type PrototypeEntry = {
  studioId?: string;
  title: string;
  status?: string;
  cover?: string;
  screens: { width: number }[];
  artifacts: { path: string; studioId?: string; fileType: string }[];
  folders?: readonly PlacedFolderArtifact[];
};

export function featuredItems({
  root,
  prototypes,
  describes,
  out,
}: {
  root: string;
  prototypes: readonly PrototypeEntry[];
  /** The files drawn at one fixed size, by permanent ID (ModuleBuild.manifest `describes`). */
  describes: Record<string, ArtifactDescription>;
  out: { warn(message: string): void; error(message: string): void };
}): { featured: FeaturedItem[]; errors: number } {
  const where = `src/prototypes/${FEATURED_FILE}`;
  const file = path.join(root, where);
  if (!fs.existsSync(file)) return { featured: [], errors: 0 };
  let errors = 0;
  const fail = (message: string) => {
    out.error(`[manifest] ${where}: ${message}`);
    errors++;
  };
  const leaveOut = (why: string) => out.warn(`[manifest] ${where}: ${why}, so the board leaves it out.`);
  let entries: FeaturedEntry[];
  try {
    const stored = JSON.parse(fs.readFileSync(file, 'utf8')) as FeaturedFile;
    if (stored.formatVersion !== 1 || !Array.isArray(stored.featured)) throw new Error('shape');
    entries = stored.featured;
  } catch {
    fail('should be { "formatVersion": 1, "featured": [{ "prototype": "<permanent ID>", … }] }.');
    return { featured: [], errors };
  }
  const featured: FeaturedItem[] = [];
  for (const entry of entries) {
    const prototype = prototypes.find(p => p.studioId && p.studioId === entry?.prototype);
    if (typeof entry?.prototype !== 'string') {
      fail('has an entry without the permanent ID of its "prototype".');
      continue;
    }
    // Work that was deleted or archived isn't on the front page, and neither is a problem: whoever did it may not be an
    // Admin, who alone change this file. The entry stays, so restoring the work brings its tile back.
    if (!prototype) {
      leaveOut(`the prototype "${entry.prototype}" is no longer here`);
      continue;
    }
    if (prototype.status === 'archived') {
      leaveOut(`${prototype.title} is archived`);
      continue;
    }
    const named = prototype.artifacts.find(a => a.studioId === (entry.artifact ?? prototype.cover));
    const played = named && leadOf(prototype, named);
    if (!played?.studioId || !coverOf(played.fileType)) {
      leaveOut(
        entry.artifact
          ? `${prototype.title} no longer has the artifact "${entry.artifact}", or a card can't show it`
          : `${prototype.title} has no cover to show`,
      );
      continue;
    }
    if (featured.some(f => f.artifact === played.studioId)) {
      out.warn(
        `[manifest] ${where}: ${prototype.title} is here twice, playing ${played.path}. The board shows it once.`,
      );
      continue;
    }
    for (const key of ['line', 'title', 'summary'] as const)
      if (entry[key] !== undefined && typeof entry[key] !== 'string')
        fail(`${prototype.title} gives "${key}" as something other than text.`);
    const defaults = featuredDefaults({ prototype: prototype.studioId!, title: prototype.title });
    const links = entry.links ?? defaults.links;
    if (!Array.isArray(links) || !links.length || links.length > FEATURED_LIMITS.links) {
      fail(`${prototype.title} needs one to ${FEATURED_LIMITS.links} links, or none written so it links to the work.`);
      continue;
    }
    for (const link of links)
      if (typeof link?.label !== 'string' || !link.label.trim()) fail(`${prototype.title} has a link without a label.`);
      else if (!isFeaturedLink(link.href))
        fail(`${prototype.title} links to "${link.href}": use a permanent Studio address or an https URL.`);
    // At the size it's drawn at, for a file with one, and otherwise at the prototype's first screen, in a card's shape.
    const width = prototype.screens[0]?.width ?? 1440;
    const size = describes[played.studioId]?.size ?? { width, height: Math.round(width / 1.6) };
    featured.push({
      id: featuredId(entry),
      prototype: prototype.studioId!,
      artifact: played.studioId,
      size: { width: size.width, height: size.height },
      line: entry.line ?? defaults.line,
      title: entry.title ?? defaults.title,
      summary: entry.summary ?? defaults.summary,
      links,
    });
  }
  return { featured, errors };
}
