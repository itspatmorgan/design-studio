// The formats a visual can take. A format is a named canvas size, independent of any brand: a visual is composed at its
// format's pixel size and scaled to wherever it is shown, so its layout never reflows between a card, a canvas and an export.
// Add one here for a new place visuals go, with its real pixel size, never in a view.

export type Format = {
  label: string;
  /** The canvas a visual is composed on, in CSS pixels. Exports are drawn at this size times the pixel ratio. */
  width: number;
  height: number;
};

export const FORMATS = {
  'link-preview': { label: 'Link preview', width: 1200, height: 630 },
  'repository-preview': { label: 'Repository preview', width: 1280, height: 640 },
  cover: { label: 'Cover', width: 1200, height: 630 },
  card: { label: 'Card', width: 800, height: 450 },
  scene: { label: 'Scene', width: 1120, height: 720 },
  figure: { label: 'Figure', width: 860, height: 720 },
  'figure-wide': { label: 'Wide figure', width: 1240, height: 640 },
  slide: { label: 'Slide', width: 1920, height: 1080 },
  'social-portrait': { label: 'Portrait post', width: 1080, height: 1350 },
  'social-square': { label: 'Square post', width: 1080, height: 1080 },
  story: { label: 'Story', width: 1080, height: 1920 },
} as const satisfies Record<string, Format>;

export type FormatId = keyof typeof FORMATS;

export const formatOf = (id: FormatId): Format => FORMATS[id];

/** The CSS aspect-ratio of a format, such as "1200 / 630". */
export const aspectOf = (id: FormatId) => `${FORMATS[id].width} / ${FORMATS[id].height}`;
