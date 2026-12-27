import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import revisions, { digest, inputDigest, sourceInputs } from './vite-artifact-revisions-plugin.js';
import { PROTOTYPE_SYSTEMS } from '../../modules/systems/node/systems.js';
import { ROOT } from './files/paths.js';
/** The two transforms as Vite runs them, with one context per compile. */
function compilers(plugins = revisions(), compile = {}) {
  return plugins.map(
    plugin =>
      (...args) =>
        plugin.transform.handler.apply(compile, args),
  );
}
test('entry and transitive dependency edits independently change the input digest', () => {
  const directory = fs.mkdtempSync(path.join(ROOT, 'src', '.lifecycle-test-'));
  try {
    const entry = path.join(directory, 'screen.tsx'),
      helper = path.join(directory, '_helper.ts');
    fs.writeFileSync(entry, 'export default function Screen() {}');
    fs.writeFileSync(helper, 'export const value = 1;');
    const child = { file: helper, importedModules: new Set() };
    const parent = { file: entry, importedModules: new Set([child]) };
    child.importedModules.add(parent); // Cycles are normal and must terminate.
    const graph = { getModulesByFile: () => new Set([parent]) };
    const before = sourceInputs(graph, entry);
    assert.ok(before.some(([key]) => key.endsWith('_helper.ts')));
    assert.ok(before.some(([key]) => key === '/platform/app/styles.css'));
    for (const id of Object.keys(PROTOTYPE_SYSTEMS))
      assert.ok(before.some(([key]) => key === `/systems/${id}/styles/theme.css`));
    fs.writeFileSync(helper, 'export const value = 2;');
    const after = sourceInputs(graph, entry);
    assert.notEqual(inputDigest(before), inputDigest(after));
    assert.deepEqual(
      before.find(([key]) => key.endsWith('screen.tsx')),
      after.find(([key]) => key.endsWith('screen.tsx')),
    );
    const link = path.join(directory, '_link.ts');
    fs.symlinkSync(helper, link);
    child.file = link;
    assert.throws(() => sourceInputs(graph, entry), /unavailable/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
test('instrumentation records exact transform input without changing authored exports and stays out of production', () => {
  for (const plugin of revisions()) assert.equal(plugin.apply, 'serve');
  const [capture, record] = compilers();
  const file = path.join(ROOT, 'src', 'screen.tsx'),
    text = 'export default function Screen() { return null; }';
  capture(text, file);
  const result = record(text, file);
  assert.ok(result.code.startsWith(text));
  assert.ok(result.code.includes(digest(text)));
  const [captureRaw, recordRaw] = compilers();
  captureRaw(text, file + '?raw');
  assert.equal(recordRaw(text, file + '?raw'), null);
});
test('revision endpoint retains same-origin and existing path allowlists', () => {
  let middleware;
  revisions()[1].configureServer({
    middlewares: {
      use: (_path, handle) => {
        middleware = handle;
      },
    },
  });
  const run = request => {
    const result = {
      statusCode: 0,
      setHeader() {},
      end(body) {
        this.body = JSON.parse(body);
      },
    };
    middleware(request, result);
    return result;
  };
  assert.equal(run({ method: 'GET', headers: {}, url: '/' }).statusCode, 403);
  assert.equal(run({ method: 'POST', headers: { 'sec-fetch-site': 'same-origin' }, url: '/' }).statusCode, 403);
  assert.equal(
    run({
      method: 'GET',
      headers: { 'sec-fetch-site': 'same-origin' },
      url: '/?contributor=../escape&prototype=sample&path=screen.tsx',
    }).statusCode,
    404,
  );
});

test('relative CSS imports remain revision inputs even when Vite inlines them', () => {
  const directory = fs.mkdtempSync(path.join(ROOT, 'src', '.lifecycle-test-'));
  try {
    const entry = path.join(directory, 'screen.tsx'),
      css = path.join(directory, 'screen.css'),
      tokens = path.join(directory, 'tokens.css');
    fs.writeFileSync(entry, 'export default function Screen() {}');
    fs.writeFileSync(css, '@import url(./tokens.css);');
    fs.writeFileSync(tokens, ':root { --test-token: red; }');
    const graph = {
      getModulesByFile: () =>
        new Set([{ file: entry, importedModules: new Set([{ file: css, importedModules: new Set() }]) }]),
    };
    const before = sourceInputs(graph, entry);
    assert.ok(before.some(([key]) => key.endsWith('/tokens.css')));
    fs.writeFileSync(tokens, ':root { --test-token: blue; }');
    assert.notEqual(inputDigest(before), inputDigest(sourceInputs(graph, entry)));
    const [capture, record] = compilers();
    const source = fs.readFileSync(css, 'utf8');
    capture(source, css);
    assert.ok(record('compiled CSS', css).code.includes(digest(fs.readFileSync(tokens))));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
test('imported assets record their bytes on disk, matching the revision endpoint', () => {
  const directory = fs.mkdtempSync(path.join(ROOT, 'src', '.lifecycle-test-'));
  try {
    const entry = path.join(directory, 'screen.tsx'),
      image = path.join(directory, 'photo.png');
    fs.writeFileSync(entry, 'export default function Screen() {}');
    fs.writeFileSync(image, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const graph = {
      getModulesByFile: () =>
        new Set([{ file: entry, importedModules: new Set([{ file: image, importedModules: new Set() }]) }]),
    };
    const expected = sourceInputs(graph, entry).find(([key]) => key.endsWith('/photo.png'));
    const [capture, record] = compilers();
    const compiled = 'export default "/src/photo.png"';
    capture(compiled, image);
    const result = record(compiled, image);
    assert.ok(result.code.startsWith(compiled));
    assert.ok(result.code.includes(JSON.stringify([expected])));
    const [captureMissing, recordMissing] = compilers();
    captureMissing(compiled, path.join(directory, 'missing.png'));
    assert.equal(recordMissing(compiled, path.join(directory, 'missing.png')), null);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
test('an asset over 2 MB is verified by its size and time of change, while source that large is refused', () => {
  const directory = fs.mkdtempSync(path.join(ROOT, 'src', '.lifecycle-test-'));
  try {
    const entry = path.join(directory, 'screen.tsx'),
      sound = path.join(directory, 'street.m4a'),
      data = path.join(directory, 'data.json');
    fs.writeFileSync(entry, 'export default function Screen() {}');
    fs.writeFileSync(sound, Buffer.alloc(2 * 1024 * 1024 + 1));
    const importing = file => ({
      getModulesByFile: () =>
        new Set([{ file: entry, importedModules: new Set([{ file, importedModules: new Set() }]) }]),
    });
    const before = sourceInputs(importing(sound), entry);
    const expected = before.find(([key]) => key.endsWith('/street.m4a'));
    const [capture, record] = compilers();
    const compiled = 'export default "/src/street.m4a"';
    capture(compiled, sound);
    assert.ok(record(compiled, sound).code.includes(JSON.stringify([expected])));
    fs.utimesSync(sound, new Date(), new Date(Date.now() + 5000));
    assert.notEqual(inputDigest(before), inputDigest(sourceInputs(importing(sound), entry)));
    fs.writeFileSync(data, Buffer.alloc(2 * 1024 * 1024 + 1, ' '));
    assert.throws(() => sourceInputs(importing(data), entry), /too large/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
test('two overlapping compiles of one module each keep their own evidence', () => {
  const plugins = revisions();
  const [captureFirst, recordFirst] = compilers(plugins, {});
  const [captureSecond, recordSecond] = compilers(plugins, {});
  const file = path.join(ROOT, 'src', 'screen.tsx');
  captureFirst('first', file);
  captureSecond('second', file);
  const first = recordFirst('first', file);
  const second = recordSecond('second', file);
  assert.ok(first.code.includes(digest('first')) && !first.code.includes(digest('second')));
  assert.ok(second.code.includes(digest('second')) && !second.code.includes(digest('first')));
});
