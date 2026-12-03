import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { suppressionProblems } from './check-suppressions.js';

test('prototype code may not hide type or lint problems', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-suppressions-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'view.tsx');
  fs.writeFileSync(
    file,
    [
      '// A comment about ts-ignore in prose is fine.',
      "const label = '@ts-ignore';",
      '// @ts-expect-error',
      'const a: number = "x";',
      '/* eslint-disable-next-line */',
      '// biome-ignore lint/style: reason',
    ].join('\n'),
  );
  const problems = suppressionProblems(root, [file]);
  assert.deepEqual(
    problems.map(problem => problem.split(' ')[0] + ' ' + problem.split(' ')[1]),
    ['view.tsx:3: @ts-expect-error', 'view.tsx:5: eslint-disable-next-line', 'view.tsx:6: biome-ignore'],
  );
});
