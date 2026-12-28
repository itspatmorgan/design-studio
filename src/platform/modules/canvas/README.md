# Canvas contract

A page to arrange things on: live views and diagrams, and cards for documents from its own prototype, beside native
Excalidraw text, shapes, and arrows. It's [Excalidraw](https://github.com/excalidraw/excalidraw) with the app's
look, and its design comes from Design Studio's canvas. Agent contract: `src/platform/modules/canvas/skills/use-canvas/SKILL.md`, and `src/platform/modules/canvas/skills/organize-flow/SKILL.md` for a user flow.
Human orientation: [Prototypes & systems](/documentation/manual/prototypes#what-belongs-in-a-prototype).

Native Excalidraw tools are the authoring default, including text for screen annotations. Sticky notes are Excalidraw's own `stickynote` element (N, or the toolbar): its text shrinks to fit, then the note grows. There is no Library; Canvas hides Excalidraw's.

Trackpad gestures pan the canvas, including over linked frame headers; modifier-wheel gestures retain Excalidraw's zoom behavior. Safari reports a pinch as gesture events, for which Excalidraw draws every element again at each step; `Canvas.tsx` has it keep them until the pinch ends, as its wheel zoom does. The canvas contains overscroll so horizontal panning does not fall through to browser history navigation. Frame headers still open their artifacts when clicked.

**This folder is a self-contained file type.** Core never imports it (`src/platform/node/check/check-modules.js`),
so the app runs with or without it. Canvas doesn't import another file type either: it asks the
shared `#studio/data` inspection and `#studio/ui` artifact host how to show an artifact. Browser and CLI sizing use the same surface declaration.

Canvas declares `systemUsage: 'independent'`. Its scene remains readable locally when the prototype's assigned system is missing; each embed checks its own artifact dependency. `references.ts` owns scene-link repair during moves and copies, preserving scene identity and updating changed element versions.

### The model

- **One file per canvas:** `<name>.excalidraw`, anywhere in a prototype. An Excalidraw scene as JSON.
  The name in the navigation comes from the file name.
- **Source identity:** a declared top-level `studioId` survives browser and CLI saves. Creation assigns it explicitly. A canvas written directly gets one from the dev server or the next `pnpm canvas` call, or from `pnpm studio identify <prototype-folder> --yes`. Missing identity fails the build. See [Resource identity](../../context/maintainers/resource-identity.md).
- **Items are embeds.** A view, diagram, or document on a canvas is an Excalidraw `embeddable` element whose
  `link` is the artifact's address in the app (`/prototypes/<prototype-id>/artifacts/<artifact-id>`). The link resolves through
  the manifest (`src/platform/app/artifacts/artifactLinks.ts`) to a prototype and an artifact, and the artifact's file type
  decides how it looks: a type that declares the canvas surface in `capabilities.embeds` and provides an `Embed` (views and diagrams on canvases) shows live, any other
  type shows a card (`src/platform/app/artifacts/ArtifactCard.tsx`), and a link to nothing shows "Not found".
- **Views are pictures.** A view is laid out at a screen width and scaled down to the element's width. Each view element
  states its screen width in `customData.viewport`; the check fails a view without one. The canvas writes its system's
  first screen (`screens` in system.ts) when a view is placed, and the agent tools' `screen` sets another of its screens or
  any width, only when asked. New views are a third of their screen width, so views at different screens compare at one
  scale. Nothing in it takes clicks. A view is shown as a saved picture of that page, and runs live only while it's the one
  selected. See [Pictures of views](#pictures-of-views).
- **A view is as tall as its page.** `customData.fit: "page"` says so, and new views have it. Their height follows the page
  as it changes, and what a taller one would cover moves down, a row at a time ([`pageFit.ts`](pageFit.ts)). An app whose
  page doesn't scroll as a whole is one screen, 900 px tall. The canvas works heights out from the file and the pages each
  time, so opening one never writes it: a new height is saved with the next edit. Dragging the top or bottom edge alone
  makes a view a crop that keeps its height, and drops `fit`; undo, or the agent tools' `height: "page"`, makes it whole
  again. A view drawn at one fixed size keeps that shape.
- **Pictures are files.** An Excalidraw `image` whose `fileId` is a picture's path from the canvas
  (`./images/wall.webp`) shows that file, so a canvas, a view and a document can share one, and a changed file
  changes everywhere it's shown. Its bytes are never in the canvas file. The file is in the canvas's own prototype, in any
  folder. In dev the picture loads from where it is, and one that's gone shows Excalidraw's placeholder. The build
  publishes the pictures its canvases show and stops if one is missing. Moving a picture or a canvas updates the path.
  Agents add one with `create`'s `image` type.
- **Adding an image is Excalidraw's own:** paste, drop, **Insert image** (9), and crop. Excalidraw would store the bytes in the
  canvas file, so `addPictures.ts` saves each image as a file first, through `generateIdForFile`, and that file's path
  is the `fileId`. An image is made WebP, at most 2400 px on its longest side and smaller if the studio's `assetLimitKB`
  needs it; a GIF is kept as it is. It goes to the prototype's `images/` folder, or to `hosted-media/` once [Media](../media/README.md) is set up, and adding the same file twice keeps one.
  Images pasted with shapes from another canvas are saved here too. Taking an image off a canvas leaves its file, so undo
  works and other artifacts can go on using it.
- **Agents** use the tools in tools.ts, live in the open canvas or on the file (src/platform/modules/canvas/skills/use-canvas/SKILL.md). Tools select artifacts by source filename and store permanent links. CLI mutations require the owner or an Admin and an active prototype; read-only tools preserve the file.
- **Dev:** edits save to the file through the same file layer as the Source view, and changes made to the
  file from outside (an agent) are taken in live. **Deployed:** the committed file, read-only.
- **Opening:** the route prepares the canvas code, text, and local contributor identity before mounting. Development pre-bundles Excalidraw and embedded UI primitives to avoid dependency-discovery reloads. One quiet surface hides scene initialization and staggered preview mounting. Its status appears after 200 ms as a subtle, theme-aware text shimmer. The animation uses CSS and becomes static text for reduced motion. Once the opening camera has painted, the initial visible live embeds can hold the reveal for at most 2 seconds from editor readiness. Committed previews and errors settle the wait. Offscreen embeds and overview cards do not hold it. The scene reveals once with a 160 ms fade, disabled for reduced motion. Later panning and updates keep the canvas visible. Preview admission and retention remain unchanged.
- **Color mode:** the editor and canvas previews follow Studio's mode, including on refresh. The mode subscription rechecks after mounting to catch saved preferences applied by the shell. Excalidraw controls use Studio tokens in both modes; embedded views keep their assigned system's mode rules.
- **Floating controls:** the menu, the tools, zoom, panels and the save status are drawn as Studio's floating chrome, the immersive bar's family: a surface with a hairline edge and a raised shadow, 12px from the edges. A row of controls is 44px high, a rounded rectangle at the chrome's radius with its buttons nested inside; a panel or menu keeps the app's radius. Immersive, the menu sits beside the bar and follows it (`--studio-bar-inset`).
- **Zoom and minimap:** the zoom level opens Excalidraw's zoom menu. Beside it, a switch shows a minimap of the whole canvas to drag or scroll in. It starts off each time a canvas opens and is never saved in the file, like the grid.
- **Moved embeds:** permanent artifact links survive source moves. The prototype file layer still repairs filesystem dependencies; copied canvases remap links to the copied artifacts. See [Links and renaming](../prototypes/README.md#links-and-renaming) for scope and limits.

### Where things are

| File | What it does |
| --- | --- |
| `type.ts` | The spec the build reads: extension, template (an empty scene), and `check` (valid JSON, and images only as files) |
| `open.tsx` | Icon, and `load`: the file's text (from the file layer in dev, bundled in production). Loads `Canvas` lazily, so Excalidraw isn't in the main bundle |
| `loader.ts` | The glob of canvas files for the deployed site |
| `CanvasEmbed.tsx` | Read-only, fitted document preview; no saving or editor tools |
| `Canvas.tsx` | Wires the pieces into `<Excalidraw>` |
| `theme.ts` | Shares Studio's current color mode between the editor and canvas previews |
| `canvas.css` | The app's theme for Excalidraw's UI, from the app's tokens, and which parts of it are hidden |
| `format.ts` | The file format: slim and stable so canvases diff cleanly. No deleted elements, no image bytes, defaults dropped, numbers rounded, keys sorted, links stored as app paths |
| `pictures.ts`, `usePictures.ts`, `vite.ts` | Pictures by path: which element shows which file, handing their addresses to Excalidraw, and publishing them |
| `addPictures.ts` | Saves an image pasted, dropped or inserted as a file in the prototype, for Excalidraw to show by its path |
| `useCanvasFile.ts` | Saving and taking in changes: debounce, one save at a time, base version and conflict merge, retry with backoff, flush on leaving |
| `mergeRemote.ts` | Merging a changed file into unsaved edits |
| `embeds.tsx` | How an artifact renders on a canvas; sizing rules for new ones; culling off-screen ones |
| `liveViews.ts` | Preview admission and retention |
| `pageFit.ts` | Keeps whole views as tall as their pages, and makes room below them |
| `viewPage.ts` | The page each view is laid out at, and every view in a canvas file, for its pictures |
| `opening.ts` | The bounded opening wait and shared renderer readiness inspection |
| `CanvasOpening.tsx` | The shared opening lifecycle and status surface for pages and document embeds |
| `camera.ts` | Where a canvas opens: where you left it, or fitted to its content |
| `tools.ts` | The agent tools, defined once: what each does and takes (`help`), and running them on a list of elements. Pure |
| `route.ts` | The way a stepped arrow takes between two elements: its sides, its turns, and where its label goes. Pure, for the tools |
| `elements.ts`, `slim.ts` | Building blocks for the tools (colors, text sizes, arrows), and the small stable stored form. Pure, shared with the command line |
| `agent.ts` | The tools in the open canvas: `window.__studioCanvas`, dev only |
| `cli.ts` | The same tools on the file, for agents with no browser: `pnpm canvas` |
| `mermaid.ts` | Lays out Mermaid with Excalidraw's converter for the `mermaid` tool (with linkedom as the DOM in `cli.ts`) |
| `menu.tsx`, `shortcuts.ts`, `ControlTooltip.tsx`, `helpDialog.ts` | The trimmed Excalidraw UI: menu and desktop layout, ⌘., fast tooltips, Help dialog |

Excalidraw is patched to hide the link icon on embeds (`patches/README.md`). `UIOptions.getFormFactor` in `menu.tsx` keeps its desktop layout, since the app is often narrow beside other panels. The studio serves
Excalidraw's fonts itself, in development and in the build (`vite.ts`, `fonts.ts`), so a canvas needs no other host. The
exceptions are Chinese, Japanese and Korean text, whose font is 13 MB, and a downloaded prototype, which is one file: both
use Excalidraw's CDN.

### Remove it

Follow the [manage-modules skill](../../skills/manage-modules/SKILL.md) and use the removal preview. It identifies consumers and retained dependencies.

The module owns the canvas CLI and agent rule. Its npm package and any unused patch configuration need separate cleanup after removal.

### Document embeds

Fitted, read-only canvases in Markdown use the same quiet opening surface, bounded wait, and single reveal as canvas pages. Their frames keep their dimensions while the scene and nested previews load. A lightweight registered pending surface covers reference resolution and lazy canvas-code loading with the same appearance and status timing. Fitted embeds still mount their nested previews together and do not use the editor's admission gate. Source and theme updates preserve the revealed canvas. Changing the embedded canvas identity starts a fresh opening.

### Pictures of views

Moving a canvas has to cost what moving images costs. A live view is a whole page that the browser lays out and paints again as the canvas pans and zooms, even when it holds still, and a canvas can hold a dozen full-length ones: Safari stopped answering on one. So a canvas shows a picture of each view, and draws the page itself only when someone selects it.

- **What's pictured:** `type.ts` declares `shows` (`viewsIn` in `viewPage.ts`): each view on the canvas, whole or at the page size its element lays it out at. A whole one's page is measured as its picture is taken, and the manifest's `pages` says how tall it is. The studio takes and keeps those with the pictures cards show (`embedRequests` in [`covers.ts`](../../node/lib/covers.ts)), in both colour modes, under a key that changes with what the view is drawn from. `viewPage` is the one place that size is worked out, for the picture and the live view.
- **Two sizes:** the page at its own size, and a small copy a quarter of that each way. Seen from far away a canvas holds only small copies; the full one loads over it once the view is drawn large enough to tell, and is let go again after. On a high-density screen a desktop view stays sharp to about 150%.
- **Live when selected:** the selected view starts once the pointer lets go, over its picture, and stops when it's deselected. This is the same on a phone.
- **Just placed,** a view shows its card's picture at once, says how tall its page is as it draws (`studio:page-overflow`), and is that tall before it appears.
- **Without a picture** a view is drawn live, within the budget below: one that just changed, was just cropped, or is in a studio with no browser to take pictures with. The dev server takes its picture a few seconds later, and an open canvas asks for the ones it's missing first (`PICTURES_WANTED`). With no browser, the canvas says so and how to get one: `pnpm studio covers --browser`. Diagrams and a module's own embeds have no picture and are always live.

### Preview lifetime

Retained view and diagram embeds use the [shared artifact lifecycle contract](../../context/maintainers/source.md#artifact-revision-and-preview-lifecycle). Offscreen hiding preserves mounted runtimes and updates within the existing admission/eviction policy; it does not pause them. Mounted views are [still embeds](../view/README.md#still-embeds): each holds its motion once rendered, except the one selected item, which plays until it is deselected. Eviction, removal, or leaving disposes their listeners and pending work. Canvas scene saving retains its separate version and conflict model.

## Shared artifact host

Canvas uses the common artifact resolver for sizing, opening readiness, and agent metadata. `ArtifactHost` owns frames, cards, pending rendering, lazy format preparation, and error containment. Canvas owns its scene, dimensions, inert interaction, overview label, camera, and retention policy. Admission allows one new preview per 150 ms, with a five-second retention grace. The retention budget is per device (`liveBudget` in liveViews.ts): on a desktop, a target of 30 retained previews and 30 desktop screens of page area (laid-out width × height; one preview always fits), and a preview past it waits as its placeholder. On a touch or narrow screen, a mobile browser that runs out of memory reloads the tab, so only a selected (tapped) preview goes live, at most 2 at once and about four desktop screens of page area, and one with no picture waits as its named placeholder ("Tap to load"). Embedded view frames stay transparent until they first draw, so a blank frame never flashes white over a dark studio. Hiding an admitted preview changes layout/paint visibility without unmounting it or replacing its readiness evidence.
