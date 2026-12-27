// Installed before the entry module: an old HTML response can reference an asset
// removed by a new deployment, so recovery cannot depend on that module loading.
export function installDeploymentRecovery(win, base) {
  const parameter = '_studio_reload';
  const key = `studio:deployment-recovery:${base}`;
  const cooldown = 60_000;
  let recovering = false;
  function recover() {
    if (recovering || win.navigator.onLine === false) return false;
    const url = new URL(win.location.href);
    const now = Date.now();
    let previous = Number(url.searchParams.get(parameter)) || 0;
    try {
      previous = Math.max(previous, Number(win.sessionStorage.getItem(key)) || 0);
    } catch {
      /* Storage may be unavailable. The URL still bounds retries. */
    }
    if (previous && now - previous < cooldown) return false;
    recovering = true;
    try {
      win.sessionStorage.setItem(key, String(now));
    } catch {
      /* URL fallback below. */
    }
    url.searchParams.set(parameter, String(now));
    const reload = () => win.location.replace(url.href);
    forgetPages().then(reload, reload);
    return true;
  }
  // A host that answers for a missing file with index.html can leave the browser holding that page as the file, for as
  // long as the file's cache rule says. Reloading alone would find it again, so each one is fetched afresh first.
  function forgetPages() {
    const site = new URL(base, win.location.origin);
    const named = [...win.document.querySelectorAll('script[src], link[href]')].map(e => e.src || e.href);
    const loaded = win.performance.getEntriesByType('resource').map(entry => entry.name);
    const assets = [...new Set([...named, ...loaded])].filter(href => href.startsWith(`${site.href}assets/`));
    const refresh = async href => {
      const kept = await win.fetch(href);
      if (/^text\/html/.test(kept.headers.get('content-type') ?? '')) await win.fetch(href, { cache: 'reload' });
    };
    const patience = new Promise(done => win.setTimeout(done, 5000));
    return Promise.race([Promise.allSettled(assets.map(refresh)), patience]);
  }
  function explain() {
    if (recovering) return;
    const root = win.document.getElementById('root');
    if (root && !root.hasChildNodes())
      root.textContent = 'This viewing site could not load. Check your connection and refresh the page to try again.';
  }
  win.addEventListener('vite:preloadError', event => {
    if (recover()) event.preventDefault();
    else explain();
  });
  win.addEventListener(
    'error',
    event => {
      const script = event.target;
      if (script?.tagName !== 'SCRIPT' || script.type !== 'module' || !script.src) return;
      const asset = new URL(script.src, win.location.href);
      const site = new URL(base, win.location.origin);
      if (asset.origin !== site.origin || !asset.pathname.startsWith(`${site.pathname}assets/`)) return;
      if (!recover()) explain();
    },
    true,
  );
}

export default function deploymentRecovery() {
  let base;
  return {
    name: 'studio-deployment-recovery',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler() {
        return [
          {
            tag: 'script',
            children: `(${installDeploymentRecovery.toString()})(window,${JSON.stringify(base)});`,
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  };
}
