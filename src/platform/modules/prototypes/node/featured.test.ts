// The front page's board (featured/featured.ts): changing its file, and what the manifest makes of it, in a made-up
// studio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeProfiles } from '../../../node/lib/fixtures/contributors.js';
import { writeFixtureConfig } from '../../../node/lib/fixtures/identities.js';
import { FeaturedError, changeFeaturedFile, featuredItems } from './featured.ts';

const SAM = 's'.repeat(16);
const LAUNCH = 'p'.repeat(16);
const OLD = 'q'.repeat(16);
const HOME = 'h'.repeat(16);
const HERO = 'e'.repeat(16);

function studio() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'featured-'));
  writeProfiles(root, { ada: { name: 'Ada' }, sam: { name: 'Sam', studioId: SAM } });
  writeFixtureConfig(root, {
    name: 'Launchpad',
    usage: 'team',
    admins: ['ada'],
    systems: ['kit'],
    systemMaintainers: { kit: [] },
    defaultSystem: 'kit',
    modules: {},
  });
  for (const [id, studioId, status] of [
    ['launch', LAUNCH],
    ['old', OLD, 'archived'],
  ]) {
    const dir = path.join(root, 'src/prototypes/sam', id!);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'meta.json'),
      JSON.stringify({ formatVersion: 1, studioId, ownerContributorId: SAM, title: id, status }),
    );
  }
  const file = path.join(root, 'src/prototypes/featured.json');
  return {
    root,
    list: () => JSON.parse(fs.readFileSync(file, 'utf8')).featured,
    write: (featured: object[]) => fs.writeFileSync(file, JSON.stringify({ formatVersion: 1, featured })),
    // The HTTP status a change gets: 200, or the refusal's.
    change: (me: string | null, body: object) => {
      try {
        changeFeaturedFile(root, me, body);
        return 200;
      } catch (error) {
        if (error instanceof FeaturedError) return error.status;
        throw error;
      }
    },
  };
}

test('only Admins change what the front page features', () => {
  const { list, change } = studio();
  assert.equal(change('sam', { op: 'add', prototype: LAUNCH }), 403);
  assert.equal(change(null, { op: 'add', prototype: LAUNCH }), 403);
  assert.equal(change('ada', { op: 'add', prototype: LAUNCH }), 200);
  assert.deepEqual(list(), [{ prototype: LAUNCH }]);
});

test('a prototype and one of its artifacts are entries of their own, moved, worded and taken off by ID', () => {
  const { list, change } = studio();
  change('ada', { op: 'add', prototype: LAUNCH });
  change('ada', { op: 'add', prototype: LAUNCH });
  change('ada', { op: 'add', prototype: LAUNCH, artifact: HERO });
  assert.deepEqual(
    list(),
    [{ prototype: LAUNCH }, { prototype: LAUNCH, artifact: HERO }],
    'adding it again changes nothing',
  );
  assert.equal(change('ada', { op: 'move', id: HERO, by: -1 }), 200);
  assert.equal(change('ada', { op: 'edit', id: HERO, words: { title: 'Hello', links: null } }), 200);
  assert.deepEqual(list(), [{ prototype: LAUNCH, artifact: HERO, title: 'Hello' }, { prototype: LAUNCH }]);
  assert.equal(change('ada', { op: 'remove', id: LAUNCH }), 200);
  assert.deepEqual(list(), [{ prototype: LAUNCH, artifact: HERO, title: 'Hello' }]);
  assert.equal(change('ada', { op: 'move', id: HERO, by: 2 }), 400);
  assert.equal(change('ada', { op: 'remove', id: LAUNCH }), 404);
});

test('the board refuses an archived prototype, and one that isn’t here', () => {
  const { change } = studio();
  assert.equal(change('ada', { op: 'add', prototype: OLD }), 400);
  assert.equal(change('ada', { op: 'add', prototype: 'z'.repeat(16) }), 404);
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
  const build = () => featuredItems({ root, prototypes, out });

  write([{ prototype: LAUNCH }, { prototype: LAUNCH, artifact: HERO, title: 'The hero' }, { prototype: OLD }]);
  const { featured, errors } = build();
  assert.equal(errors, 0, problems.join('\n'));
  assert.deepEqual(
    featured.map(f => [f.id, f.artifact, f.size, f.title]),
    [
      [LAUNCH, HOME, { width: 1440, height: 900 }, 'Launch'],
      [HERO, HERO, { width: 1440, height: 900 }, 'The hero'],
    ],
  );
  assert.match(warnings.join('\n'), /Old is archived/);

  write([{ prototype: 'z'.repeat(16) }, { prototype: LAUNCH, artifact: 'z'.repeat(16) }]);
  assert.equal(build().errors, 0, 'deleting work never fails the build');
  assert.equal(build().featured.length, 0);
  write([{ artifact: HERO }]);
  assert.equal(build().errors, 1);
});

test('a board file that can’t be read stops the build and is never written over', () => {
  const { root, change } = studio();
  const file = path.join(root, 'src/prototypes/featured.json');
  fs.writeFileSync(file, '{ "featured": ');
  assert.equal(change('ada', { op: 'add', prototype: LAUNCH }), 400);
  assert.equal(fs.readFileSync(file, 'utf8'), '{ "featured": ');
  const out = { warn: () => undefined, error: () => undefined };
  assert.equal(featuredItems({ root, prototypes: [], out }).errors, 1);
});
