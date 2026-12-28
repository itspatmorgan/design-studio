// Runs one of a module's routes (core/modules/routes.ts): checks who may call it, checks its input, finds the item it
// names, and hands it that item's files and the module's section files, each with its own authority. The dev server calls every module
// route through here (vite-files-plugin.js), and a module's tests call it the same way, with a made-up asker and a
// temporary folder for the repository (#studio/server).
//
// The authority is the one CI checks (check-scope.js): a file at the top of a section that the module owns
// (section.owns) is the Admins'; a file inside an item is its maintainers', as its meta.json says before the change;
// and a contributor may start a new item by writing its meta.json with themself as a maintainer. A prototype, which a
// module with a folder artifact (ModuleSpec.folderArtifact) may be asked about, is its owner's and the Admins'.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { canonicalDirectory } from './safe-paths.js';
import { moduleEnabled } from './modules.js';
import { prototypeOwnershipMatches } from './prototype-ownership.js';
import { canMaintain, parseMaintainers, whyNot } from '../../core/permissions.ts';
import {
  RouteError,
  type ModuleRoutes,
  type RouteAsker,
  type RouteContent,
  type RouteItem,
} from '../../core/modules/routes.ts';

/** The part of a module's section declaration routes use. */
export type RouteSection = { folder: string; owns?: readonly string[] };

export type RouteCall = {
  /** The repository's root folder. */
  root: string;
  asker: RouteAsker;
  body: unknown;
  /** The module's section, for a module with a section folder. */
  section?: RouteSection | null;
  /** Whether the module's routes may be about prototypes: it has a folder artifact (ModuleSpec.folderArtifact). */
  prototypes?: boolean;
  /** The modules that are on, by ID. The studio's settings by default; a test names them to run a route with another
   *  module on or off. */
  enabled?: readonly string[];
};

export type RouteAnswer = { status: number; body: object };

const PROTOTYPES = 'src/prototypes';
const ITEM_FOLDER = /^[a-z0-9][a-z0-9-]*$/;
const STUDIO_ID = /^[a-z0-9]{16}$/;

const readJson = (file: string): Record<string, unknown> | null => {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};

// The items in a folder: each folder in it with its meta.json.
function itemsIn(dir: string): { folder: string; meta: Record<string, unknown> }[] {
  return foldersIn(dir).flatMap(folder => {
    const meta = readJson(path.join(dir, folder, 'meta.json'));
    return meta ? [{ folder, meta }] : [];
  });
}

function foldersIn(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && ITEM_FOLDER.test(entry.name))
      .map(entry => entry.name);
  } catch {
    return [];
  }
}

/** An item a route names: what the route sees, and why this asker may not change it, or null when they may. */
type Found = { item: RouteItem; refusal: string | null };

// An item by its permanent ID: one of the section's, changed by its maintainers, or a prototype, changed by the person
// whose folder it's in and the Admins (core/permissions.ts canPerform).
function findItem({ root, section, prototypes, asker }: RouteCall, id: string): Found | null {
  if (!STUDIO_ID.test(id)) return null;
  const named = (folder: string) => itemsIn(path.join(root, folder)).find(item => item.meta.studioId === id);
  const found = (
    place: string,
    { folder, meta }: { folder: string; meta: Record<string, unknown> },
    refusal: Found['refusal'],
  ) => {
    const at = `${place}/${folder}`;
    // Its meta.json (who it is, whose it is) is changed only by the platform's own operations.
    const files = contentOf(path.join(root, at), parts => {
      if (refusal) throw new RouteError(refusal, 403);
      // In any case, since a Mac's disk doesn't tell them apart.
      if (parts.length === 1 && parts[0]!.toLowerCase() === 'meta.json')
        throw new RouteError('A route can’t change an item’s meta.json.', 403);
    });
    return { item: { id, folder, path: at, meta, files }, refusal };
  };
  const inSection = section && named(section.folder);
  if (inSection) {
    const mine = canMaintain(maintainersOf(inSection.meta), asker.key);
    return found(section.folder, inSection, mine ? null : 'Only this item’s maintainers can change it.');
  }
  if (!prototypes) return null;
  for (const person of foldersIn(path.join(root, PROTOTYPES))) {
    const place = `${PROTOTYPES}/${person}`;
    const prototype = named(place);
    if (!prototype) continue;
    if (!prototypeOwnershipMatches(person, path.join(root, place, prototype.folder), root))
      return found(place, prototype, 'This prototype’s owner isn’t the person whose folder it’s in.');
    const mine = asker.role === 'admin' || (asker.role !== null && asker.key === person);
    return found(place, prototype, mine ? null : whyNot('owner', asker.key));
  }
  return null;
}

const maintainersOf = (meta: Record<string, unknown> | null) => parseMaintainers(meta?.maintainers) ?? [];

function atomicWrite(file: string, text: string) {
  const temporary = `${file}.studio-${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, text, { flag: 'wx' });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

// The section's files, for one request by `asker`.
function sectionContent(root: string, section: RouteSection, asker: RouteAsker): RouteContent {
  const dir = path.join(root, section.folder);
  const owns = new Set(section.owns ?? []);
  // Each item's maintainers as they were when this request first touched it, so a change can't grant itself.
  const before = new Map<string, readonly string[] | null>();
  const maintainersBefore = (folder: string) => {
    if (!before.has(folder)) {
      const meta = readJson(path.join(dir, folder, 'meta.json'));
      before.set(folder, meta ? maintainersOf(meta) : null);
    }
    return before.get(folder)!;
  };
  // Items this request started, by writing their meta.json.
  const started = new Set<string>();

  const mayWrite = (parts: string[], text: string) => {
    if (parts.length === 1) {
      if (!owns.has(parts[0]!)) throw new RouteError(`${parts[0]} isn’t a file this module owns (section.owns).`, 403);
      if (asker.role !== 'admin') throw new RouteError(`Only this studio’s Admins can change ${parts[0]}.`, 403);
      return;
    }
    const folder = parts[0]!;
    if (!ITEM_FOLDER.test(folder)) throw new RouteError(`“${folder}” isn’t an item’s folder.`);
    if (started.has(folder)) return;
    const maintainers = maintainersBefore(folder);
    if (maintainers) {
      if (!asker.key || !maintainers.includes(asker.key))
        throw new RouteError('Only this item’s maintainers can change it.', 403);
      return;
    }
    // A new item: started by writing its meta.json, listing whoever starts it as a maintainer.
    if (fs.existsSync(path.join(dir, folder)))
      throw new RouteError(`${folder} isn’t an item this route can change.`, 403);
    if (!asker.key || !asker.role) throw new RouteError('Set yourself up as a contributor first.', 403);
    if (parts.length !== 2 || parts[1] !== 'meta.json') throw new RouteError(`Start ${folder} with its meta.json.`);
    let meta: unknown;
    try {
      meta = JSON.parse(text);
    } catch {
      throw new RouteError(`${folder}/meta.json isn’t JSON.`);
    }
    if (!maintainersOf(meta as Record<string, unknown>).includes(asker.key))
      throw new RouteError(`List yourself as a maintainer of ${folder}.`, 403);
    started.add(folder);
  };

  return contentOf(dir, mayWrite);
}

// One folder's files. `mayWrite` throws for a file this request may not change.
function contentOf(dir: string, mayWrite: (parts: string[], text: string) => void): RouteContent {
  // The file's absolute path, for a path inside the folder with no way out of it.
  const resolve = (file: string) => {
    const parts = typeof file === 'string' ? file.split('/') : [];
    if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || part.includes('\\')))
      throw new RouteError(`“${file}” isn’t a file in this folder.`);
    return { parts, absolute: path.join(dir, ...parts) };
  };

  const read = (file: string) => {
    const { absolute } = resolve(file);
    try {
      if (fs.lstatSync(absolute).isSymbolicLink()) return undefined;
      return fs.readFileSync(absolute, 'utf8');
    } catch {
      return undefined;
    }
  };

  const write = (file: string, text: string) => {
    if (typeof text !== 'string') throw new RouteError(`Write text to ${file}.`);
    const { parts, absolute } = resolve(file);
    mayWrite(parts, text);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    // Every folder on the way is a real folder inside this one, and the file isn't a link out of it.
    if (!canonicalDirectory(path.dirname(absolute), dir))
      throw new RouteError(`${file} isn’t inside this folder.`, 403);
    if (fs.existsSync(absolute) && fs.lstatSync(absolute).isSymbolicLink())
      throw new RouteError(`${file} isn’t inside this folder.`, 403);
    atomicWrite(absolute, text);
  };

  return {
    dir,
    read,
    write,
    update(file, change) {
      const current = read(file);
      const next = change(current);
      if (next !== current) write(file, next);
    },
    updateJson(file, change) {
      const current = read(file);
      let value: unknown;
      if (current !== undefined) {
        try {
          value = JSON.parse(current);
        } catch {
          throw new RouteError(`${file} can’t be read.`);
        }
      }
      const next = `${JSON.stringify(change(value as never), null, 2)}\n`;
      if (next !== current) write(file, next);
    },
  };
}

const ALLOW = new Set(['anyone', 'contributor', 'item-editor', 'admin']);
function permitted(allow: string, asker: RouteAsker) {
  // A module written for another version of this contract is refused, never let through.
  if (!ALLOW.has(allow))
    throw new RouteError(`This route allows “${allow}”, which isn’t one of ${[...ALLOW].join(', ')}.`, 500);
  if (allow === 'anyone') return;
  if (!asker.key || !asker.role) throw new RouteError('Set yourself up as a contributor first.', 403);
  if (allow === 'admin' && asker.role !== 'admin') throw new RouteError('Only this studio’s Admins can do this.', 403);
}

/** Runs `name` from a module's routes for one request, and answers with a status and a JSON body. */
export async function callRoute(routes: ModuleRoutes, name: string, call: RouteCall): Promise<RouteAnswer> {
  const route = Object.hasOwn(routes, name) ? routes[name] : undefined;
  if (!route) return { status: 404, body: { error: `No route ${name}.` } };
  try {
    permitted(route.allow, call.asker);
    const input = route.input(call.body);
    const content = call.section ? sectionContent(call.root, call.section, call.asker) : null;
    let item: RouteItem | null = null;
    if (route.item) {
      if (!content && !call.prototypes) throw new RouteError('This module has no items.', 500);
      const found = findItem(call, route.item(input));
      if (!found) throw new RouteError('This item no longer exists.', 404);
      item = found.item;
      if (route.allow === 'item-editor' && found.refusal) throw new RouteError(found.refusal, 403);
    } else if (route.allow === 'item-editor') throw new RouteError('An item-editor route names its item.', 500);
    const isEnabled = (id: string) => (call.enabled ? call.enabled.includes(id) : moduleEnabled(id));
    const body = await route.run({ input, asker: call.asker, item, content, root: call.root, isEnabled });
    return { status: 200, body };
  } catch (error) {
    // Read by shape, not class: a route loaded through Vite has its own copy of RouteError.
    const fields = (error && typeof error === 'object' ? error : {}) as { status?: unknown; detail?: unknown };
    const status = typeof fields.status === 'number' ? fields.status : 400;
    const detail =
      fields.detail && typeof fields.detail === 'object' && !Array.isArray(fields.detail)
        ? (fields.detail as Record<string, unknown>)
        : {};
    return { status, body: { ...detail, error: error instanceof Error ? error.message : 'Couldn’t do this.' } };
  }
}
