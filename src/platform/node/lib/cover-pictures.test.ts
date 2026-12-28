// What a new version of the studio shows before its pictures are taken, and what's left when taking them is stopped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { CoverRequest } from '../../core/cover.ts';
import {
  COVERS_DIR,
  captureCovers,
  fetchPublished,
  lastCovers,
  pageHeights,
  publishCovers,
  savingAsTaken,
} from './cover-pictures.ts';

// Keys no real cover has: each is a hash, and these are one character over and over.
const [OLD, GONE, NEW] = ['a', 'b', 'c'].map(c => c.repeat(64)) as [string, string, string];
const quiet = { log() {}, warn() {} };
const request = (artifactId: string, key = NEW): CoverRequest => ({
  key,
  label: artifactId,
  target: { contributor: 'someone', prototype: 'demo', prototypeId: 'p', artifact: 'main.tsx', artifactId },
  href: `/${artifactId}`,
  width: 1440,
  height: 900,
});

test('a card whose picture is still to be taken keeps the last one the published studio showed', async t => {
  // Like a host that answers for a file it doesn't have with the app's own page.
  const server = http.createServer((req, res) => {
    if (req.url === '/prototypes/manifest.json')
      return res.end(JSON.stringify({ covers: { shown: OLD, lost: GONE, odd: '../../secret' } }));
    if (req.url!.startsWith(`/covers/${OLD}-`)) return res.setHeader('content-type', 'image/webp').end('picture');
    res.setHeader('content-type', 'text/html').end('<html>');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    for (const theme of ['light', 'dark']) fs.rmSync(path.join(COVERS_DIR, `${OLD}-${theme}.webp`), { force: true });
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const last = await lastCovers(
    ['shown', 'lost', 'odd', 'new'].map(id => request(id)),
    url,
    quiet,
  );
  assert.deepEqual(last, { shown: OLD }, 'only a card with both of its pictures there');
  assert.equal(fs.readFileSync(path.join(COVERS_DIR, `${OLD}-dark.webp`), 'utf8'), 'picture');
  assert.equal(fs.existsSync(path.join(COVERS_DIR, `${GONE}-light.webp`)), false);
});

test('a picture the published studio shows now is fetched, and one drawn from something else is not', async t => {
  const asked: string[] = [];
  const server = http.createServer((req, res) => {
    if (req.url === '/prototypes/manifest.json')
      return res.end(JSON.stringify({ covers: { same: OLD, changed: GONE } }));
    asked.push(req.url!);
    if (req.url!.endsWith('.webp')) return res.setHeader('content-type', 'image/webp').end('picture');
    if (req.url === `/share/${OLD}-share.jpg`) return res.setHeader('content-type', 'image/jpeg').end('picture');
    res.setHeader('content-type', 'text/html').end('<html>');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const names = [`${OLD}-light.webp`, `${OLD}-dark.webp`, `${OLD}-share.jpg`];
  t.after(() => {
    server.close();
    for (const name of names) fs.rmSync(path.join(COVERS_DIR, name), { force: true });
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const share = (key: string) => ({ ...request('same', key), kind: 'share' as const });
  assert.equal(
    await fetchPublished([request('same', OLD), request('changed'), share(OLD), share(NEW)], url, quiet),
    2,
    'the card and the link that have not changed',
  );
  for (const name of names) assert.equal(fs.readFileSync(path.join(COVERS_DIR, name), 'utf8'), 'picture');
  assert.equal(fs.existsSync(path.join(COVERS_DIR, `${NEW}-share.jpg`)), false, 'not the page a host answers with');
  assert.equal(
    asked.some(address => address.includes(GONE)),
    false,
  );
});

test('a published studio that does not answer leaves cards to draw their pages', async () => {
  const said: string[] = [];
  assert.deepEqual(
    await lastCovers([request('shown')], 'http://127.0.0.1:1', { log() {}, warn: m => void said.push(m) }),
    {},
  );
  assert.equal(said.length, 1);
});

test('pictures are saved for everyone while more are taken, and trying stops once they are refused', async () => {
  const saved: string[][] = [];
  const saving = savingAsTaken(quiet, async names => saved.push(names) > 0);
  for (let n = 0; n < 60; n++) saving.add(`${n}`);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved.flat().length, 48, 'before the last is taken');
  assert.equal(await saving.done(), true);
  assert.equal(saved.flat().length, 60);

  let tries = 0;
  const refused = savingAsTaken(quiet, async () => (tries++, false));
  for (let n = 0; n < 60; n++) refused.add(`${n}`);
  assert.equal(await refused.done(), false);
  assert.equal(tries, 1);
});

test('pictures taken after a build are added to it, beside the ones it had', t => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-build-'));
  const names = ['light', 'dark'].map(theme => `${NEW}-${theme}.webp`);
  t.after(() => {
    fs.rmSync(out, { recursive: true, force: true });
    for (const name of names) fs.rmSync(path.join(COVERS_DIR, name), { force: true });
  });
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(COVERS_DIR, name), 'picture');
  const file = path.join(out, 'prototypes', 'manifest.json');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify({ prototypes: [], covers: {} }));
  publishCovers(out, { shown: NEW });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { prototypes: [], covers: { shown: NEW } });
  assert.deepEqual(fs.readdirSync(path.join(out, 'covers')).sort(), [...names].sort());
});

// Drawn in a real browser, where there is one.
const browser = await import('playwright')
  .then(({ chromium }) =>
    chromium
      .launch({ executablePath: process.env.CHROME_PATH || undefined })
      .catch(() => chromium.launch({ channel: 'chrome' })),
  )
  .then(b => b.close().then(() => true))
  .catch(() => false);

test('a document gives both colour modes from one load, a view one each, and each opens as if for the first time', {
  skip: !browser,
}, async t => {
  // A page that is black in dark mode, and red when it finds something an earlier page saved.
  let opened = 0;
  let downloads = 0;
  const server = http.createServer((req, res) => {
    if (req.url === '/app.js') {
      downloads++;
      return res
        .setHeader('content-type', 'text/javascript')
        .setHeader('cache-control', 'max-age=31536000, immutable')
        .end(
          `if (decodeURIComponent(location.search).includes('"dark":true')) document.documentElement.classList.add('dark');
           if (localStorage.seen) document.body.className = 'seen'; localStorage.seen = 1;
           document.documentElement.dataset.previewState = location.search.includes('broken') ? 'error' : 'ready';`,
        );
    }
    if (req.url!.startsWith('/index.html')) opened++;
    res.setHeader('content-type', 'text/html').end(
      `<style>body{margin:0;height:100vh;background:#fff}.dark body{background:#000}body.seen{background:red!important}</style>
       <body><script src="/app.js"></script>`,
    );
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const keys = ['d', 'e', 'f'].map(c => c.repeat(64));
  const file = (key: string, theme: string) => path.join(COVERS_DIR, `${key}-${theme}.webp`);
  t.after(() => {
    server.close();
    for (const key of keys) for (const theme of ['light', 'dark']) fs.rmSync(file(key, theme), { force: true });
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const [view, broken] = [request('view', keys[0]), request('broken', keys[1])];
  const document = { ...request('document', keys[2]), href: '/index.html?document', page: true as const };
  const { written, failed } = await captureCovers(url, [view, document, broken], quiet, { atOnce: 1 });
  assert.equal(written.length, 4);
  assert.deepEqual(failed, [broken]);
  assert.equal(opened, 4, 'two for the view, one for the document, and one for the view that fails');
  assert.equal(downloads, 1, 'the app is downloaded once');
  const { default: sharp } = await import('sharp');
  const colour = async (name: string) =>
    (await sharp(name).stats()).channels.slice(0, 3).map(c => Math.round(c.mean / 255));
  for (const { key } of [view, document]) {
    assert.deepEqual(await colour(file(key, 'light')), [1, 1, 1]);
    assert.deepEqual(await colour(file(key, 'dark')), [0, 0, 0]);
  }
  const none = await captureCovers(url, [view], quiet, { within: -1 });
  assert.deepEqual(none, { written: [], failed: [] }, 'one never started did not fail');
});

test('a view shown whole is pictured as tall as its page, and one that only fills its window as one screen', {
  skip: !browser,
}, async t => {
  // A page in a pane as wide as the window, with a part that grows with it; an app beside its own scrolling list; a page
  // that is always taller than its window; and one taller than a picture can be.
  const pages: Record<string, string> = {
    page: '<main style="height:100vh;overflow:auto"><div style="height:2000px"></div><div style="height:10vh"></div></main>',
    app: '<main style="height:100vh;width:300px;overflow:auto"><div style="height:2000px"></div></main>',
    grows: '<div style="height:150vh"></div>',
    long: '<div style="height:30000px"></div>',
  };
  const server = http.createServer((req, res) => {
    const name = Object.keys(pages).find(name => decodeURIComponent(req.url!).includes(`"/${name}"`))!;
    res
      .setHeader('content-type', 'text/html')
      .end(`<!doctype html><html data-preview-state="ready"><style>body{margin:0}</style><body>${pages[name]}`);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const wanted = Object.keys(pages).map((name, i) => ({
    ...request(name, String(i).repeat(64)),
    kind: 'embed' as const,
    whole: true,
  }));
  t.after(() => {
    server.close();
    for (const { key } of wanted)
      for (const end of ['light', 'lightsmall', 'dark', 'darksmall'])
        fs.rmSync(path.join(COVERS_DIR, `${key}-${end}.webp`), { force: true });
  });
  await captureCovers(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, wanted, quiet, { atOnce: 4 });
  const heights = pageHeights(wanted);
  assert.ok(Math.abs(heights['page@1440']! - 2222) <= 3, `${heights['page@1440']}`);
  assert.equal(heights['app@1440'], 900);
  assert.equal(heights['grows@1440'], 900);
  assert.equal(heights['long@1440'], 16_000);
});
