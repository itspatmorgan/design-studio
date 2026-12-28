import type { ModuleBuild } from '#studio/module';
import { readConfig } from './node/config.ts';
import { FOLDER, MANIFEST, pull } from './node/media.ts';
import { fetchPictures, savePictures } from './node/pictures.ts';

const ROOT = process.cwd();

// Hosted files are downloaded before the manifest is built for pnpm dev or pnpm build, so every check and build step after
// it, such as another module's check that a file it names exists, finds them where they belong.
export default {
  keeps: { folder: FOLDER, manifest: MANIFEST, takesFiles: () => Boolean(readConfig(ROOT)?.gateway) },
  pictures: {
    fetch: async wanted => {
      const gateway = readConfig(ROOT)?.gateway;
      return gateway ? fetchPictures(gateway, wanted) : 0;
    },
    save: async taken => {
      const gateway = readConfig(ROOT)?.gateway;
      return gateway ? savePictures(gateway, taken) : false;
    },
  },
  async prepare({ root, deploy, out }) {
    const gateway = readConfig(root)?.gateway;
    if (!gateway) return;
    try {
      await pull(root, { gateway, log: message => out.log(message) });
    } catch (e) {
      // A published site without its files would look broken, so its build stops. The dev server opens without them.
      if (deploy) throw e;
      out.warn(`media: ${(e as Error).message} Files missing here won't show until \`pnpm media pull\` works.`);
    }
  },
} satisfies ModuleBuild;
