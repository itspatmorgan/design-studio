import { defineRoutes, RouteError, type RouteAllow } from '#studio/module';
import { createSystem } from './node/create-system.js';
import { systemRoute } from './node/routes.js';
import { systemAction } from '../../node/lib/system-actions.js';

// Each route keeps its own checks of who may change which system (canWriteSource, canPerform); `allow` is the least
// each needs. Their errors carry the status to answer with.
const passThrough = (body: unknown) => body;
const sourceRoute = (name: string) => ({
  allow: 'anyone' as RouteAllow,
  input: passThrough,
  // systemRoute answers with a status and a body; a failure keeps its other fields (a 409's code).
  run: async ({ asker, input, root }: { asker: { key: string | null }; input: unknown; root: string }) => {
    const answer = (await systemRoute(root, name, asker.key, input)) as { status?: number; body: object };
    if (answer.status && answer.status >= 400) {
      const { error, ...detail } = answer.body as { error?: string };
      throw new RouteError(error ?? 'Could not access Systems.', answer.status, detail);
    }
    return answer.body;
  },
});

export default defineRoutes({
  source: sourceRoute('source'),
  skill: sourceRoute('skill'),
  'component-docs': sourceRoute('component-docs'),
  action: {
    allow: 'contributor',
    input: passThrough,
    run: ({ asker, input, root }) => systemAction(root, asker.key, input),
  },
  create: {
    allow: 'admin',
    input: passThrough,
    run: ({ asker, input, root }) => createSystem(root, asker.key, input),
  },
});
