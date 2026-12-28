// Tests for stepped arrows: the way they take (route.ts), and the tools that draw and change them (tools.ts). Run: pnpm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { El } from './elements.ts';
import { SIDES, labelShare, pointAlong, sideHeld, steppedRoute } from './route.ts';
import { run, type Ctx } from './tools.ts';

const ctx: Ctx = { base: '/pat/demo', artifact: () => null };
const box = (x: number, y: number, width = 200, height = 120): El => ({ id: `${x},${y}`, x, y, width, height });
const square = (points: number[][]) =>
  points.slice(1).every(([x, y], i) => Math.abs(x - points[i][0]) < 0.01 || Math.abs(y - points[i][1]) < 0.01);
const through = (points: number[][], b: El) =>
  points
    .slice(1)
    .some(
      ([x, y], i) =>
        Math.max(x, points[i][0]) > b.x &&
        Math.min(x, points[i][0]) < b.x + b.width &&
        Math.max(y, points[i][1]) > b.y &&
        Math.min(y, points[i][1]) < b.y + b.height,
    );

test('a stepped arrow goes around both its elements, from any side to any side', () => {
  const from = box(0, 0);
  for (const to of [box(400, 0), box(400, 300), box(0, 300), box(-400, -300), box(260, 60), box(-400, 40)])
    for (const leave of SIDES)
      for (const arrive of SIDES) {
        const way = steppedRoute(from, to, [leave, arrive]);
        const which = `${leave} to ${arrive}, to ${to.id}`;
        assert.ok(square(way), `${which}: every stretch is level or upright`);
        assert.ok(!through(way, from) && !through(way, to), `${which}: it crosses neither`);
      }
});

const draw = (elements: El[], more: El = {}) => {
  const made = run(
    [],
    'create',
    { elements: [...elements, { type: 'arrow', from: '@a', to: '@b', route: 'stepped', ref: 'arrow', ...more }] },
    ctx,
  );
  const { refs } = made.result as { refs: Record<string, string> };
  const at = (scene: El[], name: string) => scene.find(el => el.id === refs[name])!;
  return { scene: made.elements, refs, at };
};
const rect = (ref: string, x: number, y: number) => ({ type: 'rectangle', ref, x, y });

test('sides are chosen from where the two are: facing in a row, one turn for a branch', () => {
  const sides = (x: number, y: number) => {
    const { scene, at } = draw([rect('a', 0, 0), rect('b', x, y)]);
    const arrow = at(scene, 'arrow');
    return [sideHeld(arrow.startBinding.fixedPoint), sideHeld(arrow.endBinding.fixedPoint), arrow.points.length];
  };
  assert.deepEqual(sides(400, 0), ['right', 'left', 2]);
  assert.deepEqual(sides(0, 400), ['bottom', 'top', 2]);
  assert.deepEqual(sides(400, 400), ['bottom', 'left', 3], 'a branch drops out of its step');
  assert.deepEqual(sides(400, -400), ['right', 'bottom', 3], 'and comes back up into the next');
});

test('a stepped arrow is held on its sides through a move, and its label stays off the corners', () => {
  const { scene, refs, at } = draw([rect('a', 0, 0), rect('b', 600, 0)], {
    fromSide: 'bottom',
    toSide: 'bottom',
    text: 'again',
  });
  const moved = run(scene, 'move', { id: refs.b, dy: 300 }, ctx).elements;
  const arrow = at(moved, 'arrow');
  assert.equal(arrow.elbowed, true);
  assert.equal(sideHeld(arrow.startBinding.fixedPoint), 'bottom');
  assert.equal(sideHeld(arrow.endBinding.fixedPoint), 'bottom');
  assert.ok(square(arrow.points));
  const label = moved.find(el => el.containerId === arrow.id)!;
  const [x, y] = pointAlong(arrow.points, label.labelPosition);
  assert.ok(Math.abs(label.x + label.width / 2 - arrow.x - x) < 0.01);
  assert.ok(Math.abs(label.y + label.height / 2 - arrow.y - y) < 0.01);
  assert.equal(
    labelShare([
      [0, 0],
      [0, 100],
      [300, 100],
    ]),
    0.625,
    'the middle of the longest stretch',
  );
});

test('update turns an arrow stepped and straight again, and describe says which', () => {
  const { scene, refs, at } = draw([rect('a', 0, 0), rect('b', 400, 400)], { route: 'straight', text: 'next' });
  assert.equal(at(scene, 'arrow').elbowed, false);
  const bent = run(scene, 'update', { id: refs.arrow, route: 'stepped' }, ctx).elements;
  assert.equal(at(bent, 'arrow').points.length, 3);
  const { elements } = run(bent, 'describe', { ids: [refs.arrow] }, ctx).result as { elements: El[] };
  assert.equal(elements[0].route, 'stepped');
  const back = run(bent, 'update', { id: refs.arrow, route: 'straight' }, ctx).elements;
  const arrow = at(back, 'arrow');
  assert.equal(arrow.elbowed, false);
  assert.equal(arrow.points.length, 2);
  assert.deepEqual(arrow.startBinding.fixedPoint, [0.5, 0.5]);
  assert.equal(back.find(el => el.containerId === arrow.id)!.labelPosition, null);
});

test('a stepped route says what it needs', () => {
  const arrow = (more: El) => () => run([], 'create', { type: 'arrow', ...more }, ctx);
  assert.throws(arrow({ dx: 100, route: 'stepped' }), /`from` and `to`/);
  assert.throws(arrow({ route: 'curvy' }), /"straight" or "stepped"/);
  assert.throws(() => draw([rect('a', 0, 0), rect('b', 400, 0)], { fromSide: 'middle' }), /fromSide must be one of/);
  assert.throws(
    () => draw([rect('a', 0, 0), rect('b', 400, 0)], { route: undefined, toSide: 'top' }),
    /add route: "stepped"/,
  );
});
