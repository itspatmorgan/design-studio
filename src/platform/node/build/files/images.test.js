import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { imageExtension, saveImage } from './images.js';

const webp = (text = '') => Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.from(text)]);
const prototype = t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'studio-images-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const save = (dir, options) => saveImage(dir, { folder: 'images', name: 'wall.png', limitKB: 750, ...options });

test('an image is named by what it is, not by what it was called', t => {
  const dir = prototype(t);
  assert.equal(save(dir, { bytes: webp() }), 'images/wall.webp');
  assert.equal(save(dir, { bytes: webp('b'), name: 'Café at 10.03.PNG' }), 'images/cafe-at-10-03.webp');
  assert.equal(save(dir, { bytes: webp('c'), name: '../../.png' }), 'images/image.webp');
  assert.equal(imageExtension(Buffer.from('<svg xmlns="x"></svg>')), null);
  assert.throws(() => save(dir, { bytes: Buffer.from('<script>alert(1)</script>') }), /isn’t an image/);
});

test('an image is used again when it’s already there, and never replaced', t => {
  const dir = prototype(t);
  assert.equal(save(dir, { bytes: webp('one') }), 'images/wall.webp');
  assert.equal(save(dir, { bytes: webp('two') }), 'images/wall-2.webp');
  assert.equal(save(dir, { bytes: webp('two') }), 'images/wall-2.webp');
  assert.deepEqual(fs.readFileSync(path.join(dir, 'images/wall.webp')), webp('one'));
});

test('an image over the limit is refused, and says the limit', t => {
  const dir = prototype(t);
  assert.throws(() => save(dir, { bytes: webp('x'.repeat(2000)), limitKB: 1 }), /is 2 KB.*under 1 KB/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('an image never leaves the prototype through a linked folder', t => {
  const dir = prototype(t);
  const elsewhere = prototype(t);
  fs.symlinkSync(elsewhere, path.join(dir, 'images'));
  assert.throws(() => save(dir, { bytes: webp() }), /isn’t a folder in this prototype/);
  assert.deepEqual(fs.readdirSync(elsewhere), []);
});
