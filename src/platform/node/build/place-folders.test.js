import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeFolders } from './build-manifest.js';

const artifacts = [
  { path: 'home.tsx', studioId: 'home' },
  { path: 'hero/01.tsx', studioId: 'one' },
  { path: 'hero/02.tsx', studioId: 'two' },
];
const folders = [{ module: 'animations', path: 'hero', lead: 'two', label: 'Hero', description: '', standing: '' }];

test('a prototype’s cover and share picture show a folder artifact by its lead, and leave its own views alone', () => {
  const entry = { artifacts, cover: 'one', share: { view: 'one', auto: true } };
  const placed = placeFolders(entry, folders);
  assert.equal(placed.cover, 'two');
  assert.deepEqual(placed.share, { view: 'two', auto: true });
  assert.equal(entry.cover, 'one', 'the entry kept between builds is unchanged');

  const own = placeFolders({ artifacts, cover: 'home', share: { view: 'home', auto: true } }, folders);
  assert.equal(own.cover, 'home');
  assert.deepEqual(own.share, { view: 'home', auto: true });
});

test('a prototype with no cover or an image for its links keeps them so', () => {
  const placed = placeFolders({ artifacts, share: { image: 'card.png' } }, folders);
  assert.equal('cover' in placed, false);
  assert.deepEqual(placed.share, { image: 'card.png' });
  assert.equal(placeFolders({ artifacts, share: null }, folders).share, null);
});
