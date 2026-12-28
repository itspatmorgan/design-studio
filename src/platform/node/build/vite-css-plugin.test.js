// The fonts stay in a stylesheet of their own, so replacing the styles never makes the browser load them again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitFonts } from './vite-css-plugin.js';

const css = `@layer base { .a { color: red } @font-face { font-family: 'B'; src: url(b.woff2) } }
@font-face { font-family: 'A'; src: url(a.woff2) }
.b { font-family: 'A' }`;

test('the styles keep everything but the fonts, and the fonts nothing else', () => {
  const styles = splitFonts(css, 'styles');
  assert.doesNotMatch(styles, /@font-face/);
  assert.match(styles, /\.a \{ color: red \}[\s\S]*\.b \{ font-family: 'A' \}/);
  const fonts = splitFonts(css, 'fonts');
  assert.equal(fonts.match(/@font-face/g).length, 2);
  assert.doesNotMatch(fonts, /\.a|\.b|@layer/);
});
