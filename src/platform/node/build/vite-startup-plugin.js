// Starts the downloads a page is certain to need while the browser is still reading index.html. The entry
// (src/platform/app/main.tsx) picks between the app and a view's preview, so without this the browser finds the chosen
// one's code only after the entry has arrived and run, and what the studio holds only after that code has run too.
const APP = 'platform/app/StudioRoot.tsx';
const PREVIEW = 'platform/modules/view/preview/main.tsx';

/** A module's own file and every file it imports, in a finished build. */
export function startupFiles(bundle, module) {
  const chunks = Object.values(bundle).filter(file => file.type === 'chunk');
  const start = chunks.find(chunk => chunk.facadeModuleId?.split('\\').join('/').endsWith(`/src/${module}`));
  if (!start) throw new Error(`The build has no file for ${module}, which index.html starts.`);
  const files = new Set();
  const visit = name => {
    if (files.has(name) || bundle[name]?.type !== 'chunk') return;
    files.add(name);
    bundle[name].imports.forEach(visit);
  };
  visit(start.fileName);
  return [...files];
}

// Runs in the page, as text.
export function installStartup(win, base, app, preview) {
  const previewing = new URLSearchParams(win.location.search).get('studio-preview') === '1';
  const add = attributes => {
    const link = win.document.createElement('link');
    for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value);
    win.document.head.append(link);
  };
  for (const file of previewing ? preview : app) add({ rel: 'modulepreload', crossorigin: '', href: base + file });
  // What the studio holds, which every page of the app reads (loadManifest, src/platform/app/data/manifest.ts).
  if (!previewing) add({ rel: 'preload', as: 'fetch', crossorigin: '', href: `${base}prototypes/manifest.json` });
}

export default function startup() {
  let base;
  return {
    name: 'studio-startup',
    // A downloaded prototype is one page, with nothing left to download.
    apply: (config, { command }) => command === 'build' && !process.env.STUDIO_DOWNLOAD,
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        // The entry's own files are already in the page.
        const files = module => startupFiles(bundle, module).filter(file => !html.includes(file));
        const args = [base, files(APP), files(PREVIEW)].map(value => JSON.stringify(value)).join(',');
        return [{ tag: 'script', children: `(${installStartup.toString()})(window,${args});`, injectTo: 'head' }];
      },
    },
  };
}
