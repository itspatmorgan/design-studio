import assert from 'node:assert/strict';
import test from 'node:test';
import { viewPage, viewsIn } from './viewPage.ts';

const link = '/prototypes/aaaaaaaaaaaaaaaa/artifacts/bbbbbbbbbbbbbbbb';
const view = { type: 'embeddable', link, width: 482, height: 338, customData: { viewport: 1440 } };

test("a view's page is its screen's width, and as tall as its frame shows under the title bar", () => {
  assert.deepEqual(viewPage(view), { width: 1440, height: 900 });
  assert.equal(viewPage({ ...view, customData: {} }), null, 'a document or diagram has no screen');
  assert.equal(viewPage({ ...view, height: 30 }), null, 'a frame with no room for the page');
});

test('a canvas shows its views, and nothing it no longer has', () => {
  const elements = [view, { ...view, isDeleted: true }, { ...view, link: null }, { type: 'text', text: 'Home' }];
  assert.deepEqual(viewsIn(JSON.stringify({ elements })), [{ reference: link, width: 1440, height: 900 }]);
  assert.deepEqual(viewsIn('not JSON'), []);
});
