// The Prototypes module's dev-server route: what the front page's board features (featured/featured.ts). A prototype's own
// files are changed through the platform's file operations, not here.
import fs from 'node:fs';
import path from 'node:path';
import { defineRoutes, RouteError } from '#studio/module';
import { prototypeSourceForIdentity } from '../../node/lib/resource-directory.js';
import {
  FEATURED_FILE,
  FEATURED_LIMITS,
  featuredId,
  isFeaturedLink,
  type FeaturedEntry,
  type FeaturedFile,
} from './featured/featured.ts';

const STUDIO_ID = /^[a-z0-9]{16}$/;
const isId = (value: unknown): value is string => typeof value === 'string' && STUDIO_ID.test(value);

// Its prototype is here, and in the published studio, which leaves an archived one out.
function assertFeaturable(root: string, prototype: string) {
  let folder: string;
  try {
    folder = prototypeSourceForIdentity(root, prototype);
  } catch {
    throw new RouteError('This is no longer here.', 404);
  }
  const { status } = JSON.parse(fs.readFileSync(path.join(root, folder, 'meta.json'), 'utf8')) as { status?: string };
  if (status === 'archived') throw new RouteError('This is archived. Restore it to feature it.');
}

// The entry with its peek's words changed: each field given is set, or taken out when null (it follows its prototype again).
// The fields are written in one order, so the file reads the same however it was edited.
function withWords(entry: FeaturedEntry, words: unknown): FeaturedEntry {
  if (!words || typeof words !== 'object') throw new RouteError('Say what the peek should say.');
  const given = words as Record<string, unknown>;
  const next: FeaturedEntry = { ...entry };
  for (const key of ['line', 'title', 'summary'] as const) {
    if (!(key in given)) continue;
    const value = given[key];
    if (value === null) delete next[key];
    else if (typeof value !== 'string' || value.trim().length > FEATURED_LIMITS[key])
      throw new RouteError(`Keep the ${key} to ${FEATURED_LIMITS[key]} characters.`);
    else next[key] = value.trim();
  }
  if ('links' in given) {
    const links = given.links;
    if (links === null) delete next.links;
    else {
      if (!Array.isArray(links) || !links.length || links.length > FEATURED_LIMITS.links)
        throw new RouteError(`Give it one to ${FEATURED_LIMITS.links} links.`);
      next.links = links.map(link => {
        const label = typeof link?.label === 'string' ? link.label.trim() : '';
        const href = typeof link?.href === 'string' ? link.href.trim() : '';
        if (!label || label.length > FEATURED_LIMITS.label)
          throw new RouteError(`Give each link a label, up to ${FEATURED_LIMITS.label} characters.`);
        if (!isFeaturedLink(href))
          throw new RouteError(`“${href}” isn’t a link a peek can hold: use a Studio address or an https URL.`);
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

export default defineRoutes({
  // Adds a prototype or one of its artifacts to the board, takes an entry off, moves it by one place, or changes its words.
  featured: {
    allow: 'admin',
    input: (body: unknown) => {
      const { op, id, prototype, artifact, by, words } = (body && typeof body === 'object' ? body : {}) as Record<
        string,
        unknown
      >;
      if (op === 'add') {
        if (!isId(prototype) || (artifact !== undefined && !isId(artifact))) throw new RouteError('Unknown prototype.');
        return { op, entry: { prototype, ...(artifact !== undefined && { artifact }) } } as const;
      }
      if (!isId(id)) throw new RouteError('Unknown entry.');
      if (op === 'move') {
        if (by !== -1 && by !== 1) throw new RouteError('Move it by one place.');
        return { op, id, by } as const;
      }
      if (op === 'remove') return { op, id } as const;
      if (op === 'edit') return { op, id, words } as const;
      throw new RouteError('Unknown change.');
    },
    run: ({ input, content, root }) => {
      if (input.op === 'add') assertFeaturable(root, input.entry.prototype);
      content!.updateJson<FeaturedFile>(FEATURED_FILE, file => {
        const list: FeaturedFile = file ?? { formatVersion: 1, featured: [] };
        if (list.formatVersion !== 1 || !Array.isArray(list.featured))
          throw new RouteError(`${FEATURED_FILE} can’t be read.`);
        const featured = [...list.featured];
        const at = featured.findIndex(
          entry => featuredId(entry) === (input.op === 'add' ? featuredId(input.entry) : input.id),
        );
        if (input.op === 'add') {
          if (at < 0) featured.push(input.entry);
          return { ...list, featured };
        }
        if (at < 0) throw new RouteError('This isn’t featured.', 404);
        if (input.op === 'remove') featured.splice(at, 1);
        else if (input.op === 'edit') featured[at] = withWords(featured[at]!, input.words);
        else {
          const to = at + input.by;
          if (to >= 0 && to < featured.length) featured.splice(to, 0, ...featured.splice(at, 1));
        }
        return { ...list, featured };
      });
      return { ok: true };
    },
  },
});
