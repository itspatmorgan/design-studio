// A view's own page: the address the app embeds a view at (PreviewHost), and the configuration it carries. Plain values
// with no browser types, so Node can build one too, to take a view's picture (cover-pictures.ts). protocol.ts validates what arrives and carries the messages after.
export type Target = {
  contributor: string;
  prototype: string;
  prototypeId: string | null;
  artifact: string;
  artifactId: string | null;
};
export type Surface = 'page' | 'embed';
// `still`: an embed holds its motion once rendered (README.md#still-embeds). `reduced`: it's drawn at under half its size,
// as on a card (README.md#reduced-embeds). A page is never either.
export type Config = {
  target: Target;
  href: string;
  dark: boolean;
  surface: Surface;
  still: boolean;
  reduced: boolean;
};

// `page` is the document that runs the app (src/platform/app/data/downloaded.ts appPage).
export function previewUrl(config: Config, session: string, page: string) {
  const params = new URLSearchParams({ 'studio-preview': '1', session, config: JSON.stringify(config) });
  return page + '?' + params;
}
