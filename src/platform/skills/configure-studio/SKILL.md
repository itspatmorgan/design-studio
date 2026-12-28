---
name: configure-studio
description: "Configure a running studio for the first time, update requested studio settings, or update the studio to a newer Design Studio release. Use setup-contributor for someone joining; installation has its own workflow."
---

## Scope and input

Use this skill when someone is ready to configure a running studio. The first-run install and launch steps are in the installation guide ([src/platform/context/installing.md](../../context/installing.md)); do not make configuration a prerequisite for launching the starter. Preserve existing work and confirmed choices.

Read the relevant configuration contract ([src/platform/context/config.md](../../context/config.md)) sections. Use manage-modules ([src/platform/skills/manage-modules/SKILL.md](../manage-modules/SKILL.md)) only when changing module availability or system registration or lifecycle. Run `pnpm studio status --json` and inspect current configuration. Settings live in `studio.config.json`; `pnpm studio configure` and Studio settings edit it, and `pnpm check` validates hand edits.

Distinguish initial configuration from a settings update. Missing dependencies or a stock name do not establish initialization intent. Collect only unresolved choices needed for the requested work. Initial configuration can include identity, personal or team use, toolkit materials, and supplied product context.

## Prepare and configure

1. Inspect the affected contributors, systems, and prototypes. Resume from actual state rather than restarting completed setup.
2. If registration is needed, follow setup-contributor ([src/platform/skills/setup-contributor/SKILL.md](../setup-contributor/SKILL.md)) in **registration-only mode**. Return here after identity verification.
3. Preview requested choices with `pnpm studio configure`, passing only the settings to change; omitted settings are kept (`pnpm studio --help` lists every option). Enable Contributors & Permissions before switching to team use, and provide registered Admin keys with `--admins key,key`. Preserve existing grants when resuming. Use `--recovery` only for authorized initial setup without an Admin or permission recovery. Apply confirmed choices with `--yes`; the command validates configuration and preserves existing prototype assignments. Restart the server as required.
4. If the person wants to curate or import a kit now, follow setup-design-system ([src/platform/modules/systems/skills/setup-design-system/SKILL.md](../../modules/systems/skills/setup-design-system/SKILL.md)). Reuse its representative prototype for final verification. If they choose to explore with an installed starter, preserve that choice and continue without requiring a replacement system.
5. If supplied product context needs saving, use maintain-documentation ([src/platform/skills/maintain-documentation/SKILL.md](../maintain-documentation/SKILL.md)) in the selected product system. Preserve platform personas, principles, and skills. Keep unresolved materials explicit.

The setup-design-system skill owns system migration and starter cleanup. Do not perform a second cleanup here.

Do not create a remote, push, or configure hosting without a request. Personal local use needs no GitHub account.

## Verify completion

For initial configuration, reuse the setup prototype or create one with `pnpm new` and inspect a view with the chosen system. Exercise Documents or Canvases when they are part of the requested setup, using their skills; skip disabled capabilities.

For a settings update, verify the changed settings and affected navigation or system behavior. Do not create artifacts merely to verify a name, tagline, or permission change.

Run `pnpm studio status --json` to confirm configuration and identity. Follow the Working in Studio section of `AGENTS.md` for build and save requirements. Inspect the affected local pages.

Use the UI for review when helpful. Save any context collected there in repository files.

Report completed choices, verified local links, and unresolved input. Leave the local app available. Missing materials block only the import or task that needs them. A usable studio with a chosen starter can complete initial configuration. Product context is curated when supplied; empty context and skills folders do not make setup incomplete.

## Update to a newer release

Follow manual upgrade guidance ([src/platform/context/ownership.md#updating-a-studio](../../context/ownership.md#updating-a-studio)). Preserve current work, use a separate branch, review the complete merge including cleanly merged content and settings, install and sync, then verify the affected workflows and production build. The release notes and Git history are the source of truth. Do not push or publish without a request.

When a release changes a setting or a module contract, update `studio.config.json` and the studio's own modules (`src/modules/`) in the same change; there are no compatibility layers. Current changes:

- **`studio.config.json` declares `frame`.** Add `"frame": { "local": "studio", "published": "immersive" }`, or the frames the team wants; `pnpm check` names it until it's there. A studio with its own tagline gets a merge conflict on that line: keep its tagline and add `frame` ([src/platform/modules/prototypes/README.md#frames](../../modules/prototypes/README.md#frames)). Tell the person that the published site now opens with the navigation floating, and that `"published": "studio"` keeps it docked.
- **Every system declares `stories`.** Add `stories: false` to each `system.ts`, beside `docs`; `pnpm check` names the ones without it. Where components keep Storybook files, tell the person that `stories: true` shows them as the examples on component pages ([src/platform/modules/systems/README.md](../../modules/systems/README.md)).
- **`section.standalone` is gone.** Remove it from `module.ts`: the immersive frame opens every page that way.
- **The palette's `places` and `paletteOrder` are gone.** Search lists every place on the rail by itself and follows `order`. Remove both from a module's `app.tsx`. Draw its `palette` entries with `PaletteItem` from `#studio/ui`, and without `CommandSeparator` ([src/platform/context/modules.md](../../context/modules.md)).
- **Prototypes have covers.** Add `"cover": "auto"` to every prototype's `meta.json` that has no `cover`, archived ones too, whoever owns them: the update authorizes that one field. A prototype without it has no picture in the gallery. Tell the person that a prototype's link now opens its Overview, and that links to single artifacts are unchanged.
- **Home is new.** A studio that changed `src/platform/app/pages/home/Home.tsx` keeps what it needs from its version: ask the person. A module's `overview` now spans the page, so show its items as cards. Tell the person that an Admin can lead Home with chosen prototypes, with **Add to Featured** on a prototype's menu ([src/platform/modules/prototypes/README.md#featured](../../modules/prototypes/README.md#featured)).
- **Publishing can take the cards' pictures.** Add `pnpm studio covers --deploy --into dist --last --within 240` after the build in the team's publishing workflow, on a machine with Chrome ([src/platform/context/publishing.md#cards-pictures](../../context/publishing.md#cards-pictures)). Where the host builds the studio itself and has no browser, leave it out: cards and the views on canvases draw live. Tell a team that publishes canvases full of long pages that those stay slow in Safari until its workflow takes pictures.
- **Canvases show pictures of their views.** Run `pnpm studio covers --browser` on each computer that edits, which gets a small browser only when there is no Chrome. A studio that publishes with `pnpm studio covers --within` has more pictures to take the first time: raise the limit if its log says some are left. Views already on a canvas keep their heights, so long pages look cut off: ask the person whether to show them whole, in their own prototypes. Then, for each canvas, `describe` it and `update` the views' `ids` with `height: "page"` ([src/platform/modules/canvas/skills/use-canvas/SKILL.md](../../modules/canvas/skills/use-canvas/SKILL.md)). Before this release every view was placed 338 tall, so one of another height was resized by a person: leave it as it is unless they say to include it.
- **The mark is new.** A studio that put its own logo in `src/platform/app/shell/Logo.tsx` keeps it: give it the 18px square box the navigation draws. Home shows Design Studio's mark in its grid of dots, whatever the navigation shows: offer to redraw it from the studio's own logo, in `PIXELS` and `CURSOR` (`src/platform/app/pages/home/MarkGrid.tsx`).
