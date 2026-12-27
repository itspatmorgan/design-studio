import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { picturesIn } from './pictures.ts';

const QUERY = '.excalidraw?pictures';

// `<canvas>.excalidraw?pictures` is the pictures that canvas shows, each path with its published address (loader.ts), so
// the build carries exactly those files and stops if one is missing.
export default function canvasPictures(): Plugin {
  return {
    name: 'studio-canvas-pictures',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith(QUERY)) return null;
      const file = id.slice(0, -'?pictures'.length);
      this.addWatchFile(file);
      const imports: string[] = [];
      const entries = picturesIn(fs.readFileSync(file, 'utf8')).map((picture, i) => {
        const at = path.resolve(path.dirname(file), picture);
        if (!fs.existsSync(at))
          this.error(`${file} shows ${picture}, which isn't there. Restore the picture, or take it off the canvas.`);
        imports.push(`import p${i} from ${JSON.stringify(`${at}?url`)};`);
        return `${JSON.stringify(picture)}: p${i}`;
      });
      return `${imports.join('\n')}\nexport default { ${entries.join(', ')} };\n`;
    },
  };
}
