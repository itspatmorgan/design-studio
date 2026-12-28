// What a shared link shows (share.ts): a picture of a view, an image in the item's folder, or the studio's card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isShareSetting, resolveShare } from './share.ts';

const artifacts = [
  { path: 'notes.md', fileType: 'document', studioId: 'aaaaaaaaaaaaaaaa' },
  { path: 'home.tsx', fileType: 'view', studioId: 'bbbbbbbbbbbbbbbb' },
  { path: 'detail.tsx', fileType: 'view', studioId: 'cccccccccccccccc' },
];
const coverOf = (type: string) => (type === 'view' ? 'preview' : undefined);

test('a missing or "auto" setting shows its cover, or its first view', () => {
  assert.deepEqual(resolveShare(undefined, artifacts, coverOf), { view: 'bbbbbbbbbbbbbbbb', auto: true });
  assert.deepEqual(resolveShare('auto', artifacts, coverOf, 'cccccccccccccccc'), {
    view: 'cccccccccccccccc',
    auto: true,
  });
  // A cover that isn't a view leaves the first view.
  assert.deepEqual(resolveShare('auto', artifacts, coverOf, 'aaaaaaaaaaaaaaaa'), {
    view: 'bbbbbbbbbbbbbbbb',
    auto: true,
  });
});

test('a picked view, an image, or none', () => {
  assert.deepEqual(resolveShare('cccccccccccccccc', artifacts, coverOf), { view: 'cccccccccccccccc' });
  assert.deepEqual(resolveShare('assets/share.jpg', artifacts, coverOf), { image: 'assets/share.jpg' });
  assert.equal(resolveShare(null, artifacts, coverOf), null);
  // A picked file that isn't a view falls back, and an item with no view shows the studio's card.
  assert.deepEqual(resolveShare('aaaaaaaaaaaaaaaa', artifacts, coverOf), { view: 'bbbbbbbbbbbbbbbb', auto: true });
  assert.equal(resolveShare('auto', [artifacts[0]!], coverOf), null);
});

test('an image stays inside its folder and is a PNG or JPEG', () => {
  for (const ok of ['auto', null, 'bbbbbbbbbbbbbbbb', 'share.png', 'assets/share.jpeg'])
    assert.ok(isShareSetting(ok), String(ok));
  for (const bad of [
    undefined,
    3,
    '',
    '/etc/share.png',
    '../share.png',
    'assets/../../x.jpg',
    'share.webp',
    'share.svg',
  ])
    assert.ok(!isShareSetting(bad), String(bad));
});
