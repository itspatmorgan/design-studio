// Media's one route, while the app runs locally (POST /__studio/media/status): how the hosted files at the paths it's given
// stand, for the marks other pages show beside them (app.tsx). Reading only, for any contributor.
import { defineRoutes, objectInput, RouteError } from '#studio/module';
import { readConfig } from './node/config.ts';
import { fileStates } from './node/media.ts';

const MAX_PATHS = 500;
const RELATIVE = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[^\0\\]{1,512}$/s;

export default defineRoutes({
  status: {
    allow: 'contributor',
    input: (body: unknown) => {
      const { paths } = objectInput(body);
      if (
        !Array.isArray(paths) ||
        paths.length > MAX_PATHS ||
        !paths.every(p => typeof p === 'string' && RELATIVE.test(p))
      )
        throw new RouteError(`Give up to ${MAX_PATHS} repository paths.`);
      return { paths: paths as string[] };
    },
    run: async ({ input: { paths }, root }) => ({
      files: await fileStates(root, paths),
      /** Whether Media is set up, so what isn't uploaded yet is on its way. */
      ready: Boolean(readConfig(root)?.gateway),
    }),
  },
});
