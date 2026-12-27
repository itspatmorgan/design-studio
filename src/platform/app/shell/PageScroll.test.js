import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';

// A page's own scroller that isn't a PageScroll starts below the floating bar, so its content is cut off under a band.
test('a page that scrolls by itself is a PageScroll', () => {
  const files = globSync(['src/platform/{app,modules}/**/*.tsx', 'src/modules/**/*.tsx']);
  assert.ok(files.length > 50);
  const own = [];
  for (const file of files) {
    for (const [tag] of readFileSync(file, 'utf8').matchAll(/<(?:main|div)\b[^>]*>/g)) {
      const scrolls = /overflow-(?:y-)?auto/.test(tag);
      if (scrolls && (/^<main/.test(tag) || tag.includes('data-doc-scroll')) && !tag.includes('data-full-bleed'))
        own.push(`${file}: ${tag}`);
    }
  }
  assert.deepEqual(own, []);
});
