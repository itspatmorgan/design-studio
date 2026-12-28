# Dependency patches

Applied by pnpm on install (`patchedDependencies` in `pnpm-workspace.yaml`).

## `@excalidraw__excalidraw@0.18.0-6917251.patch`

Hides the link icon on canvas items. Applied in two places each in `dist/dev/index.js` and `dist/prod/index.js`.

**What:**

```diff
# renderLinkIcon (paints the icon)
- if (element.link && !appState.selectedElementIds[element.id]) {
+ if (element.link && !appState.selectedElementIds[element.id] && !element.customData?.hideLinkIcon) {

# getElementLinkAtPosition (hit-tests the icon's spot)
- if (element.link && index >= hitElementIndex && isPointHittingLink(
+ if (element.link && !element.customData?.hideLinkIcon && index >= hitElementIndex && isPointHittingLink(
```

The files are big only because the prod build is minified onto one line, so the diff
carries that whole line.

**Why:** views on a canvas are Excalidraw `embeddable` elements whose `link` is the URL of the
item they show, so Excalidraw paints its link icon on every one. The icon is drawn on the
canvas (CSS can't hide it) and there's no option to turn it off. Hiding the icon isn't
enough: its spot still answers hovers and clicks, so hovering it showed a tooltip with the
raw URL, the cursor turned to a pointer, and clicking opened the URL. Items on a canvas set
`customData.hideLinkIcon` (`normalizeEmbeds` in `src/platform/modules/canvas/embeds.ts`),
and their title bar is the link instead.

**Upgrading Excalidraw:** pnpm refuses to install if the patch no longer applies.

1. `pnpm patch @excalidraw/excalidraw@<new-version>`
2. In the printed folder, find `renderLinkIcon` and `getElementLinkAtPosition` (`grep -l` across `dist/dev` and
   `dist/prod`; some versions keep one in a chunk file, whose name is hashed and changes) and add the condition to each.
3. `pnpm patch-commit <folder>`, delete the old patch, and update the version in
   `package.json` and the canvas module's `module.ts`. Check that the classes `canvas.css` and `ControlTooltip.tsx`
   name still exist. Check a canvas shows no icon and hovering a view's top-right corner shows no URL tooltip.
4. If the asset size check stops the commit, drop the unchanged minified lines from the start of the patch's `dist/prod`
   hunk and correct its `@@` line, then `pnpm install`. They're context only, hundreds of KB long.

**Remove when** Excalidraw offers a built-in way to hide the icon.
