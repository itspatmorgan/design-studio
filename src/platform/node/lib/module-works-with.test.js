// A module's worksWith and the modules its code asks about are held to each other. Run with `pnpm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { worksWithProblems } from './module-works-with.js';

function module(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'works-with-'));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, 'src/modules/gallery', name)), { recursive: true });
    fs.writeFileSync(path.join(root, 'src/modules/gallery', name), text);
  }
  return root;
}
const check = (root, worksWith) =>
  worksWithProblems({ id: 'gallery', dir: 'src/modules/gallery/', spec: { worksWith }, root });

test('a module that asks about another and declares it has no problems', () => {
  const root = module({
    'app.tsx': "export const canSave = () => isEnabled('media');",
    'node/export.ts': 'export const canSave = () => moduleEnabled("media");',
    'self.ts': "isEnabled('gallery');",
  });
  assert.deepEqual(check(root, { media: 'Save to cloud.' }), []);
});

test('asking about a module it doesn’t declare is named, once per file', () => {
  const root = module({ 'app.tsx': "isEnabled('canvas'); isEnabled('canvas');" });
  assert.deepEqual(check(root, undefined), [
    'src/modules/gallery/app.tsx asks whether canvas is on. Add it to worksWith in src/modules/gallery/module.ts, with what it adds.',
  ]);
});

test('declaring a module nothing asks about is named', () => {
  assert.match(check(module({ 'app.tsx': '' }), { media: 'Save.' })[0], /worksWith names media, but nothing/);
});

test('a module asked about by a computed name is named, and tests are left out', () => {
  const root = module({ 'app.tsx': 'isEnabled(id);', 'app.test.ts': "isEnabled('media');" });
  assert.deepEqual(check(root, undefined), [
    "src/modules/gallery/app.tsx: name the module by its ID, like isEnabled('media'), so its worksWith can be checked.",
  ]);
});
