// The visual types Visuals makes. Each visual type is a skill in this module's skills/ folder, in the Agent Skills
// format: how to make it, which an agent finds by its description and follows. What makes a skill a visual type is its
// metadata, which the app reads too:
//
//   ---
//   name: project-card              (the visual type's id, and its folder's name)
//   description: What it's for, in a sentence, then when to use it.
//   metadata:
//     label: Project card
//     short: Card                   (its word in a prototype's navigation, "Card · Launch post")
//     group: Website                (what it's for: Website, Writing or Social)
//     formats: card                 (from lib/formats.ts, separated by commas)
//     gives: "One 800×450 card for the grid of work…"                (what they get back, in a sentence or two)
//     ships: "Into the design system as the card the grid of work draws."   (where the pick goes when it's put to use)
//   ---
//   # Project card
//   …how to make one: compose it, check it…
//
// The module's types are for every prototype. A design system adds types of its own for the prototypes that use it, with
// skills like this in its own skills/ folder, and a skill there with the name of one of the module's takes its place:
// metadata it leaves out stays the module's. So a team makes its own types in its own files (src/systems/).
//
// A visual names one in its versions' defineVisual (`type`), or none: a type is for a thing the studio makes again and again,
// with a clear job and a skill worth writing. Other skills here (use-visuals) aren't visual types.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prototypeSystems } from '#studio/server';
import { FORMATS, type FormatId } from './lib/formats.ts';
import { GROUPS, type Group, type VisualType } from './visuals.ts';

export type { VisualType };

const DIR = fileURLToPath(new URL('./skills/', import.meta.url));
const MODULE_SKILLS = 'src/platform/modules/visuals/skills';
const ID = /^[a-z][a-z0-9-]*$/;
const unquote = (value: string) => value.trim().replace(/^['"]|['"]$/g, '');

type Parsed = { fields: Record<string, string>; metadata: Record<string, string>; text: string };

/** A skill's frontmatter (`key: value` lines, and the indented lines of its `metadata` map) and its body. */
export function parseSkill(source: string): Parsed | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!match) return null;
  const fields: Parsed['fields'] = {};
  const metadata: Parsed['metadata'] = {};
  let inMetadata = false;
  for (const line of match[1]!.split(/\r?\n/)) {
    const nested = /^\s+([a-zA-Z]+):\s*(.*)$/.exec(line);
    const top = /^([a-zA-Z-]+):\s*(.*)$/.exec(line);
    if (inMetadata && nested) metadata[nested[1]!] = unquote(nested[2]!);
    else if (top) {
      inMetadata = top[1] === 'metadata' && !top[2]!.trim();
      if (!inMetadata) fields[top[1]!] = unquote(top[2]!);
    }
  }
  return { fields, metadata, text: match[2]!.trim() };
}

/** One skill read as a visual type: null when it isn't one (it names no formats and takes no other's place), or the
 * sentence that says what's wrong. `base` is the module's type it takes the place of. */
function readVisualType(
  source: string,
  at: Pick<VisualType, 'id' | 'system' | 'file'>,
  base?: VisualType,
): VisualType | string | null {
  const parsed = parseSkill(source);
  if (!parsed || (parsed.metadata.formats === undefined && !base)) return null;
  const { fields, metadata, text } = parsed;
  if (!ID.test(at.id)) return 'should be named in lowercase words and dashes, like project-card.';
  const formats =
    metadata.formats
      ?.split(',')
      .map(f => f.trim())
      .filter(Boolean) ?? base!.formats;
  const {
    label = base?.label,
    short = base?.short,
    gives = base?.gives,
    ships = base?.ships,
    group = base?.group,
  } = metadata;
  const { description } = fields;
  if (!label || !short || !description)
    return 'needs a description, and a label and a short word for the navigation in its metadata.';
  if (!GROUPS.includes(group as Group)) return `needs a group in its metadata: ${GROUPS.join(', ')}.`;
  if (!gives || !ships) return 'needs `gives` (what they get back) and `ships` (where its pick goes) in its metadata.';
  if (!formats.length || formats.some(f => !(f in FORMATS)))
    return `needs formats from lib/formats.ts (${Object.keys(FORMATS).join(', ')}).`;
  if (!text) return 'needs its instructions after the frontmatter: how to compose one, and how to check it.';
  return { ...at, label, short, group: group as Group, description, gives, ships, formats: formats as FormatId[] };
}

/** The system a prototype uses (its folder in src/systems/), from its meta.json, or null. */
export const systemOf = (meta: Record<string, unknown>) =>
  prototypeSystems().find(system => system.studioId === meta.systemId)?.key ?? null;

/** Every visual type: the module's, then those of each system in the studio at `root`, in folder order. `problems` names each
 * visual type's skill that can't be read, with the reason. */
export function loadVisualTypes(
  root: string,
  systems = prototypeSystems(),
): { types: VisualType[]; problems: string[] } {
  const problems: string[] = [];
  const types: VisualType[] = [];
  const read = (dir: string, place: string, system: string | null) => {
    const folders = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter(name => fs.existsSync(path.join(dir, name, 'SKILL.md')))
      : [];
    for (const id of folders.sort()) {
      const file = `${place}/${id}/SKILL.md`;
      const base = system === null ? undefined : types.find(type => type.system === null && type.id === id);
      const type = readVisualType(fs.readFileSync(path.join(dir, id, 'SKILL.md'), 'utf8'), { id, system, file }, base);
      if (typeof type === 'string') problems.push(`${file} ${type}`);
      else if (type) types.push(type);
    }
  };
  read(DIR, MODULE_SKILLS, null);
  for (const { key, dir } of systems) read(path.join(root, dir, 'skills'), `${dir}/skills`, key);
  return { types, problems };
}
