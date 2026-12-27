import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Plugin } from 'vite';
import { FONTS_PATH } from './fontsPath.ts';
import { picturesIn } from './pictures.ts';

const QUERY = '.excalidraw?pictures';

// `<canvas>.excalidraw?pictures` is the pictures that canvas shows, each path with its published address (loader.ts), so
// the build carries exactly those files and stops if one is missing.
function canvasPictures(): Plugin {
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

/** Excalidraw's fonts, as `fonts/<family>/<file>`, without the 13 MB one for Chinese, Japanese and Korean. */
function fontFiles() {
  const dir = path.dirname(createRequire(import.meta.url).resolve('@excalidraw/excalidraw'));
  const root = path.join(dir.slice(0, dir.lastIndexOf(`${path.sep}dist`)), 'dist/prod');
  const names = fs.readdirSync(path.join(root, 'fonts'), { recursive: true, encoding: 'utf8' });
  return new Map(
    names
      .filter(name => name.endsWith('.woff2') && !name.startsWith('Xiaolai'))
      .map(name => [`fonts/${name.split(path.sep).join('/')}`, path.join(root, 'fonts', name)]),
  );
}

// Serves Excalidraw's fonts from the studio, where fonts.ts points it.
function canvasFonts(): Plugin {
  return {
    name: 'studio-canvas-fonts',
    configureServer(server) {
      const files = fontFiles();
      const base = `${server.config.base}${FONTS_PATH}/`;
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] ?? '';
        const file = url.startsWith(base) ? files.get(url.slice(base.length)) : undefined;
        if (!file) return next();
        res.setHeader('Content-Type', 'font/woff2');
        res.end(fs.readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of fontFiles())
        this.emitFile({ type: 'asset', fileName: `${FONTS_PATH}/${name}`, source: fs.readFileSync(file) });
    },
  };
}

export default () => [canvasPictures(), canvasFonts()];
