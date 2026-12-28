---
title: "Publishing"
---

Hosting is optional. You can create prototypes locally and collaborate through Git before publishing a site.

Publish when people need a shared viewing URL. The studio maintainer chooses the host, access requirements, and release process.

To share one prototype without hosting, use **Download** in its **…** menu: it saves the prototype as one HTML file that opens from disk ([Download](../modules/prototypes/README.md#download)).

## What the build provides

Use the toolchain declared in `mise.toml` and `package.json`. Run `pnpm install --frozen-lockfile`, then `pnpm build`. This validates the manifest, module boundaries, types, and production compilation and writes a static site to `dist/`. Tests are separate: `pnpm test` runs ordinary regressions; `pnpm build:release` also runs disposable production fixtures. The site includes active prototypes, design-system pages, the system context, and the Manual when enabled.

Archived prototypes are excluded from the production build. Individual items cannot be archived. Archive content you want to keep locally without including it in the site.

| Local studio | Published site |
| --- | --- |
| Reads and changes repository files through the dev server. | Serves the files produced by the build. |
| Supports file creation and source editing within the permitted scope. | Does not offer repository file creation or source editing. |
| Shows local changes during development. | Changes when a new build is published. |
| Opens pages in `frame.local`, the rail beside them by default. | Opens pages in `frame.published`, immersive by default: the page alone, with a small floating bar ([Frames](../modules/prototypes/README.md#frames)). |

Interactive views still run in the browser. The published site does not provide a shared editing backend or an agent service.

## Choose a deployment process

The platform provides a portable static build. Configure a publishing workflow for the chosen host. Document repository-specific deployment configuration in its maintainer guidance. This project’s configuration is in [Releasing](maintainers/releasing.md#project-repository-publishing).

For a host that serves the app below a URL prefix, pass that prefix through `STUDIO_BASE_PATH`. The build normalizes its trailing slash; local commands use `/` by default. For example:

```sh
STUDIO_BASE_PATH=/my-studio/ pnpm build
STUDIO_BASE_PATH=/my-studio/ pnpm preview
```

Choose a host that can serve the static files in `dist/`. Your team configures how that host receives a build, who can access the site, and when updates are published.

Ask your agent to help configure the chosen host when you are ready. Supply the destination and access requirements. Keep credentials in the host's or CI service's secret settings.

## Cards' pictures

Cards in the gallery and on a prototype's Overview show pictures, and so do shared links and the views on a canvas. A card without one draws its whole page, which is slow in a studio of any size. Take the missing ones after the build and before the upload, on a machine with Chrome, which GitHub's runners have:

```sh
pnpm build
pnpm studio covers --deploy --into dist --last --within 480
```

The command serves the build on that machine, takes what's missing and adds it to `dist/`. It needs no hosting account.

- With `STUDIO_PUBLIC_URL` set, or `--published <address>`, it first fetches the pictures the published studio still has right, so each deploy takes only what changed. If the published studio needs a sign-in, the command can't read it: keep `node_modules/.cache/studio-covers/` between runs instead, such as with GitHub's cache action.
- With [Media](../modules/media/README.md#cards-pictures) on, it fetches the pictures anyone has taken already, and keeps the ones it takes for everyone. Give the job `id-token: write`, as for the build. A pull request's job can only fetch, and says so.
- `--within <seconds>` caps the wait. `--last` gives a card it didn't reach the picture the published studio showed last. Leave `--last` out for a pull request's preview, so nobody reviews an old picture.

It fails after adding what it has, so a workflow can publish anyway (`continue-on-error`).

## Hosted media

With [Media](../modules/media/README.md#publishing) on, the build downloads the studio's large files, so it needs access to the repository: a GitHub Actions job with `id-token: write`, or a `GITHUB_TOKEN` elsewhere. It stops when it can't get one, rather than publish without it. The site plays video and sound from Media's storage, so they work in Safari and at any size on whatever host you choose.

## Social link previews

The initial HTML includes Open Graph and Twitter large-image metadata. The studio's card is declared in `studio.config.json` as `share`: an image in `public/` (a PNG or JPEG at 1200 × 630) and its `alt`, shown with the studio's `name` and `tagline`. Without it, the card is Design Studio's own artwork, `public/images/design-studio-social.png`; asset variants and editable artwork are listed in the [Studio system README](../systems/studio/README.md#platform-brand-assets).

A link to a prototype or one of its artifacts shows that item's own title and picture instead: the build writes a page for each of those addresses as `<address>.html` beside the app (such as `dist/prototypes/<id>.html`), and pictures into `dist/share/`. A prototype's `meta.json` `share` picks the picture ([Share images](../modules/prototypes/README.md#share-images)). These pages need a host that serves `<address>.html` for `<address>`, as Cloudflare Workers static assets (by default), Netlify and GitHub Pages do; elsewhere, links fall back to the app and the studio's card.

Set `STUDIO_PUBLIC_URL` to the complete published studio root, including any path prefix, when building. This writes absolute image and page URLs for social crawlers. Match its path to `STUDIO_BASE_PATH`:

```sh
STUDIO_PUBLIC_URL=https://example.com/my-studio/ STUDIO_BASE_PATH=/my-studio/ pnpm build
```

Without `STUDIO_PUBLIC_URL`, image URLs use the local base path. This supports local previews but does not guarantee a card on external services. Public previews require the page and image to be accessible to the service's crawler. After publishing, verify the image URL and refresh the service's cached preview when updating the artwork.

## Make direct links work

The app uses browser-history URLs, such as `/prototypes/ccncfpcyaa1hvjts/artifacts/5b9z6sp9580ks01r`. Configure the host to serve `index.html` for app paths that do not identify an asset.

Test a direct prototype URL and reload it. Opening the front page alone does not verify routing.

The build also copies `index.html` to `404.html` for hosts such as GitHub Pages. This loads the app for missing paths, but the HTTP response remains a 404. Hosts with rewrite support can return `index.html` with a successful response instead.

The router also contains guidance for hash-based URLs when a host cannot provide these rewrites. This is a code change, not a studio configuration option.

## Serve updates reliably

Configure caching at the chosen host:

| Files | Cache policy |
| --- | --- |
| HTML, including the app fallback | Revalidate on use (`Cache-Control: no-cache`). |
| `prototypes/manifest.json` and `prototypes/artifacts/**` | Revalidate. These filenames are mutable; artifact query hashes do not make their stored files immutable. |
| Content-hashed files under `assets/` | Long-lived caching (`Cache-Control: public, max-age=31536000, immutable`). |
| Cards' pictures under `covers/` | Long-lived caching. Each is named by what it's drawn from, so one never changes, and an index someone comes back to shows its cards at once. |
| Other public files | Choose a policy for their actual update frequency. |

Publish complete output atomically when supported. Retain previous hashed assets during rollout when the host allows it. Do not return HTML for missing asset URLs; use the app fallback only for application routes. A host's single-page-app setting often does, and with the long-lived rule above a browser that asks during a rollout then keeps the page as that asset, and opens to a blank page from then on. Answer a missing asset with a 404 and `Cache-Control: no-store`.

The production page also starts the downloads it is certain to need, the app's code and its manifest or a preview's code, while it is still being read. A design system's styles download only on pages that show it.

The production page installs recovery before its entry module loads. A missing entry or lazy chunk can trigger one refresh with a cache-busting query while preserving the route, search, and hash. Retries are bounded for one minute, including when browser storage is unavailable. Offline failures do not trigger automatic refresh. Before refreshing, it fetches afresh any asset the browser is holding as an HTML page. When a retry is not due and the app never started, the page says it could not load instead of staying blank. Recovery helps with replaced assets but does not repair a missing upload or incorrect base path. Hosts with a Content Security Policy must allow the generated inline bootstrap, for example through its hash.

## Verify the viewing link

Run `pnpm build:inspect` after building. It verifies all asset references recorded in Vite's manifest and reports the static JavaScript/CSS dependency closure for the entry page. It excludes lazy feature downloads, HTML, data, images and fonts; gzip figures assume compression at the host. It is a build diagnostic, not a network timing measurement or a fixed budget for customized studios.

Preview the output, then verify the actual published URL: open Home, open a prototype directly and reload, open a Manual or system page when available, and open any canvas or diagram you intend to share. Check for missing assets and console errors. Repeat after updating an already-open viewing site. Provider queue, upload, CDN and cache behavior must be measured on that provider.

## Review the published content

Review what the build includes before uploading it. System context, prototype data, and bundled source may contain information you do not want to distribute.

The starter does not provide built-in sign-in or access control. Configure access at the hosting layer when your studio contains private work.

Run the development server in a trusted local environment. Its editing features are not intended to be exposed as a hosted service.
