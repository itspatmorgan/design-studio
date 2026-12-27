// The cards shared links show (vite-social-metadata-plugin.js): the studio's own, and each item page's in its place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardTags, pageHtml, studioCard } from './vite-social-metadata-plugin.js';

test("a studio without its own card shows Design Studio's, and one with it shows its name and tagline", () => {
  assert.equal(studioCard({ name: 'Studio' }).siteName, 'Design Studio');
  const card = studioCard({
    name: 'Ours',
    tagline: 'Our prototypes',
    share: { image: 'images/ours.jpg', alt: 'Ours' },
  });
  assert.deepEqual(card, {
    siteName: 'Ours',
    title: 'Ours',
    description: 'Our prototypes',
    image: 'images/ours.jpg',
    alt: 'Ours',
  });
});

test("an item's page replaces the app's title, description and card, and keeps the rest", () => {
  const app = [
    '<html>',
    '  <head>',
    '    <title>Ours</title>',
    '    <meta name="description" content="Our prototypes" />',
    '    <script type="module" src="/assets/index.js"></script>',
    ...cardTags({ siteName: 'Ours', title: 'Ours', image: '/images/ours.jpg', alt: 'Ours' }).map(
      ([attribute, key, content]) => `    <meta ${attribute}="${key}" content="${content}">`,
    ),
    '  </head>',
    '</html>',
  ].join('\n');
  const page = pageHtml(app, {
    documentTitle: 'Street & sign — Ours',
    description: 'A street',
    tags: cardTags({
      siteName: 'Ours',
      title: 'Street & sign',
      description: 'A street',
      image: 'https://example.com/share/k-share.jpg',
      alt: 'The street',
    }),
  });
  assert.match(page, /<title>Street &amp; sign — Ours<\/title>/);
  assert.match(page, /<script type="module" src="\/assets\/index.js"><\/script>/);
  assert.equal(page.match(/og:title/g)?.length, 1);
  assert.match(page, /<meta property="og:title" content="Street &amp; sign">/);
  assert.match(page, /<meta property="og:image" content="https:\/\/example.com\/share\/k-share.jpg">/);
  assert.match(page, /<meta property="og:image:type" content="image\/jpeg">/);
  assert.equal(page.match(/name="description"/g)?.length, 1);
  assert.doesNotMatch(page, /Our prototypes/);
});
