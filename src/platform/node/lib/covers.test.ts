// Cover keys: a picture is shown only while what it's drawn from is unchanged, so its key must change with what
// it draws and stay put otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { coverKey, embedRequests, pictureRequests } from './covers.ts';
import { pictureNames, readyCovers } from './cover-pictures.ts';
import { ENABLED_MODULES } from './modules.js';

const entry = () => ({
  id: 'demo',
  contributorKey: 'someone',
  studioId: 'aaaaaaaaaaaaaaaa',
  cover: 'bbbbbbbbbbbbbbbb',
  system: 'no-such-system',
  screens: [{ width: 1280 }],
  artifacts: [{ path: 'main.tsx', studioId: 'bbbbbbbbbbbbbbbb', fileType: 'view' }],
});

test('a cover key follows the files a cover is drawn from, and nothing else', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-covers-'));
  try {
    fs.writeFileSync(path.join(dir, 'main.tsx'), 'export default () => null;');
    const first = coverKey(['a'], [dir]);
    assert.match(first, /^[0-9a-f]{64}$/);
    assert.equal(coverKey(['a'], [dir]), first);
    assert.notEqual(coverKey(['b'], [dir]), first);
    fs.writeFileSync(path.join(dir, 'main.tsx'), 'export default () => <p />;');
    const edited = coverKey(['a'], [dir]);
    assert.notEqual(edited, first);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a file brings what it imports, and only what changes the picture changes the key', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-covers-'));
  const write = (name: string, source: string) => fs.writeFileSync(path.join(dir, name), source);
  const view = path.join(dir, 'main.tsx');
  try {
    write('main.tsx', "import { Card, type Size } from './parts';\nexport default () => <Card />;");
    write(
      'parts.ts',
      "export { Card, type Size } from './Card';\nexport { Chart } from './Chart';\nexport * from './more';",
    );
    write('Card.tsx', "import './card.css';\nexport type Size = number;\nexport const Card = () => <i />;");
    write('card.css', '.card { background: url("./dot.png") }');
    write('dot.png', 'one');
    write('Chart.tsx', 'export const Chart = () => <b />;');
    write('more.ts', 'export const more = 1;');
    let key = coverKey([], [view]);
    const changes = (name: string, source: string, expected: boolean, why: string) => {
      write(name, source);
      const next = coverKey([], [view]);
      assert.equal(next !== key, expected, why);
      key = next;
    };
    changes(
      'Card.tsx',
      "import './card.css';\n// Said again.\nexport type Size = 1 | 2;\nexport const Card = () => <i />;",
      false,
      'comments and types',
    );
    changes('Chart.tsx', 'export const Chart = () => <em />;', false, 'a part of the library it does not use');
    changes('more.ts', 'export const more = 2;', false, 'an export * it does not need');
    changes('beside.tsx', 'export const beside = 1;', false, 'a file beside it');
    changes(
      'card.css',
      '/* Dots. */\n.card {\n  background: url("./dot.png") }',
      false,
      'a comment and spacing in a stylesheet',
    );
    changes('Card.tsx', "import './card.css';\nexport const Card = () => <u />;", true, 'the part it uses');
    changes('dot.png', 'three', true, 'a picture its styles name');
    changes('main.tsx', "import { more } from './parts';\nexport default () => <i>{more}</i>;", true, 'its own source');
    changes('more.ts', 'export const more = 33;', true, 'a part that comes through export *');
    // One whose own contents are counted another way brings only its imports.
    const imports = coverKey([], [], [view]);
    write('main.tsx', "import { more } from './parts';\nexport default () => <b>{more}</b>;");
    assert.equal(coverKey([], [], [view]), imports);
    write('more.ts', 'export const more = 4444;');
    assert.notEqual(coverKey([], [], [view]), imports);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const canvasOff = !ENABLED_MODULES.some((m: { id: string }) => m.id === 'canvas') && 'Canvases is off in this studio';
test("each of a prototype's artifacts wants a picture, at its first screen, in a card's shape", {
  skip: canvasOff,
}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-covers-'));
  const canvas = { path: 'flow.excalidraw', studioId: 'cccccccccccccccc', fileType: 'canvas' };
  const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);
  try {
    write('main.tsx', 'export default () => null;');
    write('flow.excalidraw', '{"elements":[]}');
    const prototype = { ...entry(), artifacts: [...entry().artifacts, canvas] };
    const [view, page] = pictureRequests(prototype, dir);
    assert.ok(view && page);
    assert.equal(view.width, 1280);
    assert.equal(view.height, 800);
    assert.equal(view.href, '/prototypes/aaaaaaaaaaaaaaaa/artifacts/bbbbbbbbbbbbbbbb');
    assert.equal(view.page, undefined);
    // A canvas is pictured as its own page, and changes with the artifacts it names, not with the others.
    assert.equal(page.page, true);
    assert.equal(page.href, '/prototypes/aaaaaaaaaaaaaaaa/artifacts/cccccccccccccccc');
    const canvasKey = () => pictureRequests(prototype, dir)[1]!.key;
    write('main.tsx', 'export default () => <p />;');
    assert.equal(canvasKey(), page.key);
    write('flow.excalidraw', '{"elements":[{"link":"/prototypes/aaaaaaaaaaaaaaaa/artifacts/bbbbbbbbbbbbbbbb"}]}');
    const naming = canvasKey();
    write('main.tsx', 'export default () => <b />;');
    assert.notEqual(canvasKey(), naming);
    // An image it shows by path, replaced under the same name, changes it too.
    write('wall.webp', 'one');
    write('flow.excalidraw', '{"elements":[{"type":"image","fileId":"./wall.webp"}]}');
    const showing = canvasKey();
    write('wall.webp', 'another');
    assert.notEqual(canvasKey(), showing);
    // A view waits for its design system to be back, and anything else is pictured without it.
    assert.deepEqual(
      pictureRequests({ ...prototype, systemMissing: { label: 'Gone' } }, dir).map(r => r.target.artifact),
      ['flow.excalidraw'],
    );
    // No picture taken yet: the card draws its page.
    assert.deepEqual(readyCovers([view]), {});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('each view a canvas shows wants one picture for each page size it is shown at, with a small copy', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-covers-'));
  try {
    const shown = (id: string, height: number) => ({
      type: 'embeddable',
      link: `/prototypes/aaaaaaaaaaaaaaaa/artifacts/${id}`,
      width: 482,
      height,
      customData: { viewport: 1440 },
    });
    const view = 'bbbbbbbbbbbbbbbb';
    const elements = [
      shown(view, 338),
      shown(view, 338),
      shown(view, 638),
      // Taller than a picture can be, and a file that isn't here: both stay live or not found.
      shown(view, 9000),
      shown('dddddddddddddddd', 338),
      { ...shown(view, 700), customData: { viewport: 390, fit: 'page' } },
    ];
    fs.writeFileSync(path.join(dir, 'main.tsx'), 'export default () => null;');
    fs.writeFileSync(path.join(dir, 'board.excalidraw'), JSON.stringify({ elements }));
    const demo = entry();
    demo.artifacts.push({ path: 'board.excalidraw', studioId: 'cccccccccccccccc', fileType: 'canvas' });
    const requests = embedRequests(demo, dir);
    assert.deepEqual(
      requests.map(r => [r.kind, r.target.artifactId, r.width, r.height, r.whole]),
      [
        ['embed', view, 1440, 900, undefined],
        ['embed', view, 1440, 1800, undefined],
        ['embed', view, 390, 900, true],
      ],
    );
    assert.equal(new Set(requests.map(r => r.key)).size, 3);
    const { key } = requests[0]!;
    assert.deepEqual(
      pictureNames(requests[0]!),
      ['light', 'lightsmall', 'dark', 'darksmall'].map(end => `${key}-${end}.webp`),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the files of a folder that is one artifact are pictured by its module, besides the cover', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-covers-'));
  const file = (name: string, studioId: string) => ({ path: `hero/${name}.tsx`, studioId, fileType: 'view' });
  const artifacts = [file('v01', 'bbbbbbbbbbbbbbbb'), file('v02', 'cccccccccccccccc')];
  const folder = { path: 'hero', lead: 'cccccccccccccccc', label: 'Hero', description: '', standing: '', module: 'm' };
  try {
    fs.mkdirSync(path.join(dir, 'hero'));
    for (const a of artifacts) fs.writeFileSync(path.join(dir, a.path), 'export default () => null;');
    const prototype = { ...entry(), artifacts, folders: [folder] };
    const ids = (cover?: string) => pictureRequests({ ...prototype, cover }, dir).map(r => r.target.artifactId);
    assert.deepEqual(ids(), []);
    assert.deepEqual(ids('cccccccccccccccc'), ['cccccccccccccccc']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
