// pnpm studio covers [--all] [--url <studio>]: takes the pictures this studio lacks for the cards on its indexes and
// Overviews (src/platform/node/lib/cover-pictures.ts) and for shared links (src/platform/core/share.ts). --all takes every
// one again. Run it against a running studio: pnpm dev.
//
// --into <build>: puts the pictures into a build already made, so it goes out with them. It takes them on that build,
// which it serves on this computer while it needs to, unless --url names a studio. A view whose page shows an error stays
// live. It puts in what it has before it fails, so a deploy can go on.
//
// --published <studio>, STUDIO_PUBLIC_URL unless it's given: first fetches the pictures that studio shows and this one
// still wants, so only what changed since it was published is taken.
// --within <seconds>: starts no more after that long. A card not reached draws its page.
// --last, with a published studio: a card not reached shows the last picture that studio did instead.
// --browser: only makes sure this computer has a browser to take pictures with, and gets one when it has none.
// --deploy: what the published site's cards want, which leaves out what's archived.
import { buildManifest } from '../build/build-manifest.js';
import { writeLinkPages } from '../build/vite-social-metadata-plugin.js';
import path from 'node:path';
import {
  captureCovers,
  ensureBrowser,
  fetchPublished,
  lastCovers,
  missingPictures,
  pageHeights,
  publishCovers,
  readyCovers,
  readyShares,
  serveBuild,
} from '../lib/cover-pictures.ts';

const args = process.argv.slice(3);
const option = name => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const all = args.includes('--all');
const deploy = args.includes('--deploy');
const into = option('into') && path.resolve(option('into'));
const published = option('published') ?? process.env.STUDIO_PUBLIC_URL;
const out = { log: message => console.log(message), warn: message => console.warn(message) };

try {
  if (args.includes('--browser')) {
    await ensureBrowser(out);
    process.exit(0);
  }
  const { coverRequests } = buildManifest({ write: false, quiet: true, deploy });
  let take = coverRequests;
  if (!all) {
    if (published) {
      const came = await fetchPublished(coverRequests, published, out);
      if (came) console.log(`covers: ${came} came from the published studio.`);
    }
    take = coverRequests.filter(r => missingPictures([r]).length);
  }
  const problems = [];
  let failed = [];
  if (take.length) {
    console.log(`covers: taking ${take.length} of ${coverRequests.length}…`);
    let served;
    try {
      if (into && !option('url')) served = await serveBuild(into);
      const url = served?.url ?? option('url') ?? 'http://localhost:5173/';
      const answer = await fetch(new URL('prototypes/manifest.json', url)).catch(() => null);
      if (!answer?.ok) throw new Error(`No studio answered at ${url}. Start one with pnpm dev, or pass --url.`);
      const within = option('within') ? Number(option('within')) * 1000 : undefined;
      ({ failed } = await captureCovers(url, take, out, { within }));
    } catch (error) {
      if (!into) throw error;
      problems.push(error.message);
    } finally {
      await served?.close();
    }
  }
  if (into) {
    const tried = new Set(failed);
    const waiting = coverRequests.filter(r => !tried.has(r));
    const shown = args.includes('--last') && published ? await lastCovers(waiting, published, out) : {};
    if (Object.keys(shown).length) console.log(`covers: ${Object.keys(shown).length} cards show their last picture.`);
    publishCovers(into, { ...shown, ...readyCovers(coverRequests) }, pageHeights(coverRequests));
    writeLinkPages(into);
  }
  const of = kind => coverRequests.filter(r => r.kind === kind);
  const report = (requests, what, rest) => {
    const ready = Object.keys(readyCovers(requests)).length;
    if (requests.length)
      console.log(
        `covers: ${ready} of ${requests.length} ${what} have a picture${ready < requests.length ? `; the rest ${rest}` : ''}.`,
      );
  };
  report(of(undefined), 'cards', 'draw their pages');
  report(of('embed'), 'views on a canvas', 'are live');
  const links = of('share').length;
  const shared = Object.keys(readyShares(coverRequests)).length;
  if (links)
    console.log(
      `covers: ${shared} of ${links} shared links have their own picture${shared < links ? "; the rest show the studio's" : ''}.`,
    );
  buildManifest({ quiet: true, deploy });
  if (problems.length) throw new Error(problems.join(' '));
} catch (error) {
  console.error(`covers: ${error.message}`);
  process.exitCode = 1;
}
