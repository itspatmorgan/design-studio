import type { ModuleSpec } from '#studio/module';

// Media: files in any hosted-media/ folder live in object storage behind a gateway instead of in Git, at their usual paths.
// No page of its own; it says how hosted files stand where other pages list them (app.tsx, server.ts), and works through the dev server and the build (vite.ts, build.ts), `pnpm media` (node/cli.ts) and `pnpm check`
// (check.ts). See README.md.
export default {
  lib: false,
  id: 'media',
  label: 'Media',
  version: '0.1.0',
  requires: '0.8.0',
  description:
    'Keep video, recordings and other large files out of Git, in storage your team owns. Ask your agent to set it up.',
  optional: true,
  settings: { group: 'prototyping', order: 7 },
  instructions: [
    {
      path: 'skills/use-media/',
      when: 'adds large media (video, recordings, big images, exports) or asks about hosted media',
    },
    {
      path: 'skills/set-up-media/',
      when: 'asks to set up Media, or it has to be set up before large files can be kept out of Git',
    },
  ],
} satisfies ModuleSpec;
