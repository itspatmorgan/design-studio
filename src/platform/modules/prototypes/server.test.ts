// The front page's board (featured/featured.ts): its route, run the way the dev server runs it (callRoute), and what the
// manifest makes of its file, in a made-up studio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { callRoute } from '../../node/lib/module-routes.ts';
import { featuredItems } from './node/featured.ts';
import routes from './server.ts';

const ADA = { key: 'ada', id: 'a'.repeat(16), role: 'admin' as const };
const SAM = { key: 'sam', id: 's'.repeat(16), role: 'contributor' as const };
const LAUNCH = 'p'.repeat(16);
const OLD = 'q'.repeat(16);
const HOME = 'h'.repeat(16);
const HERO = 'e'.repeat(16);

function studio() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'featured-'));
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
  for (const [id, studioId, status] of [
    ['launch', LAUNCH],
    ['old', OLD, 'archived'],
  ]) {
    const dir = path.join(root, 'src/prototypes/sam', id!);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'meta.json'),
      JSON.stringify({ formatVersion: 1, studioId, ownerContributorId: SAM.id, title: id, status }),
    );
  }
  const file = path.join(root, 'src/prototypes/featured.json');
  return {
    root,
    list: () => JSON.parse(fs.readFileSync(file, 'utf8')).featured,
    write: (featured: object[]) => fs.writeFileSync(file, JSON.stringify({ formatVersion: 1, featured })),
    call: (asker: typeof ADA | typeof SAM, body: object) =>
      callRoute(routes, 'featured', {
        root,
        section: { folder: 'src/prototypes', owns: ['featured.json'] },
        asker,
        body,
      }),
  };
}

test('only Admins change what the front page features', async () => {
  const { list, call } = studio();
  assert.equal((await call(SAM, { op: 'add', prototype: LAUNCH })).status, 403);
  assert.equal((await call(ADA, { op: 'add', prototype: LAUNCH })).status, 200);
  assert.deepEqual(list(), [{ prototype: LAUNCH }]);
});

test('a prototype and one of its artifacts are entries of their own, moved, worded and taken off by ID', async () => {
  const { list, call } = studio();
  await call(ADA, { op: 'add', prototype: LAUNCH });
  await call(ADA, { op: 'add', prototype: LAUNCH });
  await call(ADA, { op: 'add', prototype: LAUNCH, artifact: HERO });
  assert.deepEqual(
    list(),
    [{ prototype: LAUNCH }, { prototype: LAUNCH, artifact: HERO }],
    'adding it again changes nothing',
  );
  assert.equal((await call(ADA, { op: 'move', id: HERO, by: -1 })).status, 200);
  assert.equal((await call(ADA, { op: 'edit', id: HERO, words: { title: 'Hello', links: null } })).status, 200);
  assert.deepEqual(list(), [{ prototype: LAUNCH, artifact: HERO, title: 'Hello' }, { prototype: LAUNCH }]);
  assert.equal((await call(ADA, { op: 'remove', id: LAUNCH })).status, 200);
  assert.deepEqual(list(), [{ prototype: LAUNCH, artifact: HERO, title: 'Hello' }]);
  assert.equal((await call(ADA, { op: 'move', id: HERO, by: 2 })).status, 400);
  assert.equal((await call(ADA, { op: 'remove', id: LAUNCH })).status, 404);
});

test('the board refuses an archived prototype, and one that isn’t here', async () => {
  const { call } = studio();
  assert.equal((await call(ADA, { op: 'add', prototype: OLD })).status, 400);
  assert.equal((await call(ADA, { op: 'add', prototype: 'z'.repeat(16) })).status, 404);
});

test('the manifest plays a prototype’s cover, or the artifact named, and leaves out archived and deleted work', () => {
  const { root, write } = studio();
  const warnings: string[] = [];
  const problems: string[] = [];
  const out = { warn: (m: string) => void warnings.push(m), error: (m: string) => void problems.push(m) };
  const view = (file: string, studioId: string) => ({ path: file, studioId, fileType: 'view' });
  const prototypes = [
    {
      studioId: LAUNCH,
      title: 'Launch',
      cover: HOME,
      screens: [{ width: 1440 }],
      artifacts: [view('home.tsx', HOME), view('hero.tsx', HERO)],
    },
    {
      studioId: OLD,
      title: 'Old',
      status: 'archived',
      cover: 'o'.repeat(16),
      screens: [],
      artifacts: [view('home.tsx', 'o'.repeat(16))],
    },
  ];
  const build = () =>
    featuredItems({
      root,
      prototypes,
      describes: { [HERO]: { size: { name: 'Card', width: 800, height: 450 } } },
      out,
    });

  write([{ prototype: LAUNCH }, { prototype: LAUNCH, artifact: HERO, title: 'The hero' }, { prototype: OLD }]);
  const { featured, errors } = build();
  assert.equal(errors, 0, problems.join('\n'));
  assert.deepEqual(
    featured.map(f => [f.id, f.artifact, f.size, f.title]),
    [
      [LAUNCH, HOME, { width: 1440, height: 900 }, 'Launch'],
      [HERO, HERO, { width: 800, height: 450 }, 'The hero'],
    ],
  );
  assert.match(warnings.join('\n'), /Old is archived/);

  write([{ prototype: 'z'.repeat(16) }, { prototype: LAUNCH, artifact: 'z'.repeat(16) }]);
  assert.equal(build().errors, 0, 'deleting work never fails the build');
  assert.equal(build().featured.length, 0);
  write([{ artifact: HERO }]);
  assert.equal(build().errors, 1);
});

test('a board file that can’t be read stops the build and is never written over', async () => {
  const { root, call } = studio();
  const file = path.join(root, 'src/prototypes/featured.json');
  fs.writeFileSync(file, '{ "featured": ');
  assert.equal((await call(ADA, { op: 'add', prototype: LAUNCH })).status, 400);
  assert.equal(fs.readFileSync(file, 'utf8'), '{ "featured": ');
  const out = { warn: () => undefined, error: () => undefined };
  assert.equal(featuredItems({ root, prototypes: [], describes: {}, out }).errors, 1);
});
