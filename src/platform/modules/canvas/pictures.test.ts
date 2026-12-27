import assert from 'node:assert/strict';
import test from 'node:test';
import { pictureFrom, picturesIn, pictureOf } from './pictures.ts';
import references from './references.ts';
import { stringifyScene } from './slim.ts';
import { run } from './tools.ts';
import type from './type.ts';

const wall = './images/wall.webp';
const image = (fileId: string) => ({ id: fileId, type: 'image', x: 0, y: 0, width: 10, height: 10, fileId });
const ctx = { base: '/prototypes/a', artifact: () => null, artifacts: () => [] };

test('an image is a picture only when it names a file in reach', () => {
  assert.equal(pictureOf(image(wall)), wall);
  assert.equal(pictureOf(image('../wall.jpg')), '../wall.jpg');
  for (const other of ['0a1b2c3d', 'https://example.com/a.png', '/a.png', './a.svg'])
    assert.equal(pictureOf(image(other)), null);
});

test('a picture is reached from wherever its canvas is', () => {
  assert.equal(pictureFrom('board.excalidraw', 'images/wall.webp'), './images/wall.webp');
  assert.equal(pictureFrom('lofi/deep/board.excalidraw', 'images/wall.webp'), '../../images/wall.webp');
  assert.equal(pictureFrom('images/board.excalidraw', 'images/wall.webp'), './wall.webp');
});

test('a saved canvas keeps pictures by path and drops pasted images', () => {
  const text = stringifyScene([image(wall), image('0a1b2c3d'), image(wall)]);
  assert.deepEqual(picturesIn(text), [wall]);
  assert.equal(JSON.parse(text).elements.length, 2);
  assert.deepEqual(JSON.parse(text).files, {});
});

test('the check accepts a picture by path and refuses a pasted image', () => {
  const check = (id: string) => type.check!({ source: JSON.stringify({ elements: [image(id)] }) } as never);
  assert.deepEqual(check(wall), []);
  assert.match(check('0a1b2c3d').join(), /isn't a file/);
});

test('create makes an image from a path, and describe names it', () => {
  const made = run([], 'create', { elements: [{ type: 'image', image: wall, width: 7000, height: 12 }] }, ctx as never);
  const described = run(made.elements, 'describe', {}, ctx as never).result as { elements: { image?: string }[] };
  assert.equal(described.elements[0]!.image, wall);
  assert.throws(
    () => run([], 'create', { elements: [{ type: 'image', image: 'wall.webp', width: 9, height: 9 }] }, ctx as never),
    /path/,
  );
});

test('moving a picture updates its path, and a copied canvas keeps its own', () => {
  const source = JSON.stringify({ elements: [image(wall)] });
  const [adapter] = references;
  const moved = adapter!.move(source, 'a.excalidraw', {
    appTarget: (value: string) => value,
    relativeTarget: (value: string) => value.replace('wall', 'front'),
  } as never);
  assert.deepEqual(picturesIn(moved), ['./images/front.webp']);
  assert.equal(adapter!.copy(source, 'a.excalidraw', { target: () => assert.fail('a picture is not a link') }), source);
});

test('a canvas moved out of a folder still names its pictures, whatever their names hold', async () => {
  const { repairText } = await import('../../node/lib/artifact-moves.js');
  const source = JSON.stringify({ elements: [image('../images/wall.webp'), image('../images/wall #2.webp')] });
  const before = new Map(['boards/a.excalidraw', 'images/wall.webp', 'images/wall #2.webp'].map(file => [file, file]));
  const moves = new Map([['boards/a.excalidraw', 'a.excalidraw']]);
  const moved = repairText(source, 'boards/a.excalidraw', 'a.excalidraw', before, moves, '/prototypes/a', references);
  assert.deepEqual(picturesIn(moved), ['./images/wall #2.webp', './images/wall.webp']);
});
