// Captured covers in the dev server and the build (src/platform/node/lib/cover-pictures.ts).
//
// pnpm dev serves the pictures kept here at <base>covers/, and takes the ones the studio wants and doesn't have: a cover
// whose files change, a few seconds later, the ones a canvas someone has open is missing, and everything else once nobody
// has changed a file for a while, a few at a time. A picture written by
// `pnpm studio covers`, which takes them all now, reaches the app the same way, through a fresh manifest.
//
// pnpm build copies the pictures the manifest names (its `covers`) into dist/covers/, so the published site never
// draws a card's page unless it has no picture.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COVERS_PATH, COVER_PICTURE, PICTURES_UNAVAILABLE, PICTURES_WANTED } from '../../core/cover.ts';
import { isResourceId } from '../../core/resourceIdentity.ts';
import {
  COVERS_DIR,
  captureCovers,
  fetchKept,
  missingPictures,
  publishCovers,
  saveForAll,
} from '../lib/cover-pictures.ts';
import { buildManifest } from './build-manifest.js';
import { publishManifest } from './vite-manifest-watch-plugin.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const SRC = path.join(ROOT, 'src');
const PLATFORM = path.join(SRC, 'platform');
// What a cover is drawn from: content and systems anywhere in src/, and of the platform, only its systems and styles.
const drawnFrom = file =>
  file.startsWith(SRC + path.sep) &&
  (!file.startsWith(PLATFORM + path.sep) ||
    file.startsWith(path.join(PLATFORM, 'systems') + path.sep) ||
    file === path.join(PLATFORM, 'app', 'styles.css'));
// How long files must stay still before a cover is taken again: an agent writes a view in a burst of saves.
const QUIET_MS = 4000;
// Few at once, so it stays out of the way of the work it follows.
const PAGES_AT_ONCE = 2;
// More when someone is looking at what's waiting for them.
const PAGES_AT_ONCE_WAITED_FOR = 4;
// More than this at once is a change to something they all share, such as a theme, often one of many while someone tunes
// it: those wait for the quiet below, rather than taking every picture on every save.
const MOST = 24;
// How long files must stay still before the rest are taken, and how many are taken between looks at what's wanted now.
const IDLE_MS = 60_000;
const AT_A_TIME = 8;

export default function covers() {
  let outDir = '';
  return {
    name: 'studio-covers',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      const base = server.config.base.replace(/\/?$/, '/');
      server.middlewares.use(`${base}${COVERS_PATH}/`, (req, res, next) => {
        const name = decodeURIComponent((req.url ?? '').split('?')[0].replace(/^\//, ''));
        const file = path.join(COVERS_DIR, name);
        if (!COVER_PICTURE.test(name) || !fs.existsSync(file)) return next();
        res.setHeader('content-type', 'image/webp');
        // A key names one picture of one drawing for good.
        res.setHeader('cache-control', 'public, max-age=31536000, immutable');
        fs.createReadStream(file).pipe(res);
      });

      const logger = server.config.logger;
      const out = { log: message => logger.info(message), warn: message => logger.warn(message) };
      // The keys wanted when last looked, so a cover that has changed since is told from one that was missing already.
      let known = new Set(buildManifest({ write: false, quiet: true }).coverRequests.map(r => r.key));
      // Each is tried once, so one whose page fails isn't tried again until it changes.
      const tried = new Set();
      let browserless = false;
      // The files whose pictures someone is waiting for: a canvas they have open is missing them (askForPictures).
      let asked = [];
      let lastChange = 0;
      let timer = null;
      let running = false;
      let again = false;
      const refresh = () => publishManifest(server, buildManifest({ quiet: true }).manifest);
      // One refresh for the pictures that arrive together.
      let shown = null;
      const showSoon = () => {
        clearTimeout(shown);
        shown = setTimeout(refresh, 500).unref();
      };
      const cycle = async idle => {
        if (running) return void (again = true);
        running = true;
        let more = false;
        try {
          const { coverRequests } = buildManifest({ quiet: true });
          const before = known;
          known = new Set(coverRequests.map(r => r.key));
          const url = server.resolvedUrls?.local[0];
          const wanted = url ? coverRequests.filter(r => !tried.has(r.key) && missingPictures([r]).length) : [];
          const changed = wanted.filter(r => !before.has(r.key));
          const waiting = asked
            .flatMap(id => wanted.filter(r => r.kind === 'embed' && r.target.artifactId === id))
            .slice(0, AT_A_TIME);
          if (!waiting.length) asked = [];
          const others = idle ? wanted.slice(0, waiting.length ? 0 : AT_A_TIME) : changed.length > MOST ? [] : changed;
          const next = [...new Set([...waiting, ...others])];
          more = wanted.length > next.length;
          for (const r of next) tried.add(r.key);
          // Someone may have taken it already: the same change on another machine, or an edit undone.
          if (next.length) await fetchKept(next, out);
          const take = next.filter(r => missingPictures([r]).length);
          if (take.length && !browserless) {
            try {
              const { written } = await captureCovers(url, take, out, {
                atOnce: waiting.length ? PAGES_AT_ONCE_WAITED_FOR : PAGES_AT_ONCE,
                // Someone may open a canvas while others are being taken, and it shows each of its own as it arrives.
                taken: () => asked.length && showSoon(),
              });
              if (written.length) out.log(`[covers] took ${take.map(r => r.label).join(', ')}`);
              await saveForAll(written, out, { taken: true });
            } catch (error) {
              // Without a browser, nothing more is tried until the server restarts.
              if (error.message.startsWith('No browser')) {
                browserless = true;
                if (asked.length) server.ws.send(PICTURES_UNAVAILABLE, {});
              }
              out.warn(`[covers] ${error.message} Cards draw their pages until then.`);
            }
          }
          // A key that changed to one with a picture already (an edit undone) needs only a fresh manifest.
          if (next.length || known.size !== before.size || [...known].some(key => !before.has(key))) refresh();
        } catch (error) {
          out.warn(`[covers] ${error.message}`);
        } finally {
          running = false;
          if (asked.length && !browserless) after(Math.max(0, QUIET_MS - (Date.now() - lastChange)), false);
          else if (again) schedule();
          else if (more && !browserless) rest(idle ? 0 : IDLE_MS);
          again = false;
        }
      };
      const after = (ms, idle) => {
        clearTimeout(timer);
        timer = setTimeout(() => void cycle(idle), ms).unref();
      };
      const schedule = () => {
        lastChange = Date.now();
        after(QUIET_MS, false);
      };
      // Asking again is also how a browser installed since is found.
      server.ws.on(PICTURES_WANTED, data => {
        const ids = Array.isArray(data?.artifacts) ? data.artifacts.filter(isResourceId) : [];
        if (!ids.length) return;
        asked = [...new Set([...ids, ...asked])];
        if (browserless) {
          browserless = false;
          tried.clear();
        }
        if (!running) after(Math.max(0, QUIET_MS - (Date.now() - lastChange)), false);
      });
      const rest = ms => after(ms, true);
      rest(IDLE_MS);
      for (const kind of ['add', 'change', 'unlink']) server.watcher.on(kind, file => drawnFrom(file) && schedule());

      // Pictures written by `pnpm studio covers` (another process): show them.
      fs.mkdirSync(COVERS_DIR, { recursive: true });
      const watcher = fs.watch(COVERS_DIR, (_, name) => {
        if (!running && name && COVER_PICTURE.test(name)) showSoon();
      });
      // Neither keeps the process alive: a server started in middleware mode (tests) has no httpServer to say it closed.
      watcher.unref();
      server.httpServer?.on('close', () => watcher.close());
    },
    closeBundle() {
      if (outDir) publishCovers(outDir);
    },
  };
}
