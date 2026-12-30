// What an export draws, what it names the files, how it encodes them, and how saved exports are recorded, without a
// browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { chooseVersions, fileName, planExport, type ExportSettings } from '../exportPlan.ts';
import { encode } from './export.ts';
import { withDeclared } from '../declaration.ts';
import { drawingHash } from './drawing.ts';
import { zip } from './zip.ts';
import { savedProblems, withSaved, withoutSaved, type SavedEntry } from '../saved.ts';
import type { Visual, VisualVersion, VisualsContribution } from '../visuals.ts';

const version = (id: string, n: number, status: VisualVersion['status'] = 'exploring'): VisualVersion => ({
  studioId: id.repeat(16),
  path: `card/v0${n}.tsx`,
  format: 'card',
  formats: ['card'],
  status,
});
const picked = version('b', 2, 'selected');
const card: Visual = {
  id: 'sam/launch/card',
  prototype: 'sam/launch',
  prototypeStudioId: 'p'.repeat(16),
  folder: 'card',
  type: 'project-card',
  versions: [version('a', 1), picked, version('d', 3)],
  selected: picked,
  live: null,
};
const scene: Visual = {
  ...card,
  id: 'sam/launch/scenes/hero',
  folder: 'scenes/hero',
  versions: [version('c', 1), version('e', 2)],
  selected: null,
  live: null,
};
const index: VisualsContribution = {
  prototypes: [
    { studioId: 'p'.repeat(16), id: 'sam/launch', title: 'Launch', visuals: [card.id, scene.id], saved: [] },
  ],
  visuals: [card, scene],
  types: [],
};
const webp = { type: 'webp', scale: 1, theme: 'light' } as const;

test('a prototype or visual draws the version its card shows: its pick, or its newest', () => {
  assert.deepEqual(
    chooseVersions(index, ['sam/launch']).map(c => c.version.studioId),
    [picked.studioId, 'e'.repeat(16)],
  );
  assert.equal(chooseVersions(index, ['p'.repeat(16)]).length, 2);
  assert.equal(chooseVersions(index, ['sam/launch', 'sam/launch/card']).length, 2, 'a version is drawn once');
});

test('a visual whose newest version was rejected shows the newest still in the running', () => {
  const lead = (...versions: VisualVersion[]) =>
    chooseVersions({ ...index, visuals: [{ ...scene, versions }] }, [scene.id])[0]!.version.studioId[0];
  assert.equal(lead(version('c', 1), version('e', 2), version('f', 3, 'rejected')), 'e');
  assert.equal(lead(version('c', 1, 'rejected'), version('e', 2, 'rejected')), 'e');
});

test('a version’s ID draws that version, picked or not', () => {
  const [chosen] = chooseVersions(index, ['c'.repeat(16)]);
  assert.equal(chosen!.visual.id, 'sam/launch/scenes/hero');
  assert.throws(() => chooseVersions(index, ['nothing']), /Nothing called/);
});

test('a file is named by its visual, its version, its size, theme, scale and type', () => {
  assert.equal(fileName(card, picked, webp), 'card-v02-800x450.webp');
  assert.equal(
    fileName(card, card.versions[0]!, { type: 'png', scale: 2, theme: 'dark' }),
    'card-v01-800x450-dark@2x.png',
  );
  assert.equal(fileName(scene, scene.versions[0]!, { ...webp, type: 'jpeg' }), 'scenes-hero-v01-800x450.jpg');
});

test('a plan has a file for each format, theme and scale of each chosen version', () => {
  const art = {
    ...picked,
    format: 'link-preview' as const,
    formats: ['link-preview' as const, 'social-portrait' as const],
  };
  const visual: Visual = { ...card, id: 'brand/art', folder: 'art', versions: [art], selected: art };
  const settings: ExportSettings = { type: 'webp', scales: [2], themes: ['light'] };
  assert.deepEqual(
    planExport({ ...index, visuals: [visual] }, ['brand/art'], settings).map(f => [f.name, f.width, f.height]),
    [
      ['art-v02-link-preview-1200x630@2x.webp', 2400, 1260],
      ['art-v02-social-portrait-1080x1350@2x.webp', 2160, 2700],
    ],
  );
  const both = planExport(index, ['sam/launch/card'], { type: 'png', scales: [1, 2], themes: ['light', 'dark'] });
  assert.deepEqual(
    both.map(f => f.name),
    ['card-v02-800x450.png', 'card-v02-800x450@2x.png', 'card-v02-800x450-dark.png', 'card-v02-800x450-dark@2x.png'],
  );
});

test('each type is encoded as itself, without metadata, and WebP is smaller than PNG', async () => {
  // A soft gradient with text-like edges, the kind of image a visual is.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><defs><linearGradient id="g"><stop offset="0" stop-color="#f4efe8"/><stop offset="1" stop-color="#c98a5a"/></linearGradient></defs><rect width="400" height="240" fill="url(#g)"/><rect x="40" y="40" width="200" height="16" fill="#1a1a1a"/></svg>`;
  const capture = await sharp(Buffer.from(svg))
    .withMetadata({ exif: { IFD0: { Copyright: 'x' } } })
    .png()
    .toBuffer();
  const sizes: Record<string, number> = {};
  for (const type of ['webp', 'jpeg', 'png'] as const) {
    const out = await encode(capture, type);
    const meta = await sharp(out).metadata();
    assert.equal(meta.format, type);
    assert.equal(meta.width, 400);
    assert.equal(meta.exif, undefined);
    sizes[type] = out.length;
  }
  assert.ok(sizes.webp! < sizes.png!, `WebP ${sizes.webp} should be smaller than PNG ${sizes.png}`);
});

test('a drawing’s fingerprint ignores where the version stands, what comes next and what it’s for', () => {
  const source = `export const visual = defineVisual({ format: 'card', type: 'project-card' });\nexport default () => null;\n`;
  const picked = source.replace(
    "type: 'project-card'",
    "type: 'project-card', status: 'selected', direction: 'Bigger'",
  );
  assert.equal(drawingHash(picked), drawingHash(source));
  assert.equal(drawingHash(source.replace('project-card', 'article-cover')), drawingHash(source));
  assert.equal(drawingHash(withDeclared(source, 'live', 'example.com/work')), drawingHash(source));
  assert.notEqual(drawingHash(source.replace('null', '<div />')), drawingHash(source));
});

test('the record replaces a file saved again, drops removed files, and says what is wrong', () => {
  const entry = (file: string, scale: 1 | 2 = 1): SavedEntry => ({
    file,
    version: 'b'.repeat(16),
    format: 'card',
    type: 'png',
    scale,
    theme: 'light',
    bytes: 1200,
    drawing: '0'.repeat(64),
    saved: '2026-12-06T12:00:00.000Z',
    by: null,
  });
  const first = withSaved(undefined, [entry('b.png'), entry('a.png')]);
  assert.deepEqual(
    first.exports.map(e => e.file),
    ['a.png', 'b.png'],
  );
  assert.equal(withSaved(first, [entry('a.png', 2)]).exports.find(e => e.file === 'a.png')!.scale, 2);
  assert.deepEqual(
    withoutSaved(first, ['a.png']).exports.map(e => e.file),
    ['b.png'],
  );
  assert.deepEqual(savedProblems(first), []);
  assert.equal(savedProblems({ formatVersion: 1, exports: [{ ...entry('a.png'), scale: 3 }] }).length, 1);
  assert.equal(savedProblems({ formatVersion: 1, exports: [{ ...entry('a.png'), type: 'gif' }] }).length, 1);
  assert.equal(savedProblems({ exports: [] }).length, 1);
});

test('a zip of files lists each one, stored as it is', () => {
  const file = zip([
    { name: 'a.png', data: Buffer.from('one') },
    { name: 'b.png', data: Buffer.from('two!') },
  ]);
  assert.equal(file.readUInt32LE(0), 0x04034b50);
  assert.equal(file.readUInt16LE(file.length - 22 + 10), 2, 'two entries in the central directory');
  assert.ok(file.includes(Buffer.from('two!')));
});
