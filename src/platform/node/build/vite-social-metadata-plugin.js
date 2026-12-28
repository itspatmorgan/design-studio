// Social crawlers read the initial HTML, without running the application, so what a shared link's card shows is decided
// here, at build time.
//
// - Every page carries the studio's card: studio.config.json `share` (its image in public/ and the image's alt, with the
//   studio's name and tagline), or Design Studio's own without one.
// - The build also writes a page for each prototype's addresses, /prototypes/<id> and each of its files' /…/artifacts/<id>,
//   as <address>.html beside the app (dist/prototypes/<id>.html), naming the prototype and its own picture
//   (src/platform/core/share.ts). It's the same app: a host that serves <address>.html for <address>, as Cloudflare,
//   Netlify and GitHub Pages do, gives a crawler the prototype's card and a person the prototype. A host that doesn't serves the app
//   fallback, with the studio's card, as before. Each system's page (/systems/<id>) is named the same way.
// - A picture of a view is taken like a cover and kept with them (src/platform/node/lib/covers.ts); the build copies the
//   ones its pages name into dist/share/. An item whose picture isn't taken yet shows the studio's card.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHARE_HEIGHT, SHARE_PATH, SHARE_WIDTH } from '../../core/share.ts';
import { readPersistedStudioConfig } from '../lib/persisted-studio-config.js';
import { COVERS_DIR, readyShares } from '../lib/cover-pictures.ts';
import { buildManifest } from './build-manifest.js';
import { SYSTEM_SOURCES, SYSTEM_SPECS } from '../../modules/systems/node/systems.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

// Design Studio's own card, for a studio that hasn't declared its own.
const DESIGN_STUDIO = {
  siteName: 'Design Studio',
  title: 'Design Studio — The open-source home for all your prototypes',
  description: 'An open-source prototype sandbox for designers and product managers who build with agents.',
  image: 'images/design-studio-social.png',
  alt: 'Design Studio. An open-source prototype sandbox for designers and product managers who build with agents. Beside it, a prototype of a feedback inbox open in the studio, with its views, documents and canvases listed.',
};

/** The studio's own card, from studio.config.json. */
export function studioCard(config) {
  if (!config.share) return DESIGN_STUDIO;
  return {
    siteName: config.name,
    title: config.name,
    description: config.tagline ?? '',
    image: config.share.image,
    alt: config.share.alt,
  };
}

const escape = value =>
  String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const imageType = file => (/\.png$/i.test(file) ? 'image/png' : 'image/jpeg');

/** The head tags a card is made of, as [attribute, key, content]. `image` is its address, `url` the page's, if known. */
export function cardTags({ siteName, title, description, image, imageFile, alt, url }) {
  return [
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', siteName],
    ['property', 'og:title', title],
    ...(description ? [['property', 'og:description', description]] : []),
    ...(url ? [['property', 'og:url', url]] : []),
    ['property', 'og:image', image],
    ['property', 'og:image:type', imageType(imageFile ?? image)],
    ['property', 'og:image:width', String(SHARE_WIDTH)],
    ['property', 'og:image:height', String(SHARE_HEIGHT)],
    ['property', 'og:image:alt', alt],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', title],
    ...(description ? [['name', 'twitter:description', description]] : []),
    ['name', 'twitter:image', image],
    ['name', 'twitter:image:alt', alt],
  ];
}

// A page's own head: its title, description and card, in place of the app's.
const CARD_TAG = /^[ \t]*<meta (?:property="og:|name="twitter:)[^>]*>\n/gm;
export function pageHtml(html, { documentTitle, description, tags }) {
  const head = [
    ...(description ? [`<meta name="description" content="${escape(description)}">`] : []),
    ...tags.map(([attribute, key, content]) => `<meta ${attribute}="${key}" content="${escape(content)}">`),
  ]
    .map(line => `    ${line}\n`)
    .join('');
  return html
    .replace(CARD_TAG, '')
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(documentTitle)}</title>`)
    .replace(/^[ \t]*<meta name="description"[^>]*>\n/m, '')
    .replace('</head>', `${head}  </head>`);
}

export default function socialMetadata({ publicUrl = process.env.STUDIO_PUBLIC_URL, root = ROOT } = {}) {
  let siteUrl;
  if (publicUrl) {
    const url = new URL(publicUrl);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('STUDIO_PUBLIC_URL must be an HTTP(S) site URL without credentials, a query, or a fragment.');
    }
    url.pathname = `${url.pathname.replace(/\/+$/, '')}/`;
    siteUrl = url;
  }
  const { config } = readPersistedStudioConfig(root);
  const card = studioCard(config);
  if (config.share && !fs.existsSync(path.join(root, 'public', config.share.image)))
    throw new Error(`studio.config.json share names public/${config.share.image}, which isn't there.`);
  let base = '/';
  let outDir = '';
  let failed = false;
  // A public file's address: absolute when the site's address is known, as crawlers need.
  const address = file => (siteUrl ? new URL(file, siteUrl).href : `${base}${file}`);
  const studioTags = () => cardTags({ ...card, image: address(card.image), ...(siteUrl && { url: siteUrl.href }) });

  return {
    name: 'studio-social-metadata',
    configResolved(resolved) {
      base = resolved.base;
      outDir = path.resolve(resolved.root, resolved.build.outDir);
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const tags = studioTags().map(([attribute, key, content]) => ({
          tag: 'meta',
          attrs: { [attribute]: key, content },
          injectTo: 'head',
        }));
        if (!config.share) return tags;
        return {
          html: html
            .replace(/<title>[^<]*<\/title>/, `<title>${escape(config.name)}</title>`)
            .replace(
              /<meta name="description" content="[^"]*"\s*\/?>/,
              config.tagline ? `<meta name="description" content="${escape(config.tagline)}" />` : '',
            ),
          tags,
        };
      },
    },
    buildEnd(error) {
      failed = Boolean(error);
    },
    closeBundle() {
      // A download build is one file that opens from disk: it has no addresses to name.
      if (failed || process.env.STUDIO_DOWNLOAD || !fs.existsSync(path.join(outDir, 'index.html'))) return;
      const written = writeItemPages({ outDir, address, siteUrl, card, studioName: config.name });
      if (written.pages) console.log(`[share] ${written.pages} link pages, ${written.pictures} with their own picture`);
    },
  };
}

/** Writes the pages again for a build already made, with the pictures taken since. */
export function writeLinkPages(outDir) {
  const plugin = socialMetadata();
  plugin.configResolved({ root: ROOT, base: process.env.STUDIO_BASE_PATH || '/', build: { outDir } });
  plugin.closeBundle();
}

/** Writes each item's and system's pages into `outDir`, and copies the pictures they name into its share/ folder. */
function writeItemPages({ outDir, address, siteUrl, card, studioName }) {
  const { siteName } = card;
  const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
  const { manifest, coverRequests } = buildManifest({ write: false, quiet: true, deploy: true });
  const pictures = readyShares(coverRequests);
  const shareDir = path.join(outDir, SHARE_PATH);
  // A picture's file in share/, copied there once.
  const copied = new Map();
  const publish = (from, name) => {
    if (!copied.has(name)) {
      fs.mkdirSync(shareDir, { recursive: true });
      fs.copyFileSync(from, path.join(shareDir, name));
      copied.set(name, `${SHARE_PATH}/${name}`);
    }
    return copied.get(name);
  };
  const pictureOf = item => {
    if (item.share && 'image' in item.share && item.share.file) {
      const from = path.join(ROOT, item.share.file);
      const data = fs.readFileSync(from);
      const hash = crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
      const name = `${hash}${path.extname(from).toLowerCase()}`;
      return { file: publish(from, name), alt: item.title };
    }
    const name = pictures[item.studioId];
    return name ? { file: publish(path.join(COVERS_DIR, name), name), alt: item.title } : null;
  };
  const write = (route, head) => {
    const file = path.join(outDir, `${route}.html`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, pageHtml(html, head));
  };
  let pages = 0;
  let own = 0;
  for (const item of manifest.prototypes) {
    if (!item.studioId) continue;
    const picture = pictureOf(item);
    if (picture) own++;
    const route = `prototypes/${item.studioId}`;
    const head = url => ({
      documentTitle: `${item.title} — ${studioName}`,
      description: card.description,
      tags: cardTags({
        siteName,
        title: item.title,
        description: card.description,
        image: address(picture?.file ?? card.image),
        imageFile: picture?.file ?? card.image,
        alt: picture?.alt ?? card.alt,
        ...(siteUrl && { url: new URL(url, siteUrl).href }),
      }),
    });
    write(route, head(route));
    pages++;
    for (const artifact of item.artifacts ?? []) {
      if (!artifact.studioId) continue;
      const at = `${route}/artifacts/${artifact.studioId}`;
      write(at, head(at));
      pages++;
    }
  }
  // Systems are addressed by their permanent IDs (/systems/<id>); their pages carry the studio's card under their name.
  for (const key of Object.keys(SYSTEM_SOURCES)) {
    const system = SYSTEM_SPECS[key];
    if (!system?.studioId) continue;
    const route = `systems/${system.studioId}`;
    write(route, {
      documentTitle: `${system.label} — ${studioName}`,
      description: card.description,
      tags: cardTags({
        siteName,
        title: system.label,
        description: card.description,
        image: address(card.image),
        alt: card.alt,
        ...(siteUrl && { url: new URL(route, siteUrl).href }),
      }),
    });
    pages++;
  }
  return { pages, pictures: own };
}
