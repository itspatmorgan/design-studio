import { defineRoutes, objectInput, RouteError } from '#studio/module';
import { addDials, removeDials, type PanelValues } from './node/source.ts';

const MAX_SOURCE = 750 * 1024;
const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
const panelsOf = (value: unknown): PanelValues[] => {
  if (value === undefined) return [];
  if (
    !Array.isArray(value) ||
    value.length > 64 ||
    !value.every(p => record(p) && typeof p.name === 'string' && record(p.values))
  )
    throw new RouteError('Invalid DialKit values.', 422);
  return value as PanelValues[];
};

// Prepares a view's new source; the caller writes it through Studio's ordinary, version-checked save, so this
// route never reads or writes files itself.
export default defineRoutes({
  transform: {
    allow: 'anyone',
    input: (body: unknown) => {
      const input = objectInput(body, 'DialKit request');
      if (typeof input.source !== 'string' || input.source.length > MAX_SOURCE)
        throw new RouteError('Invalid DialKit request.', 422);
      if (input.action === 'add' && (typeof input.group !== 'string' || !input.group.trim()))
        throw new RouteError('Invalid DialKit request.', 422);
      if (input.action !== 'add' && input.action !== 'remove') throw new RouteError('Invalid DialKit request.', 422);
      return {
        action: input.action,
        source: input.source,
        group: input.group as string,
        panels: input.action === 'add' ? [] : panelsOf(input.panels),
      };
    },
    run: ({ input: { action, source, group, panels } }) => {
      try {
        if (action === 'add') return { content: addDials(source, group) };
        return { content: removeDials(source, panels) };
      } catch (error) {
        throw new RouteError(error instanceof Error ? error.message : 'Couldn’t change this view.', 422);
      }
    },
  },
});
