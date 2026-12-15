import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outermost, range, shownOrder, type Row } from './selection.ts';

const tree: Row[] = [
  { path: 'overview.tsx', dir: false },
  {
    path: 'flows',
    dir: true,
    children: [
      { path: 'flows/sign-in.tsx', dir: false },
      { path: 'flows/sign-up.tsx', dir: false },
    ],
  },
  {
    path: 'closed',
    dir: true,
    children: [{ path: 'closed/hidden.tsx', dir: false }],
  },
  { path: 'settings.tsx', dir: false },
];
const order = shownOrder(tree, row => row.path !== 'closed');

test('the shown order skips the rows inside a closed folder', () => {
  assert.deepEqual(order, [
    'overview.tsx',
    'flows',
    'flows/sign-in.tsx',
    'flows/sign-up.tsx',
    'closed',
    'settings.tsx',
  ]);
});

test('Shift+click selects the shown rows between the anchor and the clicked row, either way', () => {
  assert.deepEqual(range(order, 'flows/sign-in.tsx', 'settings.tsx'), [
    'flows/sign-in.tsx',
    'flows/sign-up.tsx',
    'closed',
    'settings.tsx',
  ]);
  assert.deepEqual(range(order, 'settings.tsx', 'flows/sign-up.tsx'), ['flows/sign-up.tsx', 'closed', 'settings.tsx']);
  assert.deepEqual(range(order, 'overview.tsx', 'overview.tsx'), ['overview.tsx']);
});

test('without a shown anchor, Shift+click selects only the clicked row', () => {
  assert.deepEqual(range(order, null, 'flows'), ['flows']);
  assert.deepEqual(range(order, 'closed/hidden.tsx', 'flows'), ['flows']);
  assert.deepEqual(range(order, 'overview.tsx', 'closed/hidden.tsx'), []);
});

test('rows inside a selected folder move and delete with it', () => {
  assert.deepEqual(outermost(['overview.tsx', 'flows', 'flows/sign-in.tsx', 'flows-old/a.tsx']), [
    'overview.tsx',
    'flows',
    'flows-old/a.tsx',
  ]);
});
