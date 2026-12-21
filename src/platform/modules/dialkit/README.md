# DialKit contract

An optional module for tuning a prototype view with [DialKit](https://github.com/joshpuckett/dialkit)'s live dials, then writing the tuned values into the view's code. It works with system and no-system prototypes. Its registered ID is `dialkit`; it appears as **DialKit** under Prototype tools in Studio settings.

## In a view

A view imports `useDialKit` from `@module/dialkit`. It is DialKit's own hook, re-exported, so the config, controls, and returned values are DialKit's ([README](https://github.com/joshpuckett/dialkit#readme)). A view taken out of Studio keeps working by importing it from `dialkit` and rendering DialKit's `<DialRoot />`.

DialKit's **Save** writes tuned values into the view itself (its [rules](https://github.com/joshpuckett/dialkit/blob/main/docs/reference.md#save-changes)): it follows a config kept in a `const` or imported from another file, and copies a prompt for an agent for anything it can't write. Remove rewrites the config in Studio, so it needs:

- each group named by a unique string literal: `useDialKit('Card', { … })`;
- the config written as an object literal in the call, or in a `const` in the same file;
- each dial's default written as a literal: a number, `[default, min, max, step]`, a boolean, a string, or a typed control object.

Anything else fails with a message naming the dial, and nothing is written.

## Surfaces

- **Panel.** The library loads DialKit's own panel (`DialRoot`) only in a local Studio's view preview (`data-preview-surface="page"` on the preview document; [View contract](../view/README.md)), in Studio's light or dark mode. Published sites, document and canvas embeds, and production builds get the hook's values with no panel. The panel's behavior is DialKit's: each group's reset, versions, Save and Copy, locking a dial, dragging it by its collapsed button, and its keyboard shortcuts. A lone group titles the panel; several sit under DialKit. Tuning and versions stay in memory until reload.
- **Studio's curation.** A small stylesheet in `lib/panel.tsx` adds four things to DialKit's panel: Studio's popover look (one white card, near-black in dark mode, with a hairline ring, a large shadow, and a hairline between groups, in place of DialKit 3's separate flat gray cards with no shadow); one line ("No dials yet. Ask your agent to add some.") in place of a group's controls until it has dials, as right after **Add DialKit**; Studio's outline sliders icon on the collapsed button; and DialKit's playback speed button only when a view has a progress dial or a timeline, the only things it slows. It selects DialKit's class names, so a DialKit release can break it: check it after each upgrade (below).
- **Save** comes from DialKit's Vite helper, which `vite.ts` adds to the dev server while the module is on. It writes the selected version's values only from this machine, or from a Codespace's forwarded port (`allowRemote`), and refuses a file changed since the view loaded it. Studio adds nothing to it: its states, errors, and Copy prompt fallback are DialKit's.
- **Add DialKit** and **Remove DialKit** are in a view's file-tree menu (`ModuleApp.artifactActions`). Add imports the hook and starts an empty group at the top of the view's component for the agent to fill. Remove replaces each group with a plain object of its values, using the open preview's live values when the view is open, and removes the import and any config constant only the hook used. Both prepare the new source through this module's `transform` route and save it with Studio's version-checked source write. Which one shows comes from `build.ts`, which lists the views that import the library.
- **Hide DialKit / Show DialKit** is in the open prototype's menu while any of its views uses DialKit, and on ⌘⇧; (Ctrl+Shift+; elsewhere) in the app or the preview. The choice is remembered in this browser.

## Implementation

- `lib/index.tsx`: the public hook; loads `lib/panel.tsx` in a local view preview.
- `lib/panel.tsx`: DialKit's panel in Studio's color mode, Studio's curation of it, the shortcut, and live values for Remove.
- `lib/shared.ts`: the hidden setting, the shortcut, and the same-origin channel between the app and a preview.
- `vite.ts`: DialKit's Save helper.
- `node/source.ts`: the pure Add and Remove source transforms, tested in `source.test.ts`; `server.ts` serves them. Neither reads or writes files.
- `app.tsx`: menu actions. `build.ts`: the views that use DialKit.

## Checking the panel

There is no automated browser check for the panel. After upgrading `dialkit`, open the sample Echo app overview (two groups) in light and dark and check that the panel follows Studio's mode and keeps Studio's popover look (one card, ring, shadow, a hairline between groups); that the speed button shows only once a group has a progress dial; that Save writes a changed dial into the file, and shows no stale-preview notice after it; that the collapsed button shows the sliders icon, drags and the panel reopens from where it was left; that ⌘⇧; hides and shows it; and that **Add DialKit** on a view without dials, and an empty group beside others, show the one-line hint. Studios that removed the samples use a throwaway view.

`dialkit` is a root dependency. The panel loads DialKit's stylesheet, which the import guard allows for a module library because the package scopes it; repository CSS in module libraries and prototypes stays modular.

Disable or remove the module with the standard [module commands](../../context/modules.md#configuration-and-commands), even while views use it:

- **Off:** `@module/dialkit` resolves to `lib/off.ts`, DialKit's own hook with no panel, so views render the values in their code, as on a published site. The panel, Save helper, menu actions, and shortcut are gone; nothing is rewritten, so turning DialKit on again restores the dials.
- **Removed:** `detach.ts` runs Remove (`removeDials`) on every view that uses DialKit before the module is deleted, so each keeps its dials' default values as plain constants. A view Remove can't handle stops the removal with nothing changed.
