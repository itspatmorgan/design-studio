// Visuals' routes, run the way the dev server runs them (#studio/server), in a made-up studio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { callRoute } from '#studio/server';
import routes from './server.ts';
import build from './build.ts';

const ADA = { key: 'ada', id: 'a'.repeat(16), role: 'admin' as const };
const SAM = { key: 'sam', id: 's'.repeat(16), role: 'contributor' as const };
const KAI = { key: 'kai', id: 'k'.repeat(16), role: 'contributor' as const };

// A studio with one prototype, sam's Launch, as the platform makes one, and the routes as the dev server runs them.
const LAUNCH = 'p'.repeat(16);
function studio() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'visuals-routes-'));
  const dir = path.join(root, 'src/prototypes/sam/launch');
  fs.mkdirSync(path.join(root, 'contributors'));
  fs.writeFileSync(
    path.join(root, 'contributors/sam.json'),
    JSON.stringify({
      formatVersion: 1,
      studioId: SAM.id,
      name: 'Sam',
      github: '',
      email: '',
      preferences: { onboarding: { welcomeDismissed: false } },
    }),
  );
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'meta.json'),
    JSON.stringify({ formatVersion: 1, studioId: LAUNCH, ownerContributorId: SAM.id, title: 'Launch' }),
  );
  return {
    root,
    dir,
    read: (file: string) => fs.readFileSync(path.join(dir, file), 'utf8'),
    /** Writes a version of a visual, with its permanent ID and what it declares. */
    write: (file: string, id: string, visual: string) => {
      fs.mkdirSync(path.join(dir, path.dirname(file)), { recursive: true });
      fs.writeFileSync(
        path.join(dir, file),
        `/** @studio-id ${id} */\nexport const visual = defineVisual({ ${visual} });\n`,
      );
    },
    call: (asker: typeof ADA | typeof SAM, name: string, body: object, enabled?: string[]) =>
      callRoute(routes, name, {
        root,
        prototypes: true,
        asker,
        body: { item: LAUNCH, ...body },
        ...(enabled && { enabled }),
      }),
    /** The module's build of it, with the problems it reported. */
    build: (includes = true) => {
      const problems: string[] = [];
      const out = { log() {}, warn() {}, error: (m: unknown) => void problems.push(String(m)) };
      return { ...build.manifest!({ root, enabled: ['visuals'], includes: () => includes, out }), problems };
    },
  };
}

test('a visual in a prototype is its owner’s to make and pick, and the build reports it as one artifact', async () => {
  const { dir, call, build } = studio();
  // A prototype's own numbered views aren't visuals.
  fs.mkdirSync(path.join(dir, 'early'));
  fs.writeFileSync(
    path.join(dir, 'early/v01.tsx'),
    `/** @studio-id ${'e'.repeat(16)} */\nexport default () => null;\n`,
  );
  const make = { name: 'Hero', type: 'project-card', format: 'card' };
  assert.equal((await call(KAI, 'create-visual', make)).status, 403);
  const made = await call(SAM, 'create-visual', make);
  const { version } = made.body as { version: string };
  assert.deepEqual(made.body, { visual: 'src/prototypes/sam/launch/hero', version, path: 'hero/v01.tsx' });
  assert.equal((await call(SAM, 'record', { version, status: 'selected' })).status, 200);

  const built = build();
  assert.deepEqual(built.problems, []);
  assert.deepEqual(
    built.data.visuals.map(v => [v.id, v.prototype, v.prototypeStudioId]),
    [['sam/launch/hero', 'sam/launch', LAUNCH]],
  );
  assert.deepEqual(built.folders, {
    [LAUNCH]: [
      {
        path: 'hero',
        lead: version,
        label: 'Card · Hero',
        description: 'Project card · 800×450',
        standing: 'Picked v01 · 1 version',
      },
    ],
  });
  assert.equal(built.covers![0]!.prototype, LAUNCH);
});

test('a visual’s type is optional, and one the studio doesn’t have is refused', async () => {
  const { read, call } = studio();
  await call(SAM, 'create-visual', { name: 'Hero', type: 'project-card', format: 'card' });
  assert.match(read('hero/v01.tsx'), /defineVisual\(\{ format: 'card', type: 'project-card' \}\)/);
  assert.equal((await call(SAM, 'create-visual', { name: 'Sketch', type: null, format: 'slide' })).status, 200);
  assert.match(read('sketch/v01.tsx'), /defineVisual\(\{ format: 'slide' \}\)/);
  assert.equal((await call(SAM, 'create-visual', { name: 'Odd', type: 'poster', format: 'slide' })).status, 400);
  // Media's folder isn't a visual's, so the name gets a number.
  const media = await call(SAM, 'create-visual', { name: 'Hosted media', type: null, format: 'slide' });
  assert.equal((media.body as { path: string }).path, 'hosted-media-2/v01.tsx');
});

test('picking a version puts the visual’s previous pick back in the running', async () => {
  const { read, write, call } = studio();
  write('hero/v01.tsx', 'a'.repeat(16), "format: 'card', type: 'project-card', status: 'selected'");
  write('hero/v02.tsx', 'b'.repeat(16), "format: 'card', type: 'project-card'");
  assert.equal((await call(SAM, 'record', { version: 'b'.repeat(16), status: 'selected' })).status, 200);
  assert.doesNotMatch(read('hero/v01.tsx'), /status/);
  assert.match(read('hero/v02.tsx'), /status: 'selected'/);
});

test('a prototype left out of what’s being built takes its visuals with it', () => {
  const { write, build } = studio();
  write('hero/v01.tsx', 'a'.repeat(16), "format: 'card'");
  assert.equal(build().data.prototypes.length, 1);
  assert.equal(build(false).data.prototypes.length, 0);
});

test('the build names each version and gives its format, for embeds and canvases', () => {
  const { write, build } = studio();
  write('launch-post/v01.tsx', 'a'.repeat(16), "format: 'card', type: 'project-card'");
  assert.deepEqual(build().describes?.['a'.repeat(16)], {
    label: 'Launch Post · v01',
    size: { name: 'Card', width: 800, height: 450 },
  });
});

test('a version drawn at several formats lists them, and the build refuses one its visual type does not use', () => {
  const { write, build } = studio();
  const at = (also: string) => `format: 'cover', alsoAt: [${also}], type: 'article-cover'`;
  write('art/v01.tsx', 'c'.repeat(16), at("'social-portrait'"));
  const good = build();
  assert.deepEqual(good.problems, []);
  assert.deepEqual(good.data!.visuals[0]!.versions[0]!.formats, ['cover', 'social-portrait']);
  write('art/v02.tsx', 'd'.repeat(16), at("'slide', 'cover'"));
  const bad = build();
  assert.equal(bad.errors, 2);
  assert.match(bad.problems.join('\n'), /slide, which the article-cover type doesn/);
  assert.match(bad.problems.join('\n'), /names cover twice/);
});

test('a visual has at most one live version, and the build lists it beside the pick', () => {
  const { write, build } = studio();
  const art = "format: 'cover', type: 'article-cover'";
  write('art/v01.tsx', 'e'.repeat(16), `${art}, live: 'example.com'`);
  write('art/v02.tsx', 'f'.repeat(16), `${art}, status: 'selected'`);
  const good = build();
  assert.deepEqual(good.problems, []);
  const visual = good.data!.visuals[0]!;
  assert.equal(visual.live?.path, 'art/v01.tsx');
  assert.equal(visual.live?.live, 'example.com');
  assert.equal(visual.selected?.path, 'art/v02.tsx');
  write('art/v02.tsx', 'f'.repeat(16), `${art}, status: 'selected', live: 'example.com'`);
  const bad = build();
  assert.equal(bad.errors, 1);
  assert.match(bad.problems.join('\n'), /more than one live version \(v01\.tsx, v02\.tsx\)/);
});

test('exports draw only from a studio on this computer, and need something to draw', async () => {
  const { call } = studio();
  const version = 'v'.repeat(16);
  const valid = { versions: [version], type: 'webp', scales: [1], themes: ['light'], base: 'http://localhost:5173/' };
  const elsewhere = await call(SAM, 'download', { ...valid, base: 'https://studio.example.com/' });
  assert.equal(elsewhere.status, 400);
  assert.match(String((elsewhere.body as { error?: string }).error), /on your computer/);
  for (const odd of [
    { versions: [] },
    { versions: ['../../etc'] },
    { type: 'gif' },
    { scales: [3] },
    { scales: [] },
    { themes: ['sepia'] },
  ]) {
    const answer = await call(SAM, 'download', { ...valid, ...odd });
    assert.equal(answer.status, 400, JSON.stringify(odd));
  }
});

test('saving to the cloud needs Media: without it, save refuses before drawing anything', async () => {
  const { dir, call } = studio();
  // A version that doesn't exist: had the route drawn first, it would have failed on it instead.
  const request = {
    versions: ['v'.repeat(16)],
    type: 'png',
    scales: [1],
    themes: ['light'],
    base: 'http://localhost:5173/',
  };
  const answer = await call(SAM, 'save', request, ['visuals']);
  assert.equal(answer.status, 409);
  assert.match((answer.body as { error: string }).error, /needs Media on/);
  assert.deepEqual(fs.readdirSync(dir), ['meta.json']);
});

test('only a prototype’s owner saves exports to it or removes them', async () => {
  const { dir, read, call } = studio();
  const request = {
    versions: ['v'.repeat(16)],
    type: 'png',
    scales: [1],
    themes: ['light'],
    base: 'http://localhost:5173/',
  };
  assert.equal((await call(KAI, 'save', request)).status, 403);

  // A saved file and its record, as `save` leaves them.
  const saved = path.join(dir, 'hosted-media/exports');
  fs.mkdirSync(saved, { recursive: true });
  for (const file of ['hero-v01-800x450.png', 'hero-v01-800x450@2x.png'])
    fs.writeFileSync(path.join(saved, file), 'png');
  const entry = (file: string, scale: 1 | 2) => ({
    file,
    version: 'v'.repeat(16),
    format: 'card',
    type: 'png',
    scale,
    theme: 'light',
    bytes: 3,
    drawing: '0'.repeat(64),
    saved: '2026-12-06T12:00:00.000Z',
    by: SAM.id,
  });
  fs.writeFileSync(
    path.join(dir, 'exports.json'),
    JSON.stringify({
      formatVersion: 1,
      exports: [entry('hero-v01-800x450.png', 1), entry('hero-v01-800x450@2x.png', 2)],
    }),
  );
  // Any contributor downloads saved files, as one zip of them as saved; a name outside the folder, or a file this
  // computer doesn't have, is refused.
  const zipped = await call(KAI, 'download-saved', { files: ['hero-v01-800x450.png', 'hero-v01-800x450@2x.png'] });
  assert.equal(zipped.status, 200);
  assert.equal((zipped.body as { count: number }).count, 2);
  assert.equal(Buffer.from((zipped.body as { data: string }).data, 'base64').readUInt32LE(0), 0x04034b50);
  assert.equal((await call(KAI, 'download-saved', { files: ['../exports.json'] })).status, 400);
  assert.equal((await call(KAI, 'download-saved', { files: ['gone-v01-800x450.png'] })).status, 404);
  const remove = { files: ['hero-v01-800x450.png'] };
  assert.equal((await call(KAI, 'remove-saved', remove)).status, 403);
  assert.equal((await call(SAM, 'remove-saved', { ...remove, files: ['../meta.json'] })).status, 400);
  assert.equal((await call(SAM, 'remove-saved', remove)).status, 200);
  assert.deepEqual(fs.readdirSync(saved), ['hero-v01-800x450@2x.png']);
  assert.deepEqual(
    JSON.parse(read('exports.json')).exports.map((e: { file: string }) => e.file),
    ['hero-v01-800x450@2x.png'],
  );
  // Removing the last one takes the empty folder with it, which the navigation would otherwise show.
  await call(SAM, 'remove-saved', { files: ['hero-v01-800x450@2x.png'] });
  assert.equal(fs.existsSync(saved), false);
});
