# Visuals contract

An optional module for the images a team makes from its design system: link previews, article covers, product scenes, illustrations, cards. Its registered ID is `visuals`; it appears as **Visuals** under Prototype tools in Studio settings, and is on in the starter.

A visual is an artifact of its prototype, beside its views, documents and canvases, with an interface of its own: a page of versions to review, a named format, and a visual type if it has one. Everything around it is the platform's: the prototype, its navigation, Overview and gallery card, who may change it, and Featured. The module adds visuals through one declaration, a [folder artifact](../../context/modules.md#folder-artifacts) (`artifact.tsx`), and a page of a prototype's saved exports.

## The model: prototype, visual, version

A prototype holds visuals, and each visual has versions. These are the names everywhere, in the interface and in code.

```
src/prototypes/ana/launch/
  meta.json
  brief.md
  home.tsx             an ordinary view
  hero/                a visual: one place a picture is used
    v01.tsx            a version: a view drawn at a format
    v02.tsx
  social/              a folder that groups visuals
    announcement/
      v01.tsx
```

```tsx
/** @studio-id txcgzk5n4kcghqpv */
import { Frame, defineVisual } from '@module/visuals';
import { LaunchCard } from '../_components/launch-card';

export const visual = defineVisual({ format: 'card', type: 'project-card', status: 'selected' });

export default function Hero() {
  return (
    <Frame format={visual.format}>
      <LaunchCard />
    </Frame>
  );
}
```

- A **visual is a folder** of versions (`v01.tsx`, `v02.tsx`…), named by its folder: `launch-post` shows as "Launch Post". It's renamed, moved, deleted and ordered in the navigation like any folder, with its links kept. It holds only its versions, since the navigation shows it as one row; the build refuses anything else in it. A folder with no versions groups visuals.
- A **version** is a view that exports `visual`, made with `defineVisual`. Each declares its own facts there, so there is no record to keep in step with the files. A prototype's other numbered views (`early/v01.tsx`) aren't visuals: only a folder whose versions declare one is.
- Every version has a permanent ID, as any view does. A link to a visual is a link to the version that stands for it: its pick, or while it has none, its newest that isn't rejected.

What a version declares (`lib/visual.ts`), read and changed in place by `declaration.ts`:

| Field | What it says |
| --- | --- |
| `format` | The size it's composed at, one of `lib/formats.ts`. |
| `alsoAt` | Other formats the same view draws, laid out with `useFormat(visual)`. Export gives a file for each. |
| `type` | Its [visual type](#visual-types), or left out. A visual's versions all say the same. |
| `status` | `'selected'` for the pick, at most one per visual, or `'rejected'`. Left out while it's in the running. |
| `direction` | What the next version should change from this one. |
| `live` | Where it's in use, such as `'example.com/work'`. At most one per visual. It can trail the pick while a new direction is explored. |
| `still` | For a moving visual, the moment that tells its story, in seconds: where thumbnails, cards and exports hold it. |

## Formats

`lib/formats.ts` is the list of named canvas sizes, so a visual is composed once and looks the same on a card, on a canvas and in an export. `Frame` lays its children out on the format's exact pixels and scales the whole to the space it's given. `Stage` is a frame with the composition centred and a margin; something larger than the canvas is scaled down whole, never cropped.

A format that needs its own composition, not just another shape, is a separate visual.

## Visual types

A type is a kind of visual a team makes again and again: what it's for, the formats it takes, and how to make it. It's optional. A one-off has none and takes any format.

**A visual type is a skill**, in the Agent Skills format, with this `metadata` (`visualTypes.ts`):

| Field | What it is |
| --- | --- |
| `label` | Its name, such as "Product scene". |
| `short` | Its word in the navigation: "Scene · Launch Post". |
| `group` | What it's for: `Website`, `Writing` or `Social`. New visual groups them so. |
| `formats` | The formats it takes, separated by commas, the usual one first. |
| `gives` | What a person gets back, in a sentence or two. |
| `ships` | Where its pick goes when it's put to use. |

The module comes with six, in `skills/`, for every prototype. **A team's own types belong to its design system**: a skill like these in `src/systems/<system>/skills/` is a type for the prototypes that use that system. One named like the module's takes its place, and any metadata it leaves out stays the module's. So a team adds and changes types in its own files, and an update never touches them.

## Reviewing versions

`VisualPage.tsx` is a visual's page, at any of its versions' addresses:

- **The header** names the visual, its type (a link to the type's skill) and its size, with a chip for each format when a version has several. It holds Download, Save to cloud, Tune (for a version with DialKit dials) and where the visual is live.
- **The stage** plays the version. Under it are its [playback](#playback), when it plays in steps, and its direction. Saving a direction with ⌘↵ also copies a prompt that asks an agent for the next version.
- **The versions panel** runs newest first. The version on stage carries its tools (Pick, Reject, Compare). Status chips filter it, any version folds, and rejected ones start folded. The panel drags taller, or folds to one line that keeps every tool.

| Key | What it does |
| --- | --- |
| ← → | Newer and older version, skipping rejected ones |
| P, X, U | Pick, reject, back in the running |
| C, Esc | Compare, stop comparing |
| D | Write a direction |
| F | Next format |
| Space | Play or pause |

**Put to use**, on a pick that isn't live, copies the job for an agent (`putToUsePrompt` in `shared.tsx`), since moving a drawing into a system or a site is code. Picking never changes what's in use by itself.

Only the stage plays. A thumbnail of a version that moves is a picture, so a list of them runs and downloads nothing, and it plays while it's pointed at. Thumbnails and cards show pictures the platform takes ([Covers](../prototypes/README.md#covers)), asked for by `build.ts`.

### Playback

A frame holds the picture and nothing else. A visual that plays in steps hands its playback (title, caption, steps, where it is, how to jump and press) to the frame around it, and the stage draws the controls outside the picture (`Playback.tsx`). The contract is a React context under a shared name (`lib/playback.ts`), so a design system's component meets it without importing this module, and draws its own controls where there's no frame.

## Exporting

`exportPlan.ts` decides the files without a browser: each chosen version at each of its formats, sizes and themes, with a name that says which version it shows (`hero-v03-1120x720-dark@2x.webp`). The Export dialog lists them before anything is drawn. `node/export.ts` then draws each on the view's own page in a window exactly the format's size, and encodes it for the web without metadata: **WebP** (the smallest), **JPEG** (opens anywhere) or **PNG** (lossless).

- **Download** hands the files over, one or a zip, and keeps nothing.
- **Save to cloud**, with [Media](../media/README.md) on, writes them to the prototype's `hosted-media/exports/` and records each in its `exports.json` (`saved.ts`): its version, format, type, size, theme, who, when, and a fingerprint of the drawing. A file whose version has been redrawn since says **Changed since**. The fingerprint is the version's own file without its status, direction, type and `live`, so changing a component it imports isn't noticed.
- The prototype's **Exports** page (`SavedExports.tsx`) lists what's saved and how each file stands, to download or remove.

Exporting works in a studio on this computer. From the command line, beside a running studio:

```sh
node src/platform/modules/visuals/node/export.ts <what…> (--out <folder> | --save) \
  [--type webp|jpeg|png] [--scale 1|2|both] [--theme light|dark|both] [--url http://localhost:5173]
```

`<what>` is a prototype (`ana/launch`), a visual (`ana/launch/hero`) or a version's ID. The browser is the one covers use: `pnpm studio covers --browser` gets one when the computer has none.

## With other modules

Visuals works on its own. It declares what others add in `module.ts` (`worksWith`), asks the platform whether they're on, and never imports them.

| | Without | With |
| --- | --- | --- |
| Media | Download | Save to cloud, the Exports page, and cloud marks on cards and versions |
| Canvas | | Add to canvas, on a version's menu: placed whole at its format |
| DialKit | | Tune, on a version with dials |

## Library

`@module/visuals` exports `FORMATS`, `formatOf`, `aspectOf`, `Frame`, `Stage`, `defineVisual` and `useFormat`. While the module is off, `lib/off.ts` serves the same, so a visual still draws, as an ordinary view. Removing the module is refused while views import it, so delete the visuals first, or turn the module off and keep them.

## Implementation

- `build.ts` reads and validates every visual, places each as a folder artifact, names and sizes its versions for embeds and canvases, and asks for pictures.
- `server.ts` holds the routes. `create-visual`, `record` (a status or a direction), `save` and `remove-saved` are for whoever may change the prototype; `download` and `download-saved` for any contributor.
- `artifact.tsx`, `NewVisualDialog.tsx` and `VisualMenu.tsx` are what the platform's Overview and navigation show of a visual.
- The versions panel leaves Studio's component sizes on purpose: a dense, keyboard-driven review, with 20px buttons and 11px labels. Everything else uses Studio's components as they are.
