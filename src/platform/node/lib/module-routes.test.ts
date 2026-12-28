import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { callRoute } from './module-routes.ts';
import { defineRoutes, objectInput, RouteError } from '../../core/modules/routes.ts';

const ADMIN = { key: 'ada', id: 'a'.repeat(16), role: 'admin' as const };
const MEMBER = { key: 'mo', id: 'm'.repeat(16), role: 'contributor' as const };
const NOBODY = { key: null, id: null, role: null };
const ITEM_ID = 'i'.repeat(16);

// A repository with a section (src/things) holding one item (alpha) that mo maintains.
function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-routes-'));
  const item = path.join(root, 'src', 'things', 'alpha');
  fs.mkdirSync(item, { recursive: true });
  fs.writeFileSync(path.join(item, 'meta.json'), JSON.stringify({ studioId: ITEM_ID, maintainers: ['mo'] }));
  return { root, section: { folder: 'src/things', owns: ['list.json'] } };
}

const routes = defineRoutes({
  write: {
    allow: 'contributor',
    input: (body: unknown) => {
      const input = objectInput(body);
      if (typeof input.file !== 'string') throw new RouteError('Name a file.');
      return { file: input.file, text: String(input.text ?? '') };
    },
    run: ({ input, content }) => {
      content!.write(input.file, input.text);
      return { ok: true };
    },
  },
  touch: {
    allow: 'item-editor',
    item: (input: { item: string }) => input.item,
    input: (body: unknown) => ({ item: String(objectInput(body).item) }),
    run: ({ item, content }) => {
      content!.update(`${item!.folder}/note.md`, text => `${text ?? ''}touched\n`);
      return { folder: item!.folder };
    },
  },
  feature: {
    allow: 'admin',
    input: (body: unknown) => body,
    run: ({ content }) => {
      content!.updateJson<{ items: string[] }>('list.json', list => ({ items: [...(list?.items ?? []), 'x'] }));
      return { ok: true };
    },
  },
  conflict: {
    allow: 'anyone',
    input: (body: unknown) => body,
    run: () => {
      throw new RouteError('This changed on disk.', 409, { code: 'changed' });
    },
  },
});

test('who may call a route is checked before its input and work', async () => {
  const { root, section } = repo();
  const call = (asker: typeof ADMIN | typeof MEMBER | typeof NOBODY, name: string, body: unknown) =>
    callRoute(routes, name, { root, section, asker, body });
  assert.equal((await call(NOBODY, 'write', { file: 'alpha/x.md' })).status, 403);
  assert.equal((await call(MEMBER, 'feature', {})).status, 403);
  assert.equal((await call(MEMBER, 'missing', {})).status, 404);
  const invalid = await call(MEMBER, 'write', {});
  assert.deepEqual(invalid, { status: 400, body: { error: 'Name a file.' } });
});

test('an item-editor route finds its item by permanent ID and checks its maintainers', async () => {
  const { root, section } = repo();
  const call = (asker: typeof ADMIN | typeof MEMBER, item: string) =>
    callRoute(routes, 'touch', { root, section, asker, body: { item } });
  assert.equal((await call(ADMIN, ITEM_ID)).status, 403);
  assert.equal((await call(MEMBER, 'z'.repeat(16))).status, 404);
  assert.deepEqual(await call(MEMBER, ITEM_ID), { status: 200, body: { folder: 'alpha' } });
  assert.equal(fs.readFileSync(path.join(root, 'src/things/alpha/note.md'), 'utf8'), 'touched\n');
});

test('files the module owns at the top of its section are the Admins’', async () => {
  const { root, section } = repo();
  assert.equal((await callRoute(routes, 'feature', { root, section, asker: ADMIN, body: {} })).status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'src/things/list.json'), 'utf8')), { items: ['x'] });
  const unowned = await callRoute(routes, 'write', { root, section, asker: ADMIN, body: { file: 'other.json' } });
  assert.equal(unowned.status, 403);
  const owned = await callRoute(routes, 'write', { root, section, asker: MEMBER, body: { file: 'list.json' } });
  assert.equal(owned.status, 403);
});

test('an item’s files are its maintainers’, and a new item starts with its meta.json naming its maintainer', async () => {
  const { root, section } = repo();
  const write = (asker: typeof ADMIN | typeof MEMBER, file: string, text = '') =>
    callRoute(routes, 'write', { root, section, asker, body: { file, text } });
  assert.equal((await write(ADMIN, 'alpha/x.md')).status, 403);
  assert.equal((await write(MEMBER, 'alpha/x.md', 'hi')).status, 200);
  assert.equal((await write(MEMBER, 'beta/x.md')).status, 400);
  assert.equal((await write(MEMBER, 'beta/meta.json', JSON.stringify({ maintainers: ['ada'] }))).status, 403);
  assert.equal((await write(MEMBER, 'beta/meta.json', JSON.stringify({ maintainers: ['mo'] }))).status, 200);
  assert.ok(fs.existsSync(path.join(root, 'src/things/beta/meta.json')));
});

test('a path can’t leave the section', async () => {
  const { root, section } = repo();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-outside-'));
  fs.symlinkSync(outside, path.join(root, 'src/things/alpha/link'));
  for (const file of ['../escape.md', 'alpha/../../escape.md', '/etc/passwd', 'alpha/link/x.md', 'alpha\\x.md']) {
    const answer = await callRoute(routes, 'write', { root, section, asker: MEMBER, body: { file, text: 'x' } });
    assert.ok(answer.status >= 400, file);
  }
  assert.deepEqual(fs.readdirSync(outside), []);
});

test('a RouteError answers with its status and its fields beside the sentence', async () => {
  const { root, section } = repo();
  assert.deepEqual(await callRoute(routes, 'conflict', { root, section, asker: NOBODY, body: null }), {
    status: 409,
    body: { code: 'changed', error: 'This changed on disk.' },
  });
});

test('an error from another copy of RouteError (a route loaded through Vite) keeps its status and fields', async () => {
  const { root, section } = repo();
  const elsewhere = defineRoutes({
    stale: {
      allow: 'anyone',
      input: (body: unknown) => body,
      run: () => {
        throw Object.assign(new Error('Reload before saving.'), { status: 409, detail: { code: 'changed' } });
      },
    },
  });
  assert.deepEqual(await callRoute(elsewhere, 'stale', { root, section, asker: NOBODY, body: null }), {
    status: 409,
    body: { code: 'changed', error: 'Reload before saving.' },
  });
});

const inItem = defineRoutes({
  note: {
    allow: 'item-editor',
    item: (input: { item: string }) => input.item,
    input: (body: unknown) => objectInput(body) as { item: string; file: string },
    run: ({ input, item }) => {
      item!.files.write(input.file, 'noted');
      return { path: item!.path };
    },
  },
  read: {
    allow: 'contributor',
    item: (input: { item: string }) => input.item,
    input: (body: unknown) => objectInput(body) as { item: string },
    run: ({ item }) => {
      item!.files.write('sneaky.md', 'no');
      return {};
    },
  },
});

test('an item’s files are written by its maintainers, whatever the route allows, and never its meta.json', async () => {
  const { root, section } = repo();
  const call = (name: string, asker: typeof ADMIN | typeof MEMBER, body: object) =>
    callRoute(inItem, name, { root, section, asker, body: { item: ITEM_ID, ...body } });
  assert.deepEqual(await call('note', MEMBER, { file: 'a/note.md' }), {
    status: 200,
    body: { path: 'src/things/alpha' },
  });
  assert.equal(fs.readFileSync(path.join(root, 'src/things/alpha/a/note.md'), 'utf8'), 'noted');
  // Without item-editor the route runs, but the item's files still refuse a write.
  assert.equal((await call('read', ADMIN, {})).status, 403);
  assert.equal(fs.existsSync(path.join(root, 'src/things/alpha/sneaky.md')), false);
  for (const file of ['meta.json', 'Meta.JSON', '../beta/meta.json', '/etc/x', 'a/../../b'])
    assert.notEqual((await call('note', MEMBER, { file })).status, 200, file);
});

test('a route that names an item needs a section, and one that allows something unknown is refused', async () => {
  const { root, section } = repo();
  const body = { item: ITEM_ID, file: 'a.md' };
  assert.equal((await callRoute(inItem, 'note', { root, asker: MEMBER, body })).status, 500);
  const stale = { note: { ...inItem.note, allow: 'item-maintainer' } } as unknown as typeof inItem;
  assert.equal((await callRoute(stale, 'note', { root, section, asker: MEMBER, body })).status, 500);
});
