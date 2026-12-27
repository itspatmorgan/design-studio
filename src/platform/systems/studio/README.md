# Studio system

Studio supplies Design Studio's application components, theme, and writing conventions. Prototype runtime code cannot import this application toolkit.

Read `AGENTS.md` and [writing context](context/writing.md) for Studio interface work. Components and their API pages live in `components/`; theme implementation lives in `styles/`.

Platform operating context and skills belong to the [platform](../../README.md). Design-system authoring procedures belong to the [Systems module](../../modules/systems/README.md). Studio currently has no specialized system skills.

`components.json` records this system’s upstream shadcn choices. It does not capture all authored theme or component adaptations. System folders are not independent CLI projects; follow the [Systems configuration contract](../../modules/systems/README.md#structure) for isolated generation.

## Platform brand assets

The navigation uses the unboxed mark in [Logo.tsx](../../app/shell/Logo.tsx), and Home draws it in dots from its own shapes in [MarkGrid.tsx](../../app/pages/home/MarkGrid.tsx): change both for another logo. External placements use the square tiles below. Both tile variants share a 64-unit square, a 14-unit corner radius, and the mark, a D in braille with a cursor in the place the letter leaves empty. Center the mark on the square its pixels make, half the tile's width, and let the cursor hang out of it: centering its whole outline looks off. Preserve the complete square when resizing; do not crop to the mark.

| Placement | Asset | Size |
| --- | --- | --- |
| Light surface | `public/brand/design-studio-light.svg` and `.png` | SVG and 512 × 512 PNG |
| Dark surface | `public/brand/design-studio-dark.svg` and `.png` | SVG and 512 × 512 PNG |
| Browser tab | `public/favicon.svg` | A dark tile in the browser's light scheme and a light one in its dark scheme, so it stands out in the tab bar |
| Browser fallback | `public/favicon.ico` | 16, 32, and 48 px |
| Apple touch icon | `public/apple-touch-icon.png` | 180 × 180 |
| Open Graph and Twitter | `public/images/design-studio-social.png` | 1200 × 630 |
| GitHub repository social preview | `.github/images/social-preview.png` | 1280 × 640, at 2x |
| README banner | `.github/images/readme-banner-light.jpg` and `-dark.jpg` | 2400 × 1260 |
| README pictures, in a browser window | `.github/images/`: `home`, `overview`, `prototype` and `system`, each `-light.webp` and `-dark.webp` | 1600 wide |
| Canvas screenshot in the banner | `.github/images/canvas-light.jpg` and `-dark.jpg` | 1600 × 1000 |

`.github/images/` is only for this repository's page on GitHub, so its pictures aren't part of any published studio.

The two sharing images are one design, drawn as [a visual in the maintainer's own studio](https://studio.itspatmorgan.com/prototypes/s4nw56wgamxh2n3k/artifacts/ha9kpra7nmxpsj45) with its own design system: export it at both sizes and replace the files. It's the same in light and dark, because link previews don't follow the viewer's theme. A studio with its own card declares it as `share` in `studio.config.json`.

Upload the GitHub one through the repository's **Settings → General → Social preview**. Changing the file here does not update that setting.

README pictures show the real interface with the supplied samples, never private work. The README picks light or dark with `<picture>`, falling back to light. Retake all of them, in both modes, after an interface change they show:

1. Run a clean studio as the sample contributor, and run `pnpm studio covers` so every card has its picture.
2. Capture each page at 1440 × 900 and 2x, with the navigation docked, no hover or open menu, and fonts and previews loaded: Home, the Echo app's Overview, its Feedback Inbox, the Echo website's Review Board, and the Product system's Button. Save them at 1600 × 1000.
3. Put each one but the canvas in a browser window, so it stands off GitHub's page: open [readme-window.html](assets/brand/readme-window.html) at 2x in the matching color scheme, point its image at the screenshot, capture `.window` with a transparent background, and save it as WebP.
4. Render [readme-banner.html](assets/brand/readme-banner.html) at 1200 × 630 and 2x in each color scheme. It shows the canvas screenshot, so take that first.

When changing the mark, update the navigation shapes and public tile SVGs together, then regenerate the raster icons and sharing images. Raise the `?v=` on the icon links in `src/index.html` too, so browsers that kept the old icon fetch the new one. See [Publishing](../../context/publishing.md#social-link-previews) for the metadata and public URL setup.
