import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { studioViteServer } from '../../node/lib/fixtures/vite-server.js';
const server = await studioViteServer();
after(() => server.close());
const { prototypeFileTreePolicy } = await server.ssrLoadModule('/platform/modules/prototypes/viewer/fileTreePolicy.ts');
const { systemFileTreePolicy } = await server.ssrLoadModule('/platform/modules/systems/content/fileTreePolicy.tsx');
test('owners preserve different creation and bundle policies through the shared tree', () => {
  const skills = systemFileTreePolicy({ id: 'product:skills' });
  const context = systemFileTreePolicy({ id: 'product:context' });
  const environment = { live: true, editable: true };
  assert.deepEqual(
    skills.newOptions('', environment).map((option: { target: string }) => option.target),
    ['skill'],
  );
  assert.deepEqual(
    skills.newOptions('review', environment).map((option: { target: string }) => option.target),
    ['file', 'folder'],
  );
  assert.ok(context.newOptions('', environment).some((option: { target: string }) => option.target === 'systems'));
  assert.ok(
    prototypeFileTreePolicy.newOptions('', environment).some((option: { target: string }) => option.target === 'view'),
  );
  // Each thing made with a dialog brings its own.
  assert.ok(skills.newOptions('', environment)[0].Dialog);
  assert.equal(prototypeFileTreePolicy.reorder, true);
  assert.equal(skills.reorder, false);
  const definition = { path: 'review/SKILL.md', dir: false };
  assert.equal(skills.fixed(definition), true);
  assert.equal(skills.movable({ path: 'review', dir: true }), false);
  assert.equal(skills.canMoveTo(definition, 'other'), false);
  const artifact = { path: definition.path, fileType: 'systems' };
  assert.equal(skills.bundleItem({ path: 'review', dir: true }, new Map([[definition.path, artifact]])), artifact);
});

test('a folder a module calls one artifact is one row by its own name, while that module is on', async () => {
  const { installModuleApps } = await server.ssrLoadModule('/platform/app/extensions.ts');
  const folders = [{ module: 'animations', path: 'launch/hero', lead: 'two', label: 'Animation · Hero' }];
  const context = { proto: { folders }, manifest: {} };
  const items = new Map([['launch/hero/02.tsx', { path: 'launch/hero/02.tsx', studioId: 'two', fileType: 'view' }]]);
  const { bundleItem, bundleRow, newOptions } = prototypeFileTreePolicy;
  const targets = (folder: string) =>
    newOptions(folder, { live: true, editable: true }).map((option: { target: string }) => option.target);
  // Its module is off: an ordinary folder.
  assert.equal(bundleItem({ path: 'launch/hero' }, items, context), undefined);
  const spec = { id: 'animations' };
  installModuleApps([
    { spec, app: { folderArtifact: { icon: 'mark', create: { label: 'New animation', Dialog: () => null } } } },
  ]);
  assert.equal(bundleItem({ path: 'launch/hero' }, items, context)?.studioId, 'two');
  assert.deepEqual(bundleRow({ path: 'launch/hero' }, context), { label: 'Animation · Hero', icon: 'mark' });
  assert.equal(bundleItem({ path: 'launch' }, items, context), undefined);
  assert.ok(targets('').includes('animations.folder'));
  assert.ok(!targets('launch').includes('animations.folder'));
  // Nothing else goes into it, where it would show nowhere.
  assert.equal(prototypeFileTreePolicy.canMoveTo({ path: 'notes.md', dir: false }, 'launch/hero', context), false);
  assert.equal(prototypeFileTreePolicy.canMoveTo({ path: 'notes.md', dir: false }, 'launch', context), true);
  // Each module's page has an address of its own.
  const page = (module: string, id: string) => ({ spec: { id: module }, app: { prototypePages: [{ id }] } });
  assert.throws(() => installModuleApps([page('one', 'files'), page('two', 'files')]), /already the one module's/);
  installModuleApps([]);
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const { getSystems, getSystem, defaultSystemKey, systemPath, systemKeyFromIdentity, ThemeScope } =
  await server.ssrLoadModule('/platform/api/systems.ts');
test('public system queries isolate registry state and apply the assigned supported theme', () => {
  const key = defaultSystemKey(),
    assigned = getSystem(key);
  assert.ok(assigned);
  assert.equal(systemKeyFromIdentity(assigned.studioId), key);
  assert.equal(systemPath(key), '/systems/' + assigned.studioId);
  assert.equal(getSystem('missing-fixture-system'), undefined);
  const old = assigned.label;
  assigned.label = 'Changed caller copy';
  assert.equal(getSystem(key).label, old);
  const systems = getSystems({ role: 'prototype', status: 'active' }) as Record<
    string,
    { role: string; status: string }
  >;
  assert.ok(
    Object.values(systems).every(
      (system: { role: string; status: string }) => system.role === 'prototype' && system.status === 'active',
    ),
  );
  const html = renderToStaticMarkup(createElement(ThemeScope, { themeClass: assigned.themeClass }, 'Theme proof'));
  assert.ok(html.includes(assigned.themeClass));
  assert.ok(html.includes('data-color-mode="' + (assigned.colorModes.includes('light') ? 'light' : 'dark') + '"'));
});
