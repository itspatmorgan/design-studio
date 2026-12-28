// #studio/server: Node only. Running a module's dev-server routes outside the dev server, for its own tests, and what a
// module's Node code needs of the platform.

/** Runs one of a module's routes with a made-up asker, a request body and a repository folder, and answers with a
 * status and a JSON body, exactly as the dev server would. */
export { callRoute } from '../node/lib/module-routes.ts';
/** What callRoute takes and answers. */
export type { RouteAnswer, RouteCall, RouteSection } from '../node/lib/module-routes.ts';
/** A view's own page, as the app embeds it: for drawing one view outside the app, such as a module's exports. */
export { previewUrl, type Config as PreviewConfig } from '../modules/view/preview/address.ts';
/** Whether a module is on in studio.config.json, for Node code that does more while another module is on (worksWith). */
export { moduleEnabled } from '../node/lib/modules.js';
