// Which file a prototype's card shows (cover.ts). Run with `pnpm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCoverSetting, resolveCover } from './cover.ts';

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
