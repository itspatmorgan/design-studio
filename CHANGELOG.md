# Changelog

## Unreleased

## 0.10.1 (2026-12-30)

Fixes for Visuals, Media and saving, with updated packages.

- A visual's card, link and export no longer show a version you rejected while another is still in the running. Before, they showed the newest version, even a rejected one.
- A visual's list of versions shows a picture of each one that moves, and plays it while you point at it. Before, opening the page ran every version at once.
- Saving a canvas no longer makes the studio rebuild all its styles, and saving a note in a prototype's `_` folder no longer rebuilds its index.
- With Media on, two identical files in one `hosted-media` folder download together. Before, the download stopped with an error.
- With Media on, a build no longer fails with `ETIMEDOUT` when it is too busy to notice that the media host answered. Before, running it again was the only way through.
- Packages with known security problems move to fixed versions. None of the problems was found to affect a studio.

### Updating from 0.10.0

- Run `pnpm install`, since several packages move to newer versions.

## 0.10.0 (2026-12-28)

Canvases are better at showing how a prototype flows, and a published studio opens faster on a phone.

- Ask your agent for a user flow of a prototype. It clicks through the prototype first, then lays out the real views on a canvas, with the choices, the branches, and what happens when a step fails. The canvas shows only what it saw work.
- Agents can draw stepped arrows on a canvas, which turn corners, so a flow with branches is easy to follow. Moving a step keeps its arrows stepped. Straight is still the default.
- A canvas has a minimap. Turn it on beside the zoom level, and drag in it to move around. It starts off each time a canvas opens.
- Zoom on a canvas is a menu now: click the zoom level to zoom in or out, fit everything, or reset. Scrolling and the keyboard work as before. In a narrow window, the tools that don't fit are under **⋮**, where some used to be cut off.
- A published studio opens faster on a phone, because a page downloads only the design systems it shows. On a simulated slow phone, the first large picture on a studio with several systems arrived in about 6.3 seconds, down from about 8.3. Builds take a little longer, since each system's styles are now made separately.
- Dragging a shape keeps its arrows on its edge. Before, arrows an agent drew jumped to the middle of the shape, over their labels. Arrows already on your canvases keep the old behavior until they're joined again.
- Text no longer flashes in another font when you save a view.
- A diagram opens whole, at a readable size, and zooms out. Before, it always filled the page and couldn't go smaller. **Fit diagram** still fills the page.
- A new Mermaid flowchart on a canvas keeps the arrows it asks for, and curved ones no longer come out angular. With no setting, its arrows are curved, as Excalidraw draws them.

### Updating from 0.9.0

- Run `pnpm install`, since Excalidraw moves to a newer build, then `pnpm studio sync` to add the user flow skill.
- If you patch or extend Excalidraw in `pnpm-workspace.yaml`, move your changes to `0.18.0-6917251`. Its `packageExtensions` entries are no longer needed.
- In your own modules, draw a design system's content inside `ThemeScope` from `#studio/systems`, which waits for that system's styles. If a module puts a system's theme class on an element itself, call `loadSystemStyles` with that class first. Without it, the content has no styles in a published studio, though it looks right while you work.

## 0.9.0 (2026-12-27)

Design Studio makes your images now, and keeps your large files. Draw link previews, article covers and other visuals from your design system, and use video and sound in your work without filling up Git.

- Visuals makes images for your site, posts and articles from your design system. Choose **New visual** in a prototype, and your agent draws it in code at an exact size, with your real components. Compare versions side by side, pick one, and leave a direction for the next. Then export WebP, JPEG or PNG files, or save them to the cloud when Media is on. It comes with six kinds of visual, such as link previews and article covers, and you can add your own to your design system. The sample Echo website has one to look at. See [Visuals](src/platform/modules/visuals/README.md).
- Media keeps video, recordings and other large files out of Git, in storage your team owns. Put a file in a folder named `hosted-media` beside your work and use it as usual: it uploads by itself, teammates and builds download it by themselves, and whoever can open your repository can see it. Images dropped on a canvas go there too. A published site plays video and sound straight from that storage, so they work in Safari and at any size up to 100 MB, wherever the site is hosted. Pictures of your pages, which cards and canvases show, are kept there as well, so each is taken once for the whole team. Ask your agent to set up Media, or run `pnpm media setup`: it makes everything in your own Cloudflare account, free up to 10 GB, and gives you a link for each step only you can do. It's off until then, and nothing else changes for a studio without it. A team that must keep files elsewhere can [bring its own host](src/platform/modules/media/README.md#another-host), with `pnpm media test` to check it.
- Module authors: a module's local routes (`server.ts`) say who may call each one, check their input, and write only what the asker may change, with the platform holding them to the rules `pnpm check` and CI apply. An edit to a route takes effect without restarting the dev server, and `callRoute` from `#studio/server` runs one in a module's own tests. See [Module routes](src/platform/context/modules.md#module-routes). **Breaking:** `ModuleServer` and `ServerRoute` are gone (below).
- Module authors: every point where a module can add to Design Studio is listed in one place, with where it runs and how settled it is ([Extension points](src/platform/context/modules.md#extension-points)). A section can name the studio-wide files it keeps with `owns`, which only Admins change.
- Module authors: a module can add its own kind of artifact to prototypes, one that is a folder of files, such as an animation kept as its frames. It shows as one row in the navigation and one card on the Overview, and opens in the module's own page ([Folder artifacts](src/platform/context/modules.md#folder-artifacts)). A module can also add pages to a prototype's navigation, name a file and give it a fixed size for documents and canvases, and declare in `worksWith` what it adds while another module is on.
- A view can start from settings in a shared link: `useSearchParams` from `@module/prototypes` reads the address it was opened at.
- Duplicating a prototype keeps the cover and share picture you picked. Before, the copy went back to its first view.
- Names in the navigation and on cards keep small words small and contractions whole: `creation-and-output` reads **Creation and Output**.
- Two packages Design Studio installs, `nanoid` and `postcss-selector-parser`, move to versions with their security fixes.
- When Studio settings can't be saved, the reason shows beside **Save changes**. Before, it showed at the top of the page, out of sight.

### Updating from 0.8.0

- Add `"media": false` and `"visuals": true` to `modules` in `studio.config.json`, since every installed module is listed there. `pnpm media setup` turns Media on when you want it. Use `"visuals": false` to leave Visuals out.
- The `build` job in `.github/workflows/checks.yml` now has `id-token: write`, so builds can download hosted files. If a workflow of yours calls that one, give the job that calls it the same permission, or GitHub won't start it.
- In your own modules, declare the routes in `server.ts` with `defineRoutes` from `#studio/module`, in place of an object that `satisfies ModuleServer`. `{ me, body }` becomes `allow`, `input` and `run`: `asker.key` is `me`, `run` returns the body itself, and a refusal is `throw new RouteError(sentence, status)`. A route no longer returns the manifest; the dev server rebuilds it when a file changes. The type check names each file to change.
- If a module of yours has its own file tree policy with `creationTarget` and `CreationDialog`, put the dialog on the option that opens it instead: `newOptions` returns `{ target, label, icon, Dialog }`. The type check names these too.

## 0.8.0 (2026-12-27)

Design Studio opens on the work now. Home leads with your best prototypes, every prototype has an overview of what's in it, cards show pictures of the real thing, and a canvas stays smooth however many pages are on it.

<picture><source media="(prefers-color-scheme: dark)" srcset="https://github.com/itspatmorgan/design-studio/raw/v0.8.0/.github/images/home-dark.webp"><img alt="Home, with a search and featured prototypes under the studio’s mark" src="https://github.com/itspatmorgan/design-studio/raw/v0.8.0/.github/images/home-light.webp"></picture>

### Home, Overview and cards

- Home is one page for every studio: a greeting under the studio's mark in a grid of dots, a search that works in place, the places you can go, and the work itself as cards. Before, it was a narrow list of links.
- An Admin can lead Home with the best work. **Add to Featured** on a prototype's menu puts it on a board, live, and each tile opens for a closer look, with a title, summary and links you can edit there. A studio with nothing featured shows its newest prototypes in the same place, yours first.
- A prototype opens on its **Overview**: every view, document, canvas and diagram in it as a card, grouped by folder in navigation order. Before, it opened its first artifact. A link to one artifact still opens that artifact.
- Cards have pictures. The gallery shows each prototype's cover, its first view or one you pick with **Use as cover** on a file's menu, the Overview shows every artifact, and the Systems page shows each system's own look. Studio takes the pictures itself while it runs and retakes one when what it shows changes. They need no hosting account and stay out of Git, and a card without one draws its file live. `pnpm studio covers` takes them all at once.
- A shared link shows the prototype's name and a picture of it, instead of the same artwork for every link. Pick another picture with `share` in its `meta.json`, and the studio's own card with `share` in `studio.config.json`.
- A downloaded prototype opens on its Overview and carries its pictures, its canvases' too.
- Names in the tagline can link, with `taglineLinks` in `studio.config.json`.

<picture><source media="(prefers-color-scheme: dark)" srcset="https://github.com/itspatmorgan/design-studio/raw/v0.8.0/.github/images/overview-dark.webp"><img alt="A prototype’s Overview: its views, documents and canvases as cards" src="https://github.com/itspatmorgan/design-studio/raw/v0.8.0/.github/images/overview-light.webp"></picture>

### Canvases

- A canvas full of long pages moves smoothly in every browser, and no longer gets stuck in Safari. Each view shows a sharp picture of its page, and the one you select runs live, on a phone too. Before, every page near the screen was a running page: in our test, with twelve long ones and no graphics card, a single step of a pan took Safari's engine about four seconds, and now takes about 0.04. Studio takes the pictures itself while it runs, the canvas you have open first, and a view it has none of yet is live until then.
- A view on a canvas is as tall as its page, from the moment you drop it, and follows the page as it changes, making room for itself. Before, each opened at one height, so long pages were cut off and short ones left a gap. Drag a corner to scale one, or its top or bottom edge to crop it. Views already on your canvases keep their size until you say (see Updating from 0.7.1, below).
- The pictures need Chrome, or the small browser that `pnpm studio covers --browser` gets. There is nothing else to install and no account to make. Without one a canvas still works, with its views live, and says why it may be slow.
- A canvas takes images. Paste or drop one, or press **9** to insert it, and crop it there, all with Excalidraw's own tools. Studio makes each image smaller and saves it as a file in the prototype's `images` folder, so the canvas file stays small, a view or a document can use the same image, and duplicates, downloads and the published studio carry it. Agents place one with the canvas tool's `image` type.
- The studio serves a canvas's fonts itself, so a canvas looks right offline and on a network that blocks font CDNs. Chinese, Japanese and Korean text on a canvas, and a downloaded prototype, still fetch theirs.
- On a canvas, pressing Delete right after dropping a file from the navigation removes what you placed, not the file you dragged. A canvas with an arrow running left or up opens fitted instead of off to one side.

### Finding your way

- Navigation can float. The page gets the whole window, with a small bar at the top left for Home, the places, the page's own navigation and search, and inside a prototype the bar shrinks to the logo while you look. The published site opens this way, and a local studio keeps the navigation docked beside the page. Anyone can switch on any page, with **Float navigation** and **Dock navigation**, and their browser remembers it. An Admin sets how each opens in **Studio settings → General**.
- Home is on the rail. On a phone, the places are one menu named after where you are, so the top bar stays the same however many modules are on.
- Search lists every place the navigation goes to, and finds things by the words you see. Before, a few letters could match a permanent ID nobody sees. Archived prototypes are left out, and the page you're on is marked.
- The navigation, menus, dialogs and a canvas's controls are drawn as one family, in light and dark. In dark mode a menu now stands off what it opens from. Interface authors: see [Surfaces](src/platform/systems/studio/context/surfaces.md).
- An open view takes the keyboard when the navigation floats, so its shortcuts work without a click first.
- Resizing the section navigation no longer sticks when you let go over a preview: the navigation follows the pointer across it and the drag ends on release.
- Page not found is a page of its own, with a link to Home, and the filter field in a prototype's navigation has even space around it.

### The look, the README and agents

- Design Studio has a new mark: a D in braille, with a cursor in the place the letter leaves empty. It's in the navigation, on Home, in the browser tab and in the sharing images. A studio with its own logo keeps it, except on Home, where the mark is drawn in dots ([how to change it](src/platform/systems/studio/README.md)).
- The picture for a link to a studio that hasn't declared its own card is new. It shows Design Studio at work, in place of an illustration.
- The README shows what Design Studio does now, with pictures in light and dark. They live in `.github/images/`, so they no longer add 440 KB to every published studio, and the public demo is replaced by a link to a studio in daily use.
- **Open in editor** finds Cursor under its new name, Grok Build. After that rename, a new install on a Mac wasn't found. The guides name Grok Build and Google Antigravity among the agents that work with a studio.

### Component pages

- Component pages can show a component's Storybook stories as its examples, so a team that already writes `Button.stories.tsx` doesn't write the same examples again. Turn it on with `stories: true` in the system's `system.ts`; a component's examples file still wins over its stories. Studio reads the standard story format (args, render functions, decorators, story names), leaves out stories tagged `!autodocs` or `!dev`, and doesn't run Storybook itself. Add-ons and your `.storybook/preview` setup don't run here, so a story that needs them fails on its own while the rest still show. **Breaking:** every system now declares `stories` (below).
- An example wider than its frame on a component page scrolls inside the frame, instead of making the whole page scroll sideways.

### Speed and fixes

- Opening a published studio while it deploys can no longer leave a browser on a blank page. On a host that answers for a missing file with the app's page, a browser could keep that page as one of the studio's own files for as long as its cache rule said, and reloading found it again. The studio now fetches such a file afresh before it reloads, so affected browsers repair themselves, and it says so when it can't load instead of staying blank. See [Serve updates reliably](src/platform/context/publishing.md#serve-updates-reliably) for the host setting that causes it.
- A document with many views opens faster. A view inside a document or on a canvas starts once it is within a screen of being seen, not all of them at once.
- A view that imports a file over 2 MB, such as a recording, no longer says "Preview inputs could not be verified" for good. Neither does one whose styles compile twice at once.
- A tall view in a prototype with no system scrolls.
- A view with a blurred backdrop, such as an open dialog, no longer looks garbled on a card drawn live.
- Code blocks in a light-only system stay readable when Studio is in dark mode. Highlighting now follows the nearest color mode, so a local light or dark scope gets matching syntax colors.
- Inline code in a document no longer shows a backtick on each side.

### For module authors and maintainers

- **Breaking:** `studio.config.json` declares `frame`. For module authors, `section.standalone`, `ModuleApp.places` and `ModuleApp.paletteOrder` are removed, and palette entries use `PaletteItem` from `#studio/ui`.
- `pnpm check` warns about a token class that names a token no theme declares, such as `bg-old-name` after a token is renamed or a prototype comes from another codebase. Such a class generates no CSS, so its color, border or shadow went missing without a word. The warning names the file and class, and the closest declared token when there is one ("Did you mean text-muted-foreground?"). It doesn't fail the check, since a prototype's own class names can look the same.
- `pnpm test` keeps its own Vite cache, so running it no longer breaks a dev server that is open, and it passes in a studio with modules of its own or with optional ones turned off.
- Security updates for dependencies: linkedom 0.18.15 and postcss-selector-parser 7.1.8. After updating, run `pnpm install`.
- A new module starts with an icon of its own, not Home's.
- GitHub Codespaces support is removed: it was slow to start and used up its free hours. To review a pull request with editing, check out its branch in your own studio. A team that relies on Codespaces can keep its `.devcontainer/` folder, and needs `server.allowedHosts` in `vite.config.ts` for the forwarded address.

### Updating from 0.7.1

Ask your agent to update your studio to Design Studio 0.8.0. It follows the [upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and these steps:

- Add `"frame": { "local": "studio", "published": "immersive" }` to `studio.config.json`. If you've changed your studio's tagline, Git reports a conflict there: keep your tagline and add `frame` below it. `pnpm check` asks for it until it's there. To keep the published site's navigation docked, use `"published": "studio"`.
- In your own modules, remove `standalone` from a section, and `places` and `paletteOrder` from `app.tsx`. Search lists a module's section by itself. Draw palette entries with `PaletteItem`, without dividers.
- Add `stories: false` to every `system.ts`, beside `docs`, or `stories: true` for a system whose components keep Storybook files you want on their pages. Until it's declared, `pnpm check` names the system.
- Add `"cover": "auto"` to the `meta.json` of each prototype that should show a picture in the gallery. Without it, a prototype has no cover. New prototypes come with it.
- A module's block on Home is now as wide as the page. In your own modules, show its items as cards there (`CollectionCard` in a `HomeSection`); a list of `ItemRow`s still works but looks sparse. Systems no longer has a block, since Home links to it.
- To publish with every picture ready, run `pnpm studio covers --deploy --into dist --last --within 240` after `pnpm build` in the publishing workflow ([Cards' pictures](src/platform/context/publishing.md#cards-pictures)). Without it, published cards draw their pages live.
- Canvases need no changes to get smooth. Each view's picture is taken the first time you open its canvas in a running studio. That needs Chrome, or run `pnpm studio covers --browser` once on a computer without it.
- Views already on a canvas keep the height they had, so a long page still looks cut off. Ask your agent to "show the views on my canvases whole". It leaves alone the ones you resized, unless you say otherwise, and moves what's below out of the way. Each person does this for their own canvases, or an Admin for everyone's.
- Published canvases are smooth once publishing takes pictures, as above. The first time takes longer, since each view on a canvas has one too: raise `--within` if the log says some are left. On a host with no browser, canvases stay as they were.
- If your studio's own README shows `public/images/design-studio-readme-share.jpg` or `design-studio-product-*.jpg`, point it at the pictures in `.github/images/`, or at your own.

## 0.7.1 (2026-12-21)

Security updates for dependencies. Nothing breaking.

- Security updates for dependencies: Vite 8.3.7 (fixes remote code execution on a dev server exposed to the network), semver 7.8.6, and newer patch releases of the packages that Vite, the shadcn CLI and TanStack Router bring in. After updating, run `pnpm install`.

### Updating from 0.7.0

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio), then run `pnpm install`. Only `package.json` and `pnpm-lock.yaml` change: `vite` moves to ^8.3.7 and `semver` to 7.8.6.

## 0.7.0 (2026-12-21)

DialKit 3, selecting several files in a prototype's navigation, and two fixes for a false "could not be verified" notice. Nothing breaking; DialKit's Save to code is now DialKit's own Save.

- Moving or renaming the open view no longer leaves "Preview inputs could not be verified" across the bottom of its preview until you reload.
- DialKit 3. The panel on a view is now DialKit's own, in Studio's light or dark mode and popover look, so it gets DialKit's improvements as they ship: version thumbnails, locking a dial, keyboard shortcuts, and **Copy**, a prompt with the values for your agent. **Save** replaces Studio's Save to code and writes through DialKit's helper on the dev server; it also follows configs kept in a constant or another file. Move the panel by closing it to its button and dragging that. Add, Remove, and Hide DialKit work as before. `motion` is no longer a dependency.
- Module authors: a module can add Vite plugins with a `vite.ts` beside its `module.ts`, loaded while it is on.
- A view that imports code with `import()` no longer shows "The latest preview could not be verified" 15 seconds after it opens when that code never runs. Studio now waits only for code the view has run, and still checks lazily loaded code once it loads. Thanks @rostislavpeska.
- In a prototype's navigation, Shift+click selects every row between the one you last clicked and the one you click, so you can drag them into a folder or reorder them together, or delete them in one step (Delete, or **Delete N items** in a row's menu). Before, Shift+click opened the artifact in a new window. ⌘ or Ctrl+click still opens it in a new tab, and Escape clears the selection. Thanks @maxmilneaus.

### Updating from 0.6.1

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings, then run `pnpm install`: `dialkit` moves to 3.0.0 and `motion` is removed. If your studio loads module Vite plugins its own way, keep one loader in `vite.config.ts`. A view's DialKit config needs no change.

## 0.6.1 (2026-12-05)

A patch for phones, following 0.6.0, and tighter agent guidance. Nothing breaking.

- On a phone, search (⌘K) is a sheet from the bottom of the screen that knows about the keyboard: its list scrolls clear of it, the page no longer moves or zooms when you type, and you swipe it down to close. Before, it opened as a small dialog the keyboard covered. Module and system authors: `CommandDrawer` is the Command component's phone form.
- Canvases open on phones without crashing the browser. On a touch or narrow screen, each preview shows its name and **Tap to load**; tapping one makes it live, and at most two stay live at once (fewer when they are tall pages). Before, a canvas of full-length pages could run Safari on iPhone out of memory and reload. Desktop is unchanged.
- Views in documents and on canvases stay transparent until they first draw, so they no longer flash white over a dark studio.
- `pnpm build` now catches a permanent identity that was replaced, moved between prototypes, or given a new owner before you commit, with the same rule CI already applies. In a team studio, `pnpm check` and `pnpm build` warn (never fail) about edits outside your contributor scope.
- Agent guidance is shorter: restated rules that checks now enforce were cut, `studio.config.json` settings are described in its schema (editors show them as you type), and links in platform skills show their repository paths. `pnpm check:links` keeps those skill links that way.

### Updating from 0.6.0

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings. Nothing else is required.

## 0.6.0 (2026-12-03)

- The published site is designed for phones. On a phone, the rail becomes a top bar and navigation opens as a full-screen sheet from its menu button. Picking something closes the sheet, and its rows are sized for a finger. A view whose system has no screen as narrow as the phone shows its layout at the system's narrowest screen, scaled to fit, rather than squeezed; views of systems with a phone screen stay live. A downloaded prototype gets the same menu on a phone. Desktop and tablet widths are unchanged.
- The search box on Prototypes and Systems has one fixed width instead of widening when you use it, so focusing or typing never moves the page's controls; on a phone it fills its line. Both pages have shorter descriptions.
- Studio follows your device's light or dark mode, and the toggle has left the navigation. To choose a mode, search (⌘K) for **Light mode**, **Dark mode**, or **Match device appearance**. A mode you picked before stays picked.

### Updating from 0.5.0

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings. Nothing else is required.

## 0.5.0 (2026-11-24)

- Views on canvases and in documents are laid out at the screen your design system is made for, instead of always at 1440 px desktop width. Each system declares its screen widths in `system.ts` (`screens`, the main one first), and each view on a canvas records the width it shows. Ask your agent to show a view at another screen, or the same view at Phone, Tablet and Desktop side by side, to review responsive layouts; it only adds them when you ask. **Breaking:** add `screens` to each system and a screen width to each view on your canvases (below).
- The examples are now one made-up product, Echo: **Echo app** (was Feedback Inbox) and **Echo website** (was Design Studio Marketing, with its landing versions replaced by one finished homepage and a light-hero alternative). The Product and Marketing systems share Echo's brand, cobalt with Geist and Geist Mono, the way a team's product and website would. If you kept the old examples, updating renames their folders; delete them if you don't use them. Product's `--radius-square` token is replaced by `--radius-sm` to `--radius-xl`; prototypes of your own on Product that use `rounded-square` switch to `rounded-md`.
- Your agent can rename and duplicate a prototype the way its **…** menu does: `pnpm studio rename` and `pnpm studio duplicate` repair links and give the copy fresh identities, with the menu's names and checks, instead of the agent moving folders by hand.

### Updating from 0.4.0

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings. Then:

- Add `screens` to every `system.ts` beside `colorModes`, the screen your designs are made for first: `screens: [{ name: 'Desktop', width: 1440 }]` keeps today's layout, and a system for a phone app declares its phone width first. Until it's declared, `pnpm check` names the system.
- Give every view on your canvases its screen: `pnpm build` names each canvas with views that don't say. Run the canvas `update` tool with `screen` and the view's current `width` and `height` for each, so the layout stays put; your agent can do this for all of them.
- If prototypes of your own on the Product system use `rounded-square` or `--radius-square`, switch them to `rounded-md` (`--radius-md`).

## 0.4.0 (2026-11-23)

- **Download** in a prototype's **…** menu (or `pnpm studio download <prototype folder>` for your agent) saves it as one HTML file anyone can open in a browser without Studio: its views, documents, diagrams and canvases, with its navigation. Send it to a teammate or client to review when you can't publish a site. Thanks @robcrock for the idea and the first version.
- Canvases full of live views stay smooth. Each view holds still about a second after it loads, so a canvas sitting untouched no longer keeps the browser busy; select a view to watch its motion, and deselect it to hold it again. On a test canvas of nine animated pages, idle load fell from 98% to 0% and panning and zooming went from about 42 to 54 frames per second. Pages, and views embedded in documents, play as before. On read-only canvases nothing can be selected, so open a view there to see it move. The Design Studio Marketing sample's new Hero Motion view, on its Review Board as V4, shows it.
- Module authors: Embeds receive `still` in `EmbedProps`, true when the surface wants a still picture, and `ArtifactHost` takes `still` (default `false`).

### Updating from 0.3.0

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings. Nothing in your studio needs to change. If your team wrote a module with its own file type, its Embed can read the new `still` prop to hold a still picture on canvases; Embeds that ignore it keep working as before.

## 0.3.0 (2026-11-23)

- Asset Guard's limit is a team setting: `assetLimitKB` in `studio.config.json`, also in Studio settings under General, instead of a constant and an `ALLOWLIST` in platform code. The guard reads it from the commit it checks, files tracked by Git LFS pass at any size, and its message, in CI too, links `src/platform/context/assets.md#large-files`: why Git handles large files badly, and the options in order (keep the default, raise the limit, Git LFS or media hosting). **Breaking:** add `"assetLimitKB": 750` to `studio.config.json`, and track any files you listed in the removed `ALLOWLIST` with Git LFS or raise the limit. Thanks @lockwk.
- The asset-size and scope checks read file names with accents or symbols, such as `café.jpg`, instead of crashing the commit. Thanks @lockwk.
- One file without its permanent identity no longer breaks every page of its prototype. It stays out of the prototype's navigation until it has one, and the terminal names it. Thanks @rostislavpeska.

### Updating from 0.2.0

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings. Then:

- Add `"assetLimitKB": 750` to `studio.config.json`, or the limit your team wants. Until it's declared, `pnpm check` and the commit hook stop and name the missing line.
- If you added paths to `ALLOWLIST` in `check-asset-size.js`, track those files with Git LFS or raise the limit; see [Large files](src/platform/context/assets.md#large-files).

## 0.2.0 (2026-11-13)

- Turning a module off or removing it never breaks your studio. A module whose library your code imports keeps that code working while it is off (DialKit's dials keep their values, with no panel or menus), and removing it rewrites that code into plain values first. A module that can do neither is refused, in Studio settings and the CLI, naming the files that use it.
- DialKit: tune a prototype view with live dials, then press **Save to code** to write the values into the view as its new defaults. Right-click a view and choose **Add DialKit**, ask your agent for the dials you want, and **Remove DialKit** when you're done; the design stays as tuned. Hide the panel from the prototype's menu or with ⌘⇧;. It works with and without a design system, and never shows on published sites or embedded views. The Feedback Inbox overview and the Design Studio Marketing landing v3 show it in use. It's an optional module, on by default; turn it off in Studio settings.
- Modules can add actions to the menus of file types they don't own (`ModuleApp.artifactActions`), and a module library may load a package's own stylesheet.
- Agents can draw Mermaid on a canvas as editable shapes and arrows: the canvas `mermaid` tool, live and with `pnpm canvas`, takes flowchart, sequence, class, state and ER diagrams, Gantt charts, timelines and quadrant charts. It uses Excalidraw's own converter, the one behind pasting Mermaid onto a canvas, and reports each Mermaid node's element id so agents can move or restyle it.
- Canvas runs on current Excalidraw (0.18.0-3c916c5) and diagrams on Pele 1.13. Sticky notes are Excalidraw's native sticky note: press **N** or pick it from the toolbar, choose from five colors, and the text shrinks to fit before the note grows. Agents make the same notes with the `note` kind. **Breaking:** the Library is gone, along with its example sticky note. Notes already placed from it stay on your canvases as ordinary shapes; ask your agent to convert them to sticky notes if you want the new behavior.
- Search (⌘K) recognizes the prototype you have open, so choosing it keeps you on the artifact you're viewing instead of jumping to its first one. Thanks @robcrock.
- A system's Resources search finds components by their file names and paths, such as `button.tsx` or `button.examples.tsx`. Thanks @robcrock.
- A system's Overview and Icons source action opens its `intro.tsx`, including Studio's own, instead of an unavailable `system.ts`. Thanks @robcrock.
- Closing the artifact filter clears its query, so a hidden search no longer leaves the tree empty. Thanks @robcrock.
- A pull request or branch opens in GitHub Codespaces with editing working: the studio installs, starts, and opens in a browser tab. Reviewers who haven't joined the studio edit as the sample author.
- `pnpm check:links` checks every relative link, heading anchor, and `/documentation/...` link in Markdown guidance, and CI runs it.
- Root `AGENTS.md` now carries the standing working rules in its own Working in Studio section; `src/platform/context/working-in-studio.md` is gone, and `pnpm studio context --json` no longer lists it under `guidance`. Skills keep their routes in a Skills section that module routing follows.
- Maintainer-only platform context (checks, resource identity, editing and saving, community contributions, releasing) moved to `src/platform/context/maintainers/`. Links to the old paths or `/documentation/context/platform.core/context/<name>` addresses need `maintainers/` added.
- Task skills no longer repeat the contributor scope line that `AGENTS.md` already requires; it stays in the contributor skills.
- Component pages credit only the libraries whose `components` list includes that component. A system's `origin` no longer credits every component, so components ported from elsewhere are no longer attributed to shadcn/ui. The starter systems now list their shadcn components. A team system that credits shadcn should list its shadcn components in that library's `components`.
- A `Link` whose path doesn't resolve renders in place, inert and outlined in development, and the console names the path. Before, it failed the whole view, so one link in shared chrome took down every page.
- `pnpm check` ends with one line per system listing every missing token, with Tailwind's default value beside each.
- `/systems/<folder-name>` redirects to the system's permanent address.
- `useColorMode()` from `#studio/runtime` reads the nearest theme boundary's mode, for code that used to watch `.dark` on `<html>`.
- A component folder with an `index.ts` is one component: its other files are internal parts, so ported components no longer need renaming to stay off the component list. A file inside it with its own docs or examples still gets a page.
- `pnpm canvas … create` warns when new elements repeat existing content, so a retried call doesn't silently duplicate a canvas.
- Prototype and system code no longer sees Node types, so `window.setTimeout` returns a number again.
- Views that import local images or fonts now pass preview verification instead of showing a permanent "could not be verified" warning.
- `rename-system` no longer edits upstream platform files, and platform tests no longer read the starter systems, so renaming or deleting a starter keeps `pnpm test` passing and updates clean.
- The theme scope check accepts sibling selectors inside the theme, such as `.theme .a + .b`; `.theme + .b` still fails.
- Studio's Tailwind Typography classes are now `studio-prose`, so a system's own `prose` class no longer picks up the plugin's styles. Team code that used Studio's `prose` classes should switch to `studio-prose`.
- `pnpm studio --help` (or `--help` after any command) lists every command and option. `configure` usage shows that omitted settings are kept.
- Files written directly (by an agent or an editor) no longer need `pnpm studio identify`: the running dev server gives new views, documents, and canvases their permanent identity as they appear, in prototypes you can edit, and `pnpm canvas` does the same for its prototype and builds a fresh manifest instead of reading a stale one. `pnpm studio identify` remains for work without the dev server, and its preview now lists files instead of example IDs.
- CLI commands no longer tell you to restart the dev server after configuration, module, or system changes; it already restarts itself.
- When the CLI, an agent, or another tab changes the studio's configuration, open tabs show **Applying changes** until the restarted studio has loaded, instead of the old studio and then a blank page. Leaving Studio settings while a save applies no longer keeps that screen over every page in the tab. Starting the studio, or turning a module on or off, no longer reloads the page a second time once a view loads its system's packages.

- Describe how to propose an improvement and what happens next in `CONTRIBUTING.md`, with a feature proposal issue form. Maintainers follow a new [community contributions](src/platform/context/maintainers/community-contributions.md) guide to assess, adapt, release, and credit outside work.
- Report bugs through a bug report issue form. Maintainers triage each issue as now, later, or close, and reply with the outcome; the community contributions guide gives the decision rules and the brief an agent drafts for the maintainer.

## 0.1.3 (2026-11-01)

- Zoom and pan standalone Mermaid diagrams with pinch, scroll, drag, arrow keys, and canvas-style zoom controls. Canvas previews and document fences stay fitted. Thanks @robcrock.
- Add an optional `zoomable` setting to `MermaidDiagram` for fitted, full-page diagrams; existing callers are unchanged.
- Show "Rendering diagram…" only when rendering takes longer than 200 ms, so fast diagrams no longer flash it.

### Updating from 0.1.2

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio) and preserve local content and settings. No dependency, file, or migration changes are required. Standalone diagram pages gain zoom automatically; document fences and canvas previews are unchanged.

## 0.1.2 (2026-10-21)

- Render shared Mermaid diagrams with Pele, loading diagram types on demand in documents, reference pages, and standalone diagrams.
- Measure diagrams after their fonts load, redraw for font and container changes, and defer hidden previews until they become measurable. Canvas zoom preserves diagram layout, and unrelated page fonts cannot block rendering.
- Keep diagram links and images disabled under host policy, with explicit source, edge, and SVG output limits. Add focused browser regressions for rendering, lifecycle, and accessibility.

### Updating from 0.1.1

Follow the [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio), preserve local content and settings, and install the updated dependencies. Stored diagram files remain Mermaid source; no file migration is required.

Review existing diagrams for Pele syntax support and appearance. Arbitrary HTML labels, Mermaid theme variables, external plugins, and layout overrides are not equivalent supported features. See [diagram defaults and limits](src/platform/context/diagrams.md#customize-the-defaults). Excalidraw retains its own renderer.

## 0.1.1 (2026-10-17)

A leaner foundation with the same core Studio experience. This beta release simplifies development and maintenance workflows while retaining data-integrity, identity, permissions, and recovery checks.

- Replace managed upgrades and scripted releases with reviewed Git workflows.
- Retire managed extension downloads and provenance locks; keep local module/system scaffolding and integrate external source through reviewed repository edits.
- Discover regression tests directly, simplify CI, and retain individual module-availability probes alongside two combined production configurations.
- Remove compatibility snapshots, benchmark machinery, duplicate tests, and repeated build/type checks.
- Consolidate agent maintenance guidance and use the installed upstream shadcn CLI in a disposable workspace instead of a Studio wrapper.
- Report immediate Studio/preview startup sizes and the largest deferred chunks in build inspection.
- Use Hugeicons throughout Studio chrome and remove the unused Lucide dependency.

### Updating from 0.1.0

Review the release diff and merge the release tag on an upgrade branch using [manual upgrade guidance](src/platform/context/ownership.md#updating-a-studio). Preserve local work, reconcile dependencies, run `pnpm studio sync`, and verify the affected workflows before merging.

- `pnpm studio update` and `pnpm release` are removed. Use the documented manual Git upgrade and release procedures.
- `pnpm studio add` and `create-module`/`create-system --out` are removed. Scaffold locally, then review and integrate external source and dependencies manually.
- `pnpm prepare-shadcn` is removed. Follow [manual shadcn staging](src/platform/modules/systems/skills/setup-design-system/references/shadcn.md#manual-staging); never run upstream initialization in Studio or a system source folder.
- `pnpm test:changed` and `pnpm contract` are removed. Use `pnpm test`, `pnpm test:release`, and the production build. Public declarations and current consumers are the source of truth; this beta has no backwards-compatibility gate.
- The optional `ModuleSpec.upstream` field is removed. Keep meaningful source provenance in the owner's documentation and preserve required license notices.
- `.studio/ownership.json` and `studio.lock.json` are no longer read. Git records maintenance history; contributor permissions and permanent identities remain enforced separately.

## 0.1.0 (2026-10-14)

Design Studio’s first public beta, 0.1.0. Build and explore product ideas with your coding agent in a local workspace you can make your own.

- Create interactive screens, documents, diagrams, and canvases together in a prototype.
- Use design systems to share components, themes, and project context across your work.
- Explore the Feedback Inbox and Marketing examples, including working screens, alternate states, and an annotated handoff canvas.
- Customize the full source code and publish a read-only site for others to try.
- Improved first-visit onboarding, studio and file updates, and permanent links to your work.

This is early beta. Published sites have no built-in sign-in; use your hosting provider’s access controls for private work.
