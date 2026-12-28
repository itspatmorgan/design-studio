// The pictures covers.ts asks for: taking them, keeping them, and saying which are here.
// - They sit in COVERS_DIR, outside Git and the working tree. The dev server serves them at <base>covers/ and the build
//   copies the ones the manifest names into dist/covers/ (vite-covers-plugin.js), or `pnpm studio covers --into` adds
//   them to a build already made (publishCovers).
// - They're taken in a browser (Playwright), on the view's own page as the app embeds it (previewUrl), once it reports it
//   has drawn and has settled, in both colour modes: by the dev server, a few seconds after a cover's files change, and
//   by `pnpm studio covers` for any that are missing.
// - A module can keep them for everyone (ModuleBuild.pictures): one missing here is fetched before it's taken, and one
//   taken here is saved there.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BrowserContext, Page } from 'playwright';
import {
  COVERS_PATH,
  COVER_PICTURE,
  COVER_THEMES,
  coverPictureName,
  EMBED_PICTURE_MOST,
  embedPictureId,
  nextWindow,
  smallPictureName,
  type CoverRequest,
  type CoverTheme,
} from '../../core/cover.ts';
import type { ModuleBuild, PictureStore } from '../../core/modules/index.ts';
import { SHARE_HEIGHT, SHARE_PATH, SHARE_WIDTH, sharePictureName } from '../../core/share.ts';
import { previewUrl, type Config } from '../../modules/view/preview/address.ts';
import { pageOverflow } from '../../modules/view/preview/overflow.ts';
import { moduleBuilds } from './module-builds.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
/** Where pictures are kept on this machine. */
export const COVERS_DIR = path.join(ROOT, 'node_modules', '.cache', 'studio-covers');
// The width a picture is kept at: sharp on a card twice the size the gallery draws one.
const PICTURE_WIDTH = 800;
// How long a page is given to draw, and then to settle (fonts, its entrance).
const DRAW_MS = 45_000;
const SETTLE_MS = 2500;
const QUIET_MS = 15_000;
// How long a page is given to change colour mode, any fade included.
const THEME_MS = 600;

// Something on a page that is still drawing (PreviewHost, a canvas or its embed).
const DRAWING = '[data-preview-state="loading"], [data-canvas-opening="loading"]';

type Out = { log(message: string): void; warn(message: string): void };

// The themes a request is taken in, and its pictures' names: a card's in both colour modes, a share picture once.
const themesOf = (request: CoverRequest) => (request.kind === 'share' ? (['light'] as const) : COVER_THEMES);
const nameOf = (request: CoverRequest, theme: CoverTheme) =>
  request.kind === 'share' ? sharePictureName(request.key) : coverPictureName(request.key, theme);
/** The file names of the pictures a request wants. */
export const pictureNames = (request: CoverRequest) =>
  themesOf(request).flatMap(theme => [
    nameOf(request, theme),
    ...(request.kind === 'embed' ? [smallPictureName(request.key, theme)] : []),
  ]);
/** Where the manifest's `covers` has a card's or embed's picture. */
const pictureId = (request: CoverRequest) =>
  request.kind === 'embed'
    ? embedPictureId(request.target.artifactId!, request.whole ? { width: request.width } : request)
    : request.target.artifactId!;
const kept = (name: string) => fs.existsSync(path.join(COVERS_DIR, name));

/** The pictures cards and embeds can show: the key of each request with a picture in every colour mode here, by the
 * permanent ID of the file it's of, and for an embed its page's size too (the manifest's `covers`). */
export const readyCovers = (requests: CoverRequest[]): Record<string, string> =>
  Object.fromEntries(
    requests
      .filter(r => r.kind !== 'share' && r.target.artifactId && pictureNames(r).every(kept))
      .map(r => [pictureId(r), r.key])
      .sort(([a], [b]) => a!.localeCompare(b!)),
  );

/** How tall the page of each view shown whole is, by its picture's place in `covers` (the manifest's `pages`). The picture
 * is the page at its own size, so it's the record of that too. */
export const pageHeights = (requests: CoverRequest[]): Record<string, number> =>
  Object.fromEntries(
    requests
      .filter(r => r.whole && r.target.artifactId && pictureNames(r).every(kept))
      .map(r => [pictureId(r), webpHeight(path.join(COVERS_DIR, nameOf(r, 'light')))] as const)
      .filter((page): page is readonly [string, number] => page[1] !== undefined)
      .sort(([a], [b]) => a.localeCompare(b)),
  );

// A WebP's height, from its first bytes (https://developers.google.com/speed/webp/docs/riff_container).
function webpHeight(file: string): number | undefined {
  const head = Buffer.alloc(30);
  const fd = fs.openSync(file, 'r');
  try {
    if (fs.readSync(fd, head, 0, 30, 0) < 30) return undefined;
  } finally {
    fs.closeSync(fd);
  }
  const format = head.toString('latin1', 12, 16);
  if (format === 'VP8 ') return head.readUInt16LE(28) & 0x3fff;
  if (format === 'VP8X') return head.readUIntLE(27, 3) + 1;
  return undefined;
}

/** The share pictures here, by the permanent ID of the item each is for (src/platform/core/share.ts). */
export const readyShares = (requests: CoverRequest[]): Record<string, string> =>
  Object.fromEntries(
    requests
      .filter(r => r.kind === 'share' && r.target.prototypeId && kept(sharePictureName(r.key)))
      .map(r => [r.target.prototypeId!, sharePictureName(r.key)]),
  );

/** The picture files the requests want that aren't here. */
export const missingPictures = (requests: CoverRequest[]) =>
  [...new Set(requests.flatMap(pictureNames))].filter(name => !kept(name));

const stores = () =>
  (moduleBuilds() as [string, ModuleBuild][]).flatMap(([id, { pictures }]): [string, PictureStore][] =>
    pictures ? [[id, pictures]] : [],
  );

/** Fetches the pictures missing here from the modules that keep them for everyone, and says how many came. */
export async function fetchKept(requests: CoverRequest[], out: Out): Promise<number> {
  let fetched = 0;
  for (const [id, store] of stores()) {
    const names = missingPictures(requests);
    if (!names.length) break;
    fs.mkdirSync(COVERS_DIR, { recursive: true });
    try {
      fetched += await store.fetch({ names, dir: COVERS_DIR, out });
    } catch (error) {
      out.warn(`[covers] ${id} couldn't fetch pictures: ${(error as Error).message}`);
    }
  }
  return fetched;
}

/** Saves the named pictures with every module that keeps them for everyone, and says whether each has them all now. Ones
 * just `taken` replace what's kept, so `pnpm studio covers --all` reaches everyone. */
export async function saveForAll(names: string[], out: Out, { taken = false } = {}): Promise<boolean> {
  let all = true;
  if (!names.length) return all;
  for (const [id, store] of stores()) {
    try {
      all = (await store.save({ names, dir: COVERS_DIR, out, taken })) && all;
    } catch (error) {
      all = false;
      out.warn(`[covers] ${id} couldn't keep pictures: ${(error as Error).message}`);
    }
  }
  return all;
}

// How many pictures are taken before they're saved.
const SAVE_EVERY = 24;

/** Saves pictures for everyone while more are being taken, so a run that's stopped partway loses only the last few. `add`
 * never waits; `done` does. The first time they can't be saved, it stops trying, so that's said once. */
export function savingAsTaken(out: Out, save = saveForAll) {
  const waiting: string[] = [];
  let last: Promise<boolean> = Promise.resolve(true);
  const flush = () => {
    const names = waiting.splice(0);
    if (names.length) last = last.then(able => able && save(names, out, { taken: true }));
  };
  return {
    add(name: string) {
      waiting.push(name);
      if (waiting.length >= SAVE_EVERY) flush();
    },
    done() {
      flush();
      return last;
    },
  };
}

// Brings pictures the published studio (`published`, its address) shows into COVERS_DIR. `wanted` picks them, given its
// manifest's `covers`: each is the file names one card or link needs, under the published studio's folder they're in.
async function bringPublished(
  published: string,
  wanted: (covers: Record<string, string>) => { names: string[]; folder: string; came?: () => void }[],
  out: Out,
) {
  const root = new URL(published.endsWith('/') ? published : `${published}/`);
  try {
    const answer = await fetch(new URL('prototypes/manifest.json', root));
    if (!answer.ok) throw new Error(`its manifest answered ${answer.status}`);
    const { covers = {} } = (await answer.json()) as { covers?: Record<string, string> };
    fs.mkdirSync(COVERS_DIR, { recursive: true });
    const queue = wanted(covers);
    const bring = async ({ names, folder, came }: (typeof queue)[number]) => {
      for (const name of names.filter(name => !kept(name))) {
        const picture = await fetch(new URL(`${folder}/${name}`, root));
        // A host may answer for a file it doesn't have with the app's own page.
        if (!picture.ok || !picture.headers.get('content-type')?.startsWith('image/')) return;
        const partial = path.join(COVERS_DIR, `.${name}`);
        fs.writeFileSync(partial, Buffer.from(await picture.arrayBuffer()));
        fs.renameSync(partial, path.join(COVERS_DIR, name));
      }
      came?.();
    };
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) await bring(next);
      }),
    );
  } catch (error) {
    out.warn(`[covers] couldn't read every picture from ${root.href}: ${(error as Error).message}.`);
  }
}

/** Fetches the pictures missing here that the published studio shows now, so only what changed since is taken, and says
 * how many cards and links they're for. */
export async function fetchPublished(requests: CoverRequest[], published: string, out: Out): Promise<number> {
  let came = 0;
  await bringPublished(
    published,
    covers =>
      requests
        .filter(r => missingPictures([r]).length && (r.kind === 'share' || covers[pictureId(r)] === r.key))
        .map(r => ({
          names: pictureNames(r),
          folder: r.kind === 'share' ? SHARE_PATH : COVERS_PATH,
          came: () => void came++,
        })),
    out,
  );
  return came;
}

/** The last picture the published studio shows of each card whose own isn't here yet, by the permanent ID of the file
 * it's of, fetched so a build can publish them again: for a card whose new picture couldn't be taken in time, which then
 * shows how it last looked, not an empty card. */
export async function lastCovers(
  requests: CoverRequest[],
  published: string,
  out: Out,
): Promise<Record<string, string>> {
  const last: Record<string, string> = {};
  await bringPublished(
    published,
    covers =>
      requests
        .filter(r => !r.kind && r.target.artifactId && covers[r.target.artifactId] && missingPictures([r]).length)
        .map(r => {
          const key = covers[r.target.artifactId!]!;
          return {
            names: COVER_THEMES.map(theme => coverPictureName(key, theme)),
            folder: COVERS_PATH,
            came: () => void (last[r.target.artifactId!] = key),
          };
        })
        .filter(({ names }) => names.every(name => COVER_PICTURE.test(name))),
    out,
  );
  return last;
}

/** Serves a build made for `base`, for taking pictures on, at an address only this computer has. */
export async function serveBuild(outDir: string, base = process.env.STUDIO_BASE_PATH || '/') {
  const { preview } = await import('vite');
  const server = await preview({
    configFile: path.join(ROOT, 'vite.config.ts'),
    base: `/${base.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/'),
    logLevel: 'error',
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, open: false },
  });
  return { url: server.resolvedUrls!.local[0]!, close: () => server.close() };
}

/** Copies the pictures a build's manifest names into its covers/ folder. With `covers`, names those first. */
export function publishCovers(outDir: string, covers?: Record<string, string>, pages?: Record<string, number>) {
  const file = path.join(outDir, 'prototypes', 'manifest.json');
  if (!fs.existsSync(file)) return;
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as { covers?: Record<string, string> };
  if (covers) fs.writeFileSync(file, JSON.stringify({ ...manifest, covers, ...(pages && { pages }) }));
  const pictures = Object.entries(covers ?? manifest.covers ?? {});
  if (!pictures.length) return;
  const dir = path.join(outDir, COVERS_PATH);
  fs.mkdirSync(dir, { recursive: true });
  for (const [id, key] of pictures)
    for (const theme of COVER_THEMES)
      for (const name of [coverPictureName(key, theme), ...(id.includes('@') ? [smallPictureName(key, theme)] : [])])
        fs.copyFileSync(path.join(COVERS_DIR, name), path.join(dir, name));
}

// Playwright's browser, one of your own (CHROME_PATH), or the Chrome this computer has.
async function openBrowser() {
  const { chromium } = await import('playwright');
  const own = process.env.CHROME_PATH;
  try {
    return await chromium.launch({ executablePath: own || undefined });
  } catch (error) {
    const chrome = own ? undefined : await chromium.launch({ channel: 'chrome' }).catch(() => undefined);
    if (chrome) return chrome;
    throw new Error(
      `No browser to take covers with (${(error as Error).message.split('\n')[0]}). Install Chrome, or run pnpm studio covers --browser.`,
    );
  }
}

/** Makes sure this computer has a browser to take pictures with, and gets Playwright's when it has none. */
export async function ensureBrowser(out: Out): Promise<void> {
  try {
    await (await openBrowser()).close();
    return out.log('covers: this computer has a browser to take pictures with.');
  } catch (error) {
    if (process.env.CHROME_PATH) throw error;
  }
  out.log("covers: no browser to take pictures with, so getting Playwright's.");
  const got = spawnSync('pnpm', ['exec', 'playwright', 'install', '--only-shell', 'chromium'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (got.status !== 0) throw new Error("Playwright's browser couldn't be downloaded. Install Chrome instead.");
  await (await openBrowser()).close();
  out.log('covers: ready.');
}

/** How many pages are drawn at once. Each waits more than it works, so there are more of them than processors. */
const PAGES_AT_ONCE = Math.max(2, Math.min(8, os.availableParallelism() * 2));

type Capture = {
  atOnce?: number;
  /** Told each picture's file name as it's written. */
  taken?: (name: string) => void;
  /** Starts no more pages after this many milliseconds. */
  within?: number;
};

// A page to open, and the colour modes to take it in.
type Shot = { request: CoverRequest; themes: readonly CoverTheme[]; again?: boolean };
class PageError extends Error {}

/** Takes the requests' pictures on a running studio (`base`, such as http://localhost:5173/), in both colour modes.
 * Returns the names of the files written, and the requests whose page shows an error, which no other try would change.
 * One in neither ran out of time. */
export async function captureCovers(
  base: string,
  requests: CoverRequest[],
  out: Out,
  { atOnce = PAGES_AT_ONCE, taken, within = Infinity }: Capture = {},
): Promise<{ written: string[]; failed: CoverRequest[] }> {
  const written: string[] = [];
  const failed = new Set<CoverRequest>();
  if (!requests.length) return { written, failed: [] };
  const root = new URL(base.endsWith('/') ? base : `${base}/`);
  const browser = await openBrowser();
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  // A card's view may be moving, so each colour mode is a load of its own, taken at the same moment. A document or canvas
  // holds still, and an embed's motion is held, so both come from one, in half the time.
  const shots = requests.flatMap((request): Shot[] =>
    request.page || request.kind === 'embed'
      ? [{ request, themes: themesOf(request) }]
      : themesOf(request).map(theme => ({ request, themes: [theme] })),
  );
  // Canvases full of views are the most work to draw. Half the pages drawn at once start with them and half with the
  // rest, so they neither crowd each other nor are left for the end. The ones wanted first come before either.
  const heavy = shots.filter(shot => shot.request.page);
  const light = shots.filter(shot => !shot.request.page);
  const next = (heavyFirst: boolean) => {
    const queues = heavyFirst ? [heavy, light] : [light, heavy];
    return (queues.find(queue => queue[0]?.request.first) ?? queues.find(queue => queue.length))?.shift();
  };
  const started = Date.now();
  const take = async (shot: Shot, context: BrowserContext) => {
    const { request, themes } = shot;
    const page = await context.newPage();
    try {
      await page.setViewportSize({ width: request.width, height: request.height });
      await page.emulateMedia({ colorScheme: themes[0]! });
      await openDrawn(page, request, themes[0]!, root);
      if (request.whole) {
        await showWhole(page, request);
        await page.waitForTimeout(SETTLE_MS);
        // What came in late, such as a picture, can have made it longer.
        if (page.viewportSize()!.height < EMBED_PICTURE_MOST) await showWhole(page, request);
      }
      for (const theme of themes) {
        if (theme !== themes[0]) await changeTheme(page, theme);
        const shot = await page.screenshot({ type: 'png', timeout: DRAW_MS });
        const files = [[nameOf(request, theme), await encode(shot, request)] as const];
        if (request.kind === 'embed') files.push([smallPictureName(request.key, theme), await encodeSmall(shot)]);
        for (const [name, bytes] of files) {
          const partial = path.join(COVERS_DIR, `.${name}`);
          fs.writeFileSync(partial, bytes);
          fs.renameSync(partial, path.join(COVERS_DIR, name));
          written.push(name);
          taken?.(name);
        }
      }
    } catch (error) {
      const message = (error as Error).message.split('\n')[0]!.replace(/ at https?:\/\/\S+/, '');
      // The studio went away (stopped, or restarting after a change to its build): nothing more can be taken.
      if (/ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_EMPTY_RESPONSE/.test(message)) {
        heavy.length = light.length = 0;
        throw new Error(`The studio at ${root.href} stopped answering, so the rest weren't taken. Run it again.`);
      }
      // One that shows an error always will. One that ran out of time may only have been crowded: it's tried once more.
      if (error instanceof PageError) {
        if (!failed.has(request)) out.warn(`[covers] ${request.label}: no picture, ${message}. Its card stays live.`);
        failed.add(request);
      } else if (!shot.again) light.push({ ...shot, again: true });
      else out.warn(`[covers] ${request.label}: no picture, ${message}.`);
    } finally {
      await forget(page, root).catch(() => {});
      await page.close().catch(() => {});
    }
  };
  try {
    await Promise.all(
      Array.from({ length: Math.min(atOnce, shots.length) }, async (_, i) => {
        // One browser profile for all the pages drawn here, so the app is downloaded once, not for every picture.
        const context = await browser.newContext();
        for (let shot = next(i % 2 === 0); shot; shot = next(i % 2 === 0)) {
          if (Date.now() - started > within) return;
          if (!failed.has(shot.request)) await take(shot, context);
        }
      }),
    );
  } finally {
    await browser.close();
  }
  return { written, failed: [...failed] };
}

// Shows an open page in the other colour mode, as switching it in the studio does: everything on it follows this class.
async function changeTheme(page: Page, theme: CoverTheme) {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate(`document.documentElement.classList.toggle('dark', ${theme === 'dark'})`);
  await page.waitForTimeout(THEME_MS);
}

// Clears what a page saved in the browser, so the next one opens as if for the first time. Downloaded files stay.
async function forget(page: Page, root: URL) {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Storage.clearDataForOrigin', {
    origin: root.origin,
    storageTypes: 'cookies,local_storage,indexeddb,cache_storage',
  });
}

// Runs in the browser before a page of the studio does: it opens floating with its navigation closed (frame.tsx,
// appPrefs.ts), and nothing on it can save, so taking a picture of a canvas never changes the canvas.
const ALONE = `
  localStorage.setItem('design-studio:frame', 'immersive');
  localStorage.setItem('design-studio:floating-panel', 'closed');
  const send = window.fetch;
  window.fetch = (input, init) =>
    (init?.method ?? 'GET') === 'GET' ? send(input, init) : Promise.reject(new Error('A picture is being taken.'));
`;

// Opens what a request draws, and waits until it has drawn and settled.
async function openDrawn(page: Page, request: CoverRequest, theme: CoverTheme, root: URL) {
  if (request.page) {
    // The file's own page in the studio, with nothing of the studio around it and without a way to change a file. It has
    // drawn when the network goes quiet, or it's been given long enough.
    await page.addInitScript(ALONE);
    await page.goto(new URL(request.href.slice(1), root).href, { timeout: DRAW_MS });
    await page.waitForLoadState('networkidle', { timeout: QUIET_MS }).catch(() => {});
    // What it embeds (a document's or canvas's views) is on it once each says it has drawn.
    await page.waitForFunction(`!document.querySelector('${DRAWING}')`, null, { timeout: DRAW_MS }).catch(() => {});
    await page.evaluate("document.documentElement.dataset.picturing = ''");
  } else {
    // Moving, so it reaches its still moment, and inert, so nothing on it reacts to the pointer.
    const config: Config = {
      target: request.target,
      href: request.href,
      dark: theme === 'dark',
      surface: 'embed',
      still: false,
      inert: true,
      reduced: false,
    };
    await page.goto(previewUrl(config, `cover-${request.key.slice(0, 12)}`, new URL('index.html', root).href));
    // The preview page marks its state when it has drawn (main.tsx), as it tells a host that embeds it.
    await page.waitForFunction("['ready', 'error'].includes(document.documentElement.dataset.previewState)", null, {
      timeout: DRAW_MS,
    });
    if ((await page.evaluate('document.documentElement.dataset.previewState')) === 'error')
      throw new PageError('its page shows an error');
  }
  await page.evaluate('document.fonts.ready');
  // One shown whole settles once it's as tall as its page.
  await page.waitForTimeout(request.whole ? THEME_MS : Math.max(SETTLE_MS, (request.still ?? 0) * 1000));
  // The dev server lays an error in any file over every open page. A page that has one itself has said so by now.
  await page.addStyleTag({ content: 'vite-error-overlay { display: none !important; }' });
}

// Makes the window as tall as the page.
async function showWhole(page: Page, { width, height: screen }: CoverRequest) {
  let height = page.viewportSize()!.height;
  for (let look = 1; ; look++) {
    const more = await page.evaluate(pageOverflow);
    const next = nextWindow({ look, height, more, screen, most: EMBED_PICTURE_MOST });
    if (next.height !== height) {
      height = next.height;
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(THEME_MS);
    }
    if (next.done) return;
  }
}

// The small copy of an embed's picture is a quarter of its size each way.
async function encodeSmall(shot: Buffer): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  const image = sharp(shot);
  const { width } = await image.metadata();
  return image
    .resize({ width: Math.max(1, Math.round(width / 4)) })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();
}

// A share picture is a JPEG at exactly the card's size, which every service that draws link cards reads. An embed's stays
// at its page's own size: its effort is lower, since a page can be fifteen thousand pixels tall.
async function encode(shot: Buffer, request: CoverRequest): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  return request.kind === 'share'
    ? sharp(shot)
        .resize({ width: SHARE_WIDTH, height: SHARE_HEIGHT, fit: 'cover' })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer()
    : request.kind === 'embed'
      ? sharp(shot).webp({ quality: 82, effort: 4, smartSubsample: true }).toBuffer()
      : sharp(shot)
          .resize({ width: PICTURE_WIDTH, withoutEnlargement: true })
          .webp({ quality: 82, effort: 6, smartSubsample: true })
          .toBuffer();
}
