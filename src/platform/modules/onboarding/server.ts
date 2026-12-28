import { defineRoutes, objectInput, RouteError } from '#studio/module';
import { claimWelcome } from './node/progress.js';

export default defineRoutes({
  progress: {
    allow: 'anyone',
    input: (body: unknown) => {
      const input = objectInput(body, 'Welcome request');
      if (input.action !== 'claim' || Object.keys(input).some(key => key !== 'action'))
        throw new RouteError('Invalid Welcome request.');
      return input;
    },
    run: ({ asker, root }) => ({ show: claimWelcome(root, asker.key) }),
  },
});
