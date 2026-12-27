// The front page's board in the manifest (featured/featured.ts): each entry of src/prototypes/featured.json with what it
// leaves out filled in from its prototype. And the change an Admin makes to that file from the app (server.ts).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { studioRole } from '../../../core/permissions.ts';
import { readContributors } from '../../../node/lib/contributors.js';
import { coverOf } from '../../../node/lib/file-types.js';
import { prototypeSourceForIdentity } from '../../../node/lib/resource-directory.js';
import { canonicalDirectory } from '../../../node/lib/safe-paths.js';
import { readSettings } from '../../../node/lib/studio-settings.js';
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
};

export function featuredItems({
  root,
  prototypes,
  out,
}: {
  root: string;
  prototypes: readonly PrototypeEntry[];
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
    const played = prototype.artifacts.find(a => a.studioId && a.studioId === (entry.artifact ?? prototype.cover));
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
    // Laid out at the prototype's first screen, in a card's shape.
    const width = prototype.screens[0]?.width ?? 1440;
    featured.push({
      id: featuredId(entry),
      prototype: prototype.studioId!,
      artifact: played.studioId,
      size: { width, height: Math.round(width / 1.6) },
      line: entry.line ?? defaults.line,
      title: entry.title ?? defaults.title,
      summary: entry.summary ?? defaults.summary,
      links,
    });
  }
  return { featured, errors };
}

/** Why a change to the board wasn't made, with the HTTP status for it. */
export class FeaturedError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const STUDIO_ID = /^[a-z0-9]{16}$/;
const isId = (value: unknown): value is string => typeof value === 'string' && STUDIO_ID.test(value);

// Its prototype is here, and in the published studio, which leaves an archived one out.
function assertFeaturable(root: string, prototype: string) {
  let folder: string;
  try {
    folder = prototypeSourceForIdentity(root, prototype);
  } catch {
    throw new FeaturedError('This is no longer here.', 404);
  }
  const { status } = JSON.parse(fs.readFileSync(path.join(root, folder, 'meta.json'), 'utf8')) as { status?: string };
  if (status === 'archived') throw new FeaturedError('This is archived. Restore it to feature it.');
}

// The entry with its peek's words changed: each field given is set, or taken out when null (it follows its prototype again).
// The fields are written in one order, so the file reads the same however it was edited.
function withWords(entry: FeaturedEntry, words: unknown): FeaturedEntry {
  if (!words || typeof words !== 'object') throw new FeaturedError('Say what the peek should say.');
  const given = words as Record<string, unknown>;
  const next: FeaturedEntry = { ...entry };
  for (const key of ['line', 'title', 'summary'] as const) {
    if (!(key in given)) continue;
    const value = given[key];
    if (value === null) delete next[key];
    else if (typeof value !== 'string' || value.trim().length > FEATURED_LIMITS[key])
      throw new FeaturedError(`Keep the ${key} to ${FEATURED_LIMITS[key]} characters.`);
    else next[key] = value.trim();
  }
  if ('links' in given) {
    const links = given.links;
    if (links === null) delete next.links;
    else {
      if (!Array.isArray(links) || !links.length || links.length > FEATURED_LIMITS.links)
        throw new FeaturedError(`Give it one to ${FEATURED_LIMITS.links} links.`);
      next.links = links.map(link => {
        const label = typeof link?.label === 'string' ? link.label.trim() : '';
        const href = typeof link?.href === 'string' ? link.href.trim() : '';
        if (!label || label.length > FEATURED_LIMITS.label)
          throw new FeaturedError(`Give each link a label, up to ${FEATURED_LIMITS.label} characters.`);
        if (!isFeaturedLink(href))
          throw new FeaturedError(`“${href}” isn’t a link a peek can hold: use a Studio address or an https URL.`);
        return { label, href };
      });
    }
  }
  const { prototype, artifact, line, title, summary, links } = next;
  return {
    prototype,
    ...(artifact !== undefined && { artifact }),
    ...(line !== undefined && { line }),
    ...(title !== undefined && { title }),
    ...(summary !== undefined && { summary }),
    ...(links !== undefined && { links }),
  };
}

// What the app may ask for: add a prototype or one of its artifacts, take an entry off, move it by one place, or change its
// words.
function changeOf(body: unknown) {
  const { op, id, prototype, artifact, by, words } = (body && typeof body === 'object' ? body : {}) as Record<
    string,
    unknown
  >;
  if (op === 'add') {
    if (!isId(prototype) || (artifact !== undefined && !isId(artifact))) throw new FeaturedError('Unknown prototype.');
    return { op, entry: { prototype, ...(artifact !== undefined && { artifact }) } } as const;
  }
  if (!isId(id)) throw new FeaturedError('Unknown entry.');
  if (op === 'move') {
    if (by !== -1 && by !== 1) throw new FeaturedError('Move it by one place.');
    return { op, id, by } as const;
  }
  if (op === 'remove') return { op, id } as const;
  if (op === 'edit') return { op, id, words } as const;
  throw new FeaturedError('Unknown change.');
}

function readFeatured(file: string): FeaturedFile {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { formatVersion: 1, featured: [] };
  }
  try {
    const list = JSON.parse(text) as FeaturedFile;
    if (list?.formatVersion === 1 && Array.isArray(list.featured)) return list;
  } catch {
    // Said below, the same as a file of another shape.
  }
  throw new FeaturedError(`${FEATURED_FILE} can’t be read. Fix or remove it first.`);
}

/** Makes one change to the board's file, for an Admin. Who is one is read from disk each time, as for any change. */
export function changeFeaturedFile(root: string, me: string | null, body: unknown) {
  const { contributors } = readContributors(root);
  const { config } = readSettings(root, contributors);
  if (studioRole(config, me, Object.keys(contributors)) !== 'admin')
    throw new FeaturedError('Only an Admin can change what the front page features.', 403);
  const change = changeOf(body);
  if (change.op === 'add') assertFeaturable(root, change.entry.prototype);
  const dir = path.join(root, 'src/prototypes');
  const file = path.join(dir, FEATURED_FILE);
  if (!canonicalDirectory(dir, root) || fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink())
    throw new FeaturedError(`${FEATURED_FILE} has to be an ordinary file in src/prototypes.`);
  const list = readFeatured(file);
  const featured = [...list.featured];
  const at = featured.findIndex(
    entry => featuredId(entry) === (change.op === 'add' ? featuredId(change.entry) : change.id),
  );
  if (change.op === 'add') {
    if (at < 0) featured.push(change.entry);
  } else if (at < 0) throw new FeaturedError('This isn’t featured.', 404);
  else if (change.op === 'remove') featured.splice(at, 1);
  else if (change.op === 'edit') featured[at] = withWords(featured[at]!, change.words);
  else {
    const to = at + change.by;
    if (to >= 0 && to < featured.length) featured.splice(to, 0, ...featured.splice(at, 1));
  }
  // Whole or not at all, so nothing reads half a file.
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, JSON.stringify({ ...list, featured }, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}
