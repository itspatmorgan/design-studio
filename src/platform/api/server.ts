// #studio/server: Node only. Running a module's dev-server routes outside the dev server, for its own tests, and what a
// module's Node code needs of the platform.

import { PROTOTYPE_SYSTEMS } from '../modules/systems/node/systems.js';

/** Runs one of a module's routes with a made-up asker, a request body and a repository folder, and answers with a
 * status and a JSON body, exactly as the dev server would. */
export { callRoute } from '../node/lib/module-routes.ts';
/** What callRoute takes and answers. */
export type { RouteAnswer, RouteCall, RouteSection } from '../node/lib/module-routes.ts';
/** A view's own page, as the app embeds it: for drawing one view outside the app, such as a module's exports. */
export { previewUrl, type Config as PreviewConfig } from '../modules/view/preview/address.ts';
/** Whether a module is on in studio.config.json, for Node code that does more while another module is on (worksWith). */
export { moduleEnabled } from '../node/lib/modules.js';
/** The browser this computer draws pictures with, for a module that draws its own. Close it when done. */
export { openBrowser } from '../node/lib/browser.ts';

/** A design system prototypes may use: its folder's name, its permanent ID, and its folder in the repository. */
export type PrototypeSystem = { key: string; studioId: string; dir: string };
/** Every design system prototypes may use, for Node code that reads what a system says for itself, such as its skills. */
export const prototypeSystems = (): PrototypeSystem[] =>
  Object.entries(PROTOTYPE_SYSTEMS as Record<string, { studioId: string; dir: string }>).map(
    ([key, { studioId, dir }]) => ({ key, studioId, dir: dir.replace(/\/$/, '') }),
  );
