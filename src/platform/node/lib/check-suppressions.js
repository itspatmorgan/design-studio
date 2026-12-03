import fs from 'node:fs';
import path from 'node:path';

// Directives that hide a type or lint problem instead of fixing it. Prototype code is
// written in the studio, so the checks it fails are fixed there; systems may carry
// imported library source and keep their upstream comments.
const SUPPRESSION = /(?:\/\/|\/\*)\s*(@ts-(?:ignore|nocheck|expect-error)|eslint-disable[\w-]*|biome-ignore[\w/-]*)/;

export function suppressionProblems(root, files) {
  const problems = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      const match = SUPPRESSION.exec(line);
      if (match)
        problems.push(
          `${path.relative(root, file).split(path.sep).join('/')}:${index + 1}: ${match[1]} hides a reported problem. Remove it and fix what the check reports.`,
        );
    });
  }
  return problems;
}
