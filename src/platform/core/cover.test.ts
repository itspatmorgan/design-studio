// Which file a prototype's card shows (cover.ts). Run with `pnpm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCoverSetting, resolveCover, nextWindow } from './cover.ts';

const files = [
  { studioId: 'aaaaaaaaaaaaaaaa', fileType: 'document' },
  { studioId: 'bbbbbbbbbbbbbbbb', fileType: 'view' },
  { studioId: 'cccccccccccccccc', fileType: 'view' },
  { fileType: 'view' },
];
// A view draws on the preview page; a document can't be a cover.
const coverOf = (type: string) => (type === 'view' ? 'preview' : undefined);

test('auto shows the first view in navigation order', () => {
  assert.equal(resolveCover('auto', files, coverOf), 'bbbbbbbbbbbbbbbb');
});

test('a picked view is shown', () => {
  assert.equal(resolveCover('cccccccccccccccc', files, coverOf), 'cccccccccccccccc');
});

test('a picked file that is gone or not a view falls back to auto', () => {
  assert.equal(resolveCover('dddddddddddddddd', files, coverOf), 'bbbbbbbbbbbbbbbb');
  assert.equal(resolveCover('aaaaaaaaaaaaaaaa', files, coverOf), 'bbbbbbbbbbbbbbbb');
});

test('null, a missing field, or no views show no cover', () => {
  assert.equal(resolveCover(null, files, coverOf), undefined);
  assert.equal(resolveCover(undefined, files, coverOf), undefined);
  assert.equal(resolveCover('auto', [files[0]], coverOf), undefined);
});

test('settings are "auto", a permanent ID, or null', () => {
  for (const ok of ['auto', 'bbbbbbbbbbbbbbbb', null]) assert.ok(isCoverSetting(ok));
  for (const bad of ['first', 'BBBBBBBBBBBBBBBB', 3, undefined, true]) assert.ok(!isCoverSetting(bad));
});

test('a page shown whole is looked at in taller windows until nothing is left out', () => {
  const at = { screen: 900, most: 16_000 };
  assert.deepEqual(nextWindow({ ...at, look: 1, height: 900, more: 2100 }), { height: 3000, done: false });
  assert.deepEqual(nextWindow({ ...at, look: 2, height: 3000, more: 0 }), { height: 3000, done: true });
  assert.deepEqual(
    nextWindow({ ...at, look: 5, height: 3400, more: 100 }),
    { height: 900, done: true },
    'one that grows with its window is one screen',
  );
  assert.deepEqual(
    nextWindow({ ...at, look: 1, height: 900, more: 20_000 }),
    { height: 16_000, done: true },
    'one too tall for a picture is shown from its top',
  );
});
