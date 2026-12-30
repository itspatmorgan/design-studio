// Draws visuals at their format's exact size and encodes them for the web: what the visual's page shows, drawn on its own,
// with nothing around it. It reads the studio's published manifest, plans the files (exportPlan.ts, the plan the Export
// dialog shows), and draws each version on the view's own page (the preview page the app embeds, #studio/server
// previewUrl) in a browser window exactly the format's size, so Frame draws the canvas 1:1. The browser's lossless capture
// is then encoded by sharp as the chosen type (encode, below), without metadata.
//
// What's drawn goes one of two places, which the person chooses each time:
// - Downloaded: handed over and kept nowhere in the studio (the app's Download, the module's `download` route), or
//   written to a folder you name (--out).
// - Saved to the cloud: written into its hosted-media/exports/ folder, which Media keeps in the cloud for everyone
//   with access to the repository, and recorded in its exports.json (saved.ts), so the app can show each saved file, which
//   version it came from, and whether that version has changed since (the `save` route, --save). Needs Media on.
//
//   node src/platform/modules/visuals/node/export.ts <what…> (--out <folder> | --save) [--type webp|jpeg|png]
//     [--scale 1|2|both] [--theme light|dark|both] [--url http://localhost:5173]
//
// `what` is a prototype (its folder or ID), a visual (ana/onboarding/hero) or a version's ID. A prototype or visual draws the
// version its card shows: its pick, or while it has none, its newest that isn't rejected. A version drawn at several formats
// (defineVisual `alsoAt`) gives a file for each, drawn with `?format=` in its address, which useFormat reads. The type is
// WebP unless named. Run it against a running studio: `pnpm dev`, or `pnpm build && pnpm preview` (port 4173).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { moduleEnabled, openBrowser, previewUrl, type PreviewConfig } from '#studio/server';
import type { VisualsContribution } from '../visuals.ts';
import {
  FILE_TYPES,
  isFileType,
  planExport,
  type ExportSettings,
  type FileType,
  type PlannedFile,
  type Scale,
  type Theme,
} from '../exportPlan.ts';
import { EXPORTS_FILE, SAVED_DIR, withSaved, type SavedEntry, type SavedFile } from '../saved.ts';
import { prototypePath } from './prototypes.ts';
import { drawingHash } from './drawing.ts';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));

/** Saving keeps files with the prototype in the cloud, which is Media's: without it, there's only downloading. */
export const canSave = () => moduleEnabled('media');

export type Drawn = PlannedFile & { data: Buffer };

// How long a visual with no still moment is given to settle (fonts, its entrance) before it's drawn.
const SETTLE_MS = 1200;

/** A lossless capture encoded for the web: WebP at quality 82, JPEG through mozjpeg at 85 with full colour detail (text
 * and edges stay crisp), PNG lossless at the strongest compression. sharp writes no metadata unless asked, and the colours stay sRGB. */
export function encode(capture: Buffer, type: FileType, dark = false) {
  const image = sharp(capture);
  if (type === 'webp') return image.webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer();
  if (type === 'jpeg')
    return image
      .flatten({ background: dark ? '#000000' : '#ffffff' })
      .jpeg({ quality: 85, mozjpeg: true, chromaSubsampling: '4:4:4' })
      .toBuffer();
  return image.png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true }).toBuffer();
}

export type DrawOptions = ExportSettings & {
  /** The running studio's address, with its base path, such as http://localhost:5173/. */
  base: string;
  /** Prototypes (folder or ID), visuals (<prototype>/<folder>) or version IDs. */
  what: string[];
};

/** Draws every planned file, in memory. */
export async function drawVisuals({ base, what, ...settings }: DrawOptions): Promise<Drawn[]> {
  if (!what.length) throw new Error('Name what to export: a prototype, a visual or a version’s ID.');
  const root = new URL(base.endsWith('/') ? base : `${base}/`);
  const response = await fetch(new URL('prototypes/manifest.json', root)).catch(() => null);
  if (!response?.ok) throw new Error(`No studio answered at ${root.href}. Start one with pnpm dev, or pass --url.`);
  const manifest = (await response.json()) as { contributions?: { visuals?: VisualsContribution } };
  const index = manifest.contributions?.visuals;
  if (!index) throw new Error('This studio has no Visuals.');
  const files = planExport(index, what, settings);
  const drawn: Drawn[] = [];
  const browser = await openBrowser();
  try {
    for (const file of files) {
      const { visual, version, format, scale, theme, width, height } = file;
      const dark = theme === 'dark';
      const page = await browser.newPage({
        viewport: { width: width / scale, height: height / scale },
        deviceScaleFactor: scale,
        colorScheme: theme,
      });
      try {
        // The view's own page as the app embeds it, moving (not held) so a moving visual reaches its still moment, and
        // inert, so nothing on it reacts to the pointer. A format besides its first is asked for in the address.
        const search = format === version.format ? '' : `?format=${format}`;
        const [contributor, prototype] = visual.prototype.split('/') as [string, string];
        const config: PreviewConfig = {
          target: {
            contributor,
            prototype,
            prototypeId: visual.prototypeStudioId,
            artifact: version.path,
            artifactId: version.studioId,
          },
          href: `/prototypes/${visual.prototypeStudioId}/artifacts/${version.studioId}${search}`,
          dark,
          surface: 'embed',
          still: false,
          inert: true,
          reduced: false,
        };
        await page.goto(previewUrl(config, `export-${version.studioId}`, new URL('index.html', root).href), {
          waitUntil: 'networkidle',
        });
        const frame = page.locator(`[data-visual-format="${format}"]`).first();
        await frame.waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {
          throw new Error(`${visual.id} ${version.path} didn’t draw at ${format}. Open it in the studio to see why.`);
        });
        // A script string, since this file runs in Node: the page has a document, this module doesn't.
        await page.evaluate('document.fonts.ready');
        await page.waitForTimeout(Math.max(SETTLE_MS, (version.still ?? 0) * 1000));
        drawn.push({ ...file, data: await encode(await frame.screenshot({ type: 'png' }), file.type, dark) });
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  return drawn;
}

/** Writes drawn files into their prototypes' saved exports and returns their record entries, by prototype. The caller records
 * them in each prototype's exports.json (withSaved): the `save` route with the prototype's authority, the command line
 * directly. */
export function saveDrawn(drawn: Drawn[], by: string | null): Map<string, SavedEntry[]> {
  if (!canSave())
    throw new Error(
      'Saving keeps exports with the prototype in the cloud, which needs Media on. Download them instead.',
    );
  const saved = new Map<string, SavedEntry[]>();
  const when = new Date().toISOString();
  for (const { visual, version, format, type, scale, theme, name, data } of drawn) {
    const dir = prototypePath(ROOT, visual.prototype);
    fs.mkdirSync(path.join(dir, SAVED_DIR), { recursive: true });
    fs.writeFileSync(path.join(dir, SAVED_DIR, name), data);
    const drawing = drawingHash(fs.readFileSync(path.join(dir, version.path), 'utf8'));
    const entries = saved.get(visual.prototype) ?? [];
    entries.push({
      file: name,
      version: version.studioId,
      format,
      type,
      scale,
      theme,
      bytes: data.length,
      drawing,
      saved: when,
      by,
    });
    saved.set(visual.prototype, entries);
  }
  return saved;
}

// The command line.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const flag = (name: string) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? Boolean(args.splice(i, 1)) : false;
  };
  const both = <T>(
    value: string | undefined,
    one: T[],
    all: T[],
    parse: (v: string) => T | undefined,
  ): T[] | undefined =>
    value === undefined ? one : value === 'both' ? all : parse(value) === undefined ? undefined : [parse(value)!];
  const base = option('url') ?? 'http://localhost:5173/';
  const type = option('type') ?? 'webp';
  const scales = both<Scale>(option('scale'), [1], [1, 2], v => (v === '1' ? 1 : v === '2' ? 2 : undefined));
  const themes = both<Theme>(option('theme'), ['light'], ['light', 'dark'], v =>
    v === 'light' || v === 'dark' ? v : undefined,
  );
  const out = option('out');
  const save = flag('save');
  const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;
  try {
    if (!isFileType(type)) throw new Error(`--type is one of ${Object.keys(FILE_TYPES).join(', ')}.`);
    if (!scales) throw new Error('--scale is 1, 2 or both.');
    if (!themes) throw new Error('--theme is light, dark or both.');
    if (Boolean(out) === save)
      throw new Error(
        'Say where the files go: --out <folder> to write them there, or --save to keep them with the prototype.',
      );
    if (save && !canSave())
      throw new Error('--save keeps exports with the prototype in the cloud, which needs Media on. Use --out instead.');
    const drawn = await drawVisuals({ base, what: args, type, scales, themes });
    if (save) {
      for (const [prototype, entries] of saveDrawn(drawn, null)) {
        const record = path.join(prototypePath(ROOT, prototype), EXPORTS_FILE);
        const current = fs.existsSync(record) ? (JSON.parse(fs.readFileSync(record, 'utf8')) as SavedFile) : undefined;
        fs.writeFileSync(record, `${JSON.stringify(withSaved(current, entries), null, 2)}\n`);
        for (const entry of entries)
          console.log(
            `${path.relative(process.cwd(), path.join(prototypePath(ROOT, prototype), SAVED_DIR, entry.file))}  ${kb(entry.bytes)}`,
          );
      }
    } else {
      fs.mkdirSync(path.resolve(out!), { recursive: true });
      for (const { name, data } of drawn) {
        fs.writeFileSync(path.resolve(out!, name), data);
        console.log(`${path.relative(process.cwd(), path.resolve(out!, name))}  ${kb(data.length)}`);
      }
    }
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
