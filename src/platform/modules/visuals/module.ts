import type { ModuleSpec } from '#studio/module';

// Visuals: the artifact type for brand and creative work. A visual is a view drawn at a named format, so it renders the same
// way on a card, on a canvas, on a website and in an export. It lives in its prototype, as a folder of
// versions that shows as one artifact, with its own page. See README.md.
export default {
  lib: true,
  id: 'visuals',
  label: 'Visuals',
  version: '0.1.0',
  requires: '0.8.0',
  description:
    'Make images for your site, posts and articles from your design system, compare versions and export them.',
  // exports.json is the record of a prototype's saved exports.
  folderArtifact: { data: ['exports.json'] },
  optional: true,
  settings: { group: 'prototyping', order: 6 },
  instructions: [
    { path: 'skills/use-visuals/', when: 'asks to make a visual, add a format, or draw a view at a format' },
  ],
  // What other modules add while they're on. Visuals works without them (README, With other modules).
  worksWith: {
    canvas: 'Add to canvas on a version’s menu, placing it on one of the prototype’s canvases.',
    media:
      'Save to cloud: exports kept with the prototype for everyone with access to the repository, listed on its Exports page.',
  },
} satisfies ModuleSpec;
