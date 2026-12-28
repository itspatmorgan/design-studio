import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installStartup, startupFiles } from './vite-startup-plugin.js';

const chunk = (fileName, imports = [], facadeModuleId = null) => ({ type: 'chunk', fileName, imports, facadeModuleId });

test('a start’s files are its own and everything it imports, once each', () => {
  const bundle = {
    'app.js': chunk('app.js', ['ui.js', 'lib.js'], '/repo/src/platform/app/StudioRoot.tsx'),
    'ui.js': chunk('ui.js', ['lib.js', 'app.js']),
    'lib.js': chunk('lib.js'),
    'other.js': chunk('other.js'),
    'app.css': { type: 'asset', fileName: 'app.css' },
  };
  assert.deepEqual(startupFiles(bundle, 'platform/app/StudioRoot.tsx'), ['app.js', 'ui.js', 'lib.js']);
  assert.throws(() => startupFiles(bundle, 'platform/app/Gone.tsx'), /Gone/);
});

function linksFor(search) {
  const links = [];
  const document = {
    createElement: () => ({
      setAttribute(name, value) {
        this[name] = value;
      },
    }),
    head: { append: link => links.push(link.href) },
  };
  installStartup({ location: { search }, document }, '/studio/', ['app.js'], ['preview.js']);
  return links;
}

test('the app starts its code and what the studio holds, and a preview only its own code', () => {
  assert.deepEqual(linksFor(''), ['/studio/app.js', '/studio/prototypes/manifest.json']);
  assert.deepEqual(linksFor('?studio-preview=1'), ['/studio/preview.js']);
});
