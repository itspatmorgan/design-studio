// The Prototypes module's dev-server route: what the front page's board features (featured/featured.ts). A prototype's own
// files are changed through the platform's file operations, not here.
import { fileURLToPath } from 'node:url';
import type { ModuleServer } from '../../core/modules/index.ts';
import { buildManifest } from '../../node/build/build-manifest.js';
import { FeaturedError, changeFeaturedFile } from './node/featured.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));

export default {
  featured: ({ me, body }) => {
    try {
      changeFeaturedFile(root, me, body);
    } catch (error) {
      if (error instanceof FeaturedError) return { status: error.status, body: { error: error.message } };
      throw error;
    }
    const { manifest } = buildManifest();
    return { body: { manifest }, manifest };
  },
} satisfies ModuleServer;
