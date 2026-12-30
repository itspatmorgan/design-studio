import fs from 'node:fs';
import path from 'node:path';
import type { ArtifactDescription, FolderArtifact, ModuleBuild, ModuleCoverRequest } from '#studio/module';
import { FORMATS, type FormatId } from './lib/formats.ts';
import { byOrder, nameFrom, parseOrder } from '#studio/files';
import { loadVisualTypes, systemOf } from './visualTypes.ts';
import { readDeclaration } from './declaration.ts';
import { EXPORTS_FILE, SAVED_DIR, savedProblems, type SavedFile } from './saved.ts';
import { drawingHash } from './node/drawing.ts';
import { leadOf } from './exportPlan.ts';
import { prototypeDir } from './places.ts';
import { prototypeIds, prototypePath } from './node/prototypes.ts';
import { fileOfVersion, sizeAndType, standingOf } from './words.ts';
import {
  STATUSES,
  typesFor,
  type Status,
  type Visual,
  type VisualPrototype,
  type VisualType,
  type VisualVersion,
  type VisualsContribution,
} from './visuals.ts';

const VERSION = /^v(\d{2,})\.tsx$/;
const HOSTED = 'hosted-media';

// Whether a folder's vNN.tsx files are a visual's versions rather than a prototype's own numbered views: one of them
// declares itself (defineVisual).
const declaresVisual = (dir: string, files: string[]) =>
  files.some(file => /\bdefineVisual\s*\(/.test(fs.readFileSync(path.join(dir, file), 'utf8')));

// Reads every prototype with its meta.json (its title and order), and its visuals as folders: a folder holding versions
// (v01.tsx, v02.tsx… each a view whose defineVisual declares its format, visual type and status) is a visual, named by its
// folder; a folder holding none groups visuals. Anything else in a
// prototype (a brief, sources, its saved exports in hosted-media/ with their record, exports.json) is its own. Puts the index
// in the manifest and counts each problem, so a visual whose visual type, format or pick is wrong fails the build instead
// of drawing wrongly.
export default {
  manifest({ root, out, includes }) {
    let errors = 0;
    const fail = (where: string, message: string) => {
      out.error(`visuals: ${where} ${message}`);
      errors++;
    };
    const pathOf = (visual: Visual, file: string) => path.join(prototypePath(root, visual.prototype), file);
    const { types, problems: typeProblems } = loadVisualTypes(root);
    for (const problem of typeProblems) fail('type', problem);
    const prototypes: VisualPrototype[] = [];
    const visuals: Visual[] = [];
    const typeOf = new Map<string, VisualType>();
    for (const prototype of prototypeIds(root)) {
      const dir = prototypePath(root, prototype);
      const where = prototypeDir(prototype);
      let meta: Record<string, unknown>;
      try {
        meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
      } catch {
        continue; // the manifest reports a prototype's missing or broken meta.json
      }
      if (!includes(String(meta.studioId))) continue;
      const TYPES = typesFor(types, systemOf(meta));
      const order = parseOrder(meta.order) ?? [];
      const prototypeVisuals: Visual[] = [];
      // Each version's drawing fingerprint, by permanent ID, to tell which saved exports were drawn from an older one.
      const drawings = new Map<string, string>();

      // One visual: a folder's versions, each declaring its facts in its own file.
      const readVisual = (folder: string, files: string[]) => {
        const at = `${where}/${folder}`;
        const versions: VisualVersion[] = [];
        // Its visual type, or none: undefined until its first version says.
        let visualType: VisualType | null | undefined;
        for (const file of files.sort()) {
          const where = `${at}/${file}`;
          const source = fs.readFileSync(path.join(dir, folder, file), 'utf8');
          const studioId = /@studio-id ([a-z0-9]+)/.exec(source.slice(0, 200))?.[1];
          if (!studioId) continue; // waiting for its identity, which the dev server or `pnpm studio identify` writes
          drawings.set(studioId, drawingHash(source));
          const declared = readDeclaration(source);
          const format = declared?.format as FormatId | undefined;
          if (!format || !(format in FORMATS)) {
            fail(where, 'needs `export const visual = defineVisual({ format: … })` with a format from lib/formats.ts.');
            continue;
          }
          const own = declared?.type === undefined ? null : TYPES.find(f => f.id === declared.type);
          if (own === undefined)
            fail(
              where,
              `declares the visual type "${declared?.type}", which this studio doesn't have: use one it does (${TYPES.map(f => f.id).join(', ') || 'none yet'}), or leave it out.`,
            );
          else if (visualType !== undefined && own !== visualType)
            fail(
              where,
              `declares ${own ? `the visual type ${own.id}` : 'no visual type'}, but ${folder}'s other versions declare ${visualType?.id ?? 'none'}.`,
            );
          else visualType = own;
          // Its other formats: each one its visual type uses, none twice and none its own `format`.
          const alsoAt = (declared?.alsoAt ?? []) as FormatId[];
          for (const [i, other] of alsoAt.entries()) {
            if (!(other in FORMATS))
              fail(where, `is also drawn at "${other}", which isn't a format in lib/formats.ts.`);
            else if (other === format || alsoAt.indexOf(other) !== i)
              fail(where, `names ${other} twice among its formats.`);
          }
          const formats = [format, ...alsoAt.filter((f, i) => f in FORMATS && f !== format && alsoAt.indexOf(f) === i)];
          if (own)
            for (const each of formats)
              if (!own.formats.includes(each))
                fail(where, `is drawn at ${each}, which the ${own.id} type doesn't use (${own.formats.join(', ')}).`);
          const status = declared?.status ?? 'exploring';
          if (!STATUSES.includes(status as Status) || (status === 'exploring' && declared?.status))
            fail(
              where,
              `declares the status "${status}": use 'selected' or 'rejected', or leave it out while it's in the running.`,
            );
          versions.push({
            studioId,
            path: `${folder}/${file}`,
            format,
            formats,
            ...(declared?.still !== undefined && { still: declared.still }),
            status: STATUSES.includes(status as Status) ? (status as Status) : 'exploring',
            ...(declared?.direction && { direction: declared.direction }),
            ...(declared?.live && { live: declared.live }),
          });
          if (declared?.live !== undefined && !declared.live.trim())
            fail(where, "declares live without where: name where it's in use, such as 'example.com/work'.");
        }
        const selected = versions.filter(v => v.status === 'selected');
        if (selected.length > 1) fail(at, 'has more than one selected version; select one.');
        const live = versions.filter(v => v.live);
        if (live.length > 1)
          fail(
            at,
            `has more than one live version (${live.map(v => v.path.split('/').at(-1)).join(', ')}); only the one in use keeps live.`,
          );
        if (!versions.length) return;
        if (visualType) typeOf.set(`${prototype}/${folder}`, visualType);
        prototypeVisuals.push({
          id: `${prototype}/${folder}`,
          prototype,
          prototypeStudioId: String(meta.studioId ?? ''),
          folder,
          type: visualType?.id ?? null,
          versions,
          selected: selected[0] ?? null,
          live: live[0] ?? null,
        });
      };

      // The prototype's folders in its order: a folder with versions is a visual, and one without groups the visuals in it.
      const walk = (folder: string) => {
        const entries = fs
          .readdirSync(path.join(dir, folder), { withFileTypes: true })
          .filter(e => !e.name.startsWith('.'));
        const files = entries.filter(e => e.isFile() && VERSION.test(e.name)).map(e => e.name);
        if (folder && files.length && declaresVisual(path.join(dir, folder), files)) {
          // The navigation shows a visual's folder as one row, so anything else in it would be hidden there.
          const strays = entries.filter(e => e.isDirectory() || (e.isFile() && !VERSION.test(e.name)));
          for (const stray of strays)
            fail(
              `${where}/${folder}/${stray.name}`,
              "is inside a visual: a visual's folder holds only its versions (v01.tsx, v02.tsx…). Move it beside the visual.",
            );
          return readVisual(folder, files);
        }
        const dirs = entries
          // Hosted media (its saved exports, node/export.ts) is files the prototype keeps, and a folder starting with _ holds
          // what its views share: neither holds visuals.
          .filter(e => e.isDirectory() && e.name !== HOSTED && !e.name.startsWith('_'))
          .map(e => ({ path: folder ? `${folder}/${e.name}` : e.name, name: e.name, dir: true }));
        for (const entry of byOrder(dirs, order)) walk(entry.path);
      };
      walk('');
      // Its saved exports (saved.ts): each with the visual it's of and whether its version has changed since.
      let record: SavedFile = { formatVersion: 1, exports: [] };
      const recordFile = path.join(dir, EXPORTS_FILE);
      if (fs.existsSync(recordFile)) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(fs.readFileSync(recordFile, 'utf8'));
        } catch {
          parsed = null;
        }
        const problems = savedProblems(parsed);
        for (const problem of problems) fail(`${where}/${EXPORTS_FILE}`, problem);
        if (!problems.length) record = parsed as SavedFile;
      }
      const saved = record.exports
        .map(entry => {
          const visual = prototypeVisuals.find(v => v.versions.some(version => version.studioId === entry.version));
          const drawing = drawings.get(entry.version);
          return {
            ...entry,
            path: `${where}/${SAVED_DIR}/${entry.file}`,
            visual: visual?.id ?? null,
            changed: drawing !== undefined && drawing !== entry.drawing,
          };
        })
        .sort((a, b) => b.saved.localeCompare(a.saved) || a.file.localeCompare(b.file));
      // The index has the prototypes that hold a visual or a saved export.
      if (!prototypeVisuals.length && !saved.length) continue;
      prototypes.push({
        studioId: String(meta.studioId ?? ''),
        id: prototype,
        title: String(meta.title ?? prototype),
        visuals: prototypeVisuals.map(p => p.id),
        saved,
      });
      visuals.push(...prototypeVisuals);
    }
    // Each version, where it's shown elsewhere (an embed, a canvas, the canvas command line): named by its visual and
    // drawn whole at its format, as on the visual's own page. The name is the navigation's for the visual's folder
    // (artifactLabel), "Launch Post · v01".
    const nameOf = (folder: string) => nameFrom(folder.split('/').at(-1)!);
    const describes: Record<string, ArtifactDescription> = {};
    for (const visual of visuals)
      for (const version of visual.versions) {
        const format = FORMATS[version.format];
        describes[version.studioId] = {
          label: `${nameOf(visual.folder)} · ${fileOfVersion(version)}`,
          size: { name: format.label, width: format.width, height: format.height },
        };
      }
    // A picture of each visual's lead version, at its first format, which its card shows instead of drawing it live, and of
    // every version that moves, so a list of them runs and downloads none until it's pointed at.
    // Each is drawn from its own source (without its status and direction, which don't change how it looks) and what that imports.
    const covers: ModuleCoverRequest[] = visuals.flatMap(visual => {
      const lead = leadOf(visual);
      return [lead, ...visual.versions.filter(version => version !== lead && version.still)].map(version => {
        const format = FORMATS[version.format];
        const file = pathOf(visual, version.path);
        return {
          prototype: visual.prototypeStudioId,
          artifact: { path: version.path, studioId: version.studioId },
          width: format.width,
          height: format.height,
          ...(version.still && { still: version.still }),
          parts: [drawingHash(fs.readFileSync(file, 'utf8'))],
          inputs: [],
          importsOf: [file],
        };
      });
    });
    // What a link to a prototype shows when it's shared: a visual drawn at a link preview's shape where one is, otherwise its
    // first visual at its own format, fitted to the card.
    const CARD_SHAPES: FormatId[] = ['link-preview', 'cover'];
    const shares: ModuleCoverRequest[] = [];
    for (const prototype of new Set(visuals.map(visual => visual.prototype))) {
      const leads = visuals
        .filter(visual => visual.prototype === prototype)
        .map(visual => ({ visual, lead: leadOf(visual) }));
      const carded = CARD_SHAPES.map(shape => leads.find(({ lead }) => lead.formats.includes(shape))).find(Boolean);
      const { visual, lead } = carded ?? leads[0]!;
      const format = CARD_SHAPES.find(shape => lead.formats.includes(shape)) ?? lead.format;
      const source = fs.readFileSync(pathOf(visual, lead.path), 'utf8');
      shares.push({
        prototype: visual.prototypeStudioId,
        artifact: { path: lead.path, studioId: lead.studioId },
        width: FORMATS[format].width,
        height: FORMATS[format].height,
        ...(lead.still && { still: lead.still }),
        ...(format !== lead.format && { search: `format=${format}` }),
        parts: [drawingHash(source)],
        inputs: [],
        importsOf: [pathOf(visual, lead.path)],
      });
    }
    // A visual in a prototype is one of its artifacts, wherever they show.
    const folders: Record<string, FolderArtifact[]> = {};
    for (const visual of visuals) {
      const visualType = typeOf.get(visual.id);
      (folders[visual.prototypeStudioId] ??= []).push({
        path: visual.folder,
        lead: leadOf(visual).studioId,
        label: [visualType?.short, nameOf(visual.folder)].filter(Boolean).join(' · '),
        description: sizeAndType(visual, visualType),
        standing: standingOf(visual),
      });
    }
    return {
      data: { prototypes, visuals, types } satisfies VisualsContribution,
      errors,
      describes,
      folders,
      covers,
      shares,
    };
  },
} satisfies ModuleBuild<VisualsContribution>;
