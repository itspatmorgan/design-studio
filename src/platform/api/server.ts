// #studio/server: running a module's dev-server routes outside the dev server, for a module's own tests. Node only.

/** Runs one of a module's routes with a made-up asker, a request body and a repository folder, and answers with a
 * status and a JSON body, exactly as the dev server would. */
export { callRoute } from '../node/lib/module-routes.ts';
/** What callRoute takes and answers. */
export type { RouteAnswer, RouteCall, RouteSection } from '../node/lib/module-routes.ts';
