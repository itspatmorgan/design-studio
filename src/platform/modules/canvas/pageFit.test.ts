import assert from 'node:assert/strict';
import test from 'node:test';
import type { El } from './elements.ts';
import { fitPages, isRounding, settleView } from './pageFit.ts';

const view = (id: string, x: number, y: number, more: El = {}): El => ({
  id,
  type: 'embeddable',
  link: `/${id}`,
  x,
  y,
  width: 482,
  height: 338,
  customData: { viewport: 1440, fit: 'page' },
  ...more,
});
const box = (id: string, x: number, y: number, more: El = {}): El => ({
  id,
  type: 'rectangle',
  x,
  y,
  width: 100,
  height: 50,
  ...more,
});
const pages =
  (heights: Record<string, number>) =>
  (link: string): number | undefined =>
    heights[link.slice(1)];
const at = (scene: readonly El[], id: string) => scene.find(el => el.id === id)!;

test('a view shown whole is as tall as its page, and one with a height of its own is not touched', () => {
  const scene = [view('a', 0, 0), view('b', 600, 0, { customData: { viewport: 1440 } })];
  const next = fitPages(scene, pages({ a: 3000, b: 3000 }));
  assert.equal(at(next, 'a').height, 38 + 1000);
  assert.equal(at(next, 'b').height, 338);
  assert.equal(fitPages(next, pages({ a: 3000 })), next, 'nothing to do the second time');
  assert.equal(fitPages(scene, pages({})), scene, 'nor before the page is known');
  assert.equal(fitPages(scene, pages({ a: 904 })), scene, 'nor for a rounding difference');
});

test('what a taller view would cover moves down with everything below it, once for a whole row', () => {
  const scene = [
    view('a', 0, 0),
    view('b', 600, 0),
    box('under', 0, 378),
    box('row', 600, 378),
    box('beside', 1200, 0),
    box('far', 3000, 500),
  ];
  const next = fitPages(scene, pages({ a: 3000, b: 1800 }));
  assert.equal(at(next, 'under').y, 1038 + 40, 'the gap it had stays');
  assert.equal(at(next, 'row').y, at(next, 'under').y, 'the row stays a row');
  assert.equal(at(next, 'beside').y, 0);
  assert.equal(at(next, 'far').y, 500 + 700);
});

test('a page that got shorter leaves everything where it is', () => {
  const next = fitPages([view('a', 0, 0, { height: 1038 }), box('under', 0, 1078)], pages({ a: 1500 }));
  assert.equal(at(next, 'a').height, 538);
  assert.equal(at(next, 'under').y, 1078);
});

test('a section grows with the view in it, and moves the next section with what is in it', () => {
  const scene = [
    { id: 's1', type: 'frame', x: -60, y: -60, width: 602, height: 458 },
    view('a', 0, 0, { frameId: 's1' }),
    { id: 's2', type: 'frame', x: -60, y: 500, width: 602, height: 200 },
    box('in2', 0, 560, { frameId: 's2' }),
  ];
  const next = fitPages(scene, pages({ a: 3000 }));
  assert.equal(at(next, 's1').y + at(next, 's1').height, 1038 + 60);
  assert.ok(at(next, 's2').y >= 1098 + 80);
  assert.equal(at(next, 'in2').y - at(next, 's2').y, 60);
});

test('only a height someone changed makes a crop', () => {
  const was = { width: 482, height: 1038, page: 3000 };
  const whole = view('a', 0, 0, { height: 1038 });
  const crop = settleView({ ...whole, height: 600 }, was, 3000);
  assert.deepEqual([crop.height, crop.customData], [600, { viewport: 1440 }]);
  assert.equal(settleView(crop, was, 3000), crop, 'and it stays one');
  assert.equal(settleView({ ...crop, height: 1036 }, was, 3000).customData!.fit, 'page', 'until it is all shown again');
  const scaled = { ...whole, width: 722, height: 1560 };
  assert.equal(settleView(scaled, was, 3000), scaled, 'scaling is not cropping');
  const shorter = { ...whole, height: 338 };
  assert.equal(settleView(shorter, was, 900), shorter, 'nor is following a page that got shorter');
  assert.equal(settleView(whole, was, 900), whole, 'or that is about to');
});

test('what is left out within a pixel of the view is rounding, however small the view', () => {
  assert.equal(isRounding(view('a', 0, 0), 3), true);
  assert.equal(isRounding(view('a', 0, 0), 40), false);
  assert.equal(isRounding(view('a', 0, 0, { width: 1440 }), 3), false);
});
