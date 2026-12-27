import { test } from 'node:test';
import assert from 'node:assert/strict';
import recovery, { installDeploymentRecovery } from './vite-deployment-recovery-plugin.js';

// Lets the recovery fetch what it needs before it reloads.
const settled = () => new Promise(done => setTimeout(done, 5));

function fixture(
  href = 'https://example.test/studio/prototypes/sam/flow?view=main#details',
  unavailable = false,
  { files = [], kept = () => 'text/javascript' } = {},
) {
  const handlers = new Map();
  const values = new Map();
  const replacements = [];
  const fetched = [];
  const root = { hasChildNodes: () => false, textContent: '' };
  const win = {
    navigator: { onLine: true },
    document: { getElementById: () => root, querySelectorAll: () => files.map(src => ({ src })) },
    performance: { getEntriesByType: () => [] },
    setTimeout: () => 0,
    fetch: async (url, options) => {
      fetched.push([url, options?.cache]);
      return new Response('', { headers: { 'content-type': kept(url) } });
    },
    location: { href, origin: new URL(href).origin, replace: url => replacements.push(url) },
    sessionStorage: {
      getItem: key => {
        if (unavailable) throw Error('blocked');
        return values.get(key);
      },
      setItem: (key, value) => {
        if (unavailable) throw Error('blocked');
        values.set(key, value);
      },
    },
    addEventListener: (name, handler) => handlers.set(name, handler),
  };
  installDeploymentRecovery(win, '/studio/');
  return { win, handlers, replacements, values, root, fetched };
}

test('chunk failures refresh once, preserving the route, search and hash', async () => {
  const f = fixture();
  let prevented = 0;
  const event = { preventDefault: () => prevented++ };
  f.handlers.get('vite:preloadError')(event);
  f.handlers.get('vite:preloadError')(event);
  await settled();
  assert.equal(f.replacements.length, 1);
  assert.equal(prevented, 1);
  const url = new URL(f.replacements[0]);
  assert.equal(url.pathname, '/studio/prototypes/sam/flow');
  assert.equal(url.searchParams.get('view'), 'main');
  assert.equal(url.hash, '#details');
  assert.ok(Number(url.searchParams.get('_studio_reload')) > 0);
  const next = fixture(f.replacements[0], true);
  next.handlers.get('vite:preloadError')(event);
  await settled();
  assert.equal(next.replacements.length, 0, 'even blocked storage cannot cause a reload loop');
});

test('entry failures recover before the app loads, while unrelated errors and offline failures do not reload', async () => {
  const f = fixture();
  const error = f.handlers.get('error');
  error({ target: { tagName: 'IMG', src: 'https://example.test/studio/assets/image.png' } });
  error({ target: { tagName: 'SCRIPT', type: 'module', src: 'https://other.test/studio/assets/app.js' } });
  error({ target: { tagName: 'SCRIPT', type: 'module', src: 'https://example.test/other/assets/app.js' } });
  assert.equal(f.replacements.length, 0);
  const entry = { target: { tagName: 'SCRIPT', type: 'module', src: 'https://example.test/studio/assets/app.js' } };
  f.win.navigator.onLine = false;
  error(entry);
  assert.equal(f.replacements.length, 0);
  assert.match(f.root.textContent, /Check your connection/);
  f.win.navigator.onLine = true;
  error(entry);
  await settled();
  assert.equal(f.replacements.length, 1);
});

test('session storage also bounds retries when the recovery query was removed', () => {
  const f = fixture();
  f.values.set('studio:deployment-recovery:/studio/', String(Date.now()));
  let prevented = false;
  f.handlers.get('vite:preloadError')({
    preventDefault: () => {
      prevented = true;
    },
  });
  assert.equal(f.replacements.length, 0);
  assert.equal(prevented, false, 'let the app report persistent errors');
  assert.match(f.root.textContent, /could not load/, 'an app that never started says so instead of staying blank');
});

test('a file the browser kept as an HTML page is fetched afresh before the reload', async () => {
  const [good, bad] = ['https://example.test/studio/assets/good.js', 'https://example.test/studio/assets/bad.js'];
  const f = fixture(undefined, false, {
    files: [good, bad, bad, 'https://other.test/studio/assets/theirs.js'],
    kept: url => (url === bad ? 'text/html; charset=utf-8' : 'text/javascript'),
  });
  f.handlers.get('vite:preloadError')({ preventDefault() {} });
  assert.equal(f.replacements.length, 0, 'the reload waits for the fresh copy');
  assert.equal(f.root.textContent, '');
  await settled();
  assert.deepEqual(f.fetched, [
    [good, undefined],
    [bad, undefined],
    [bad, 'reload'],
  ]);
  assert.equal(f.replacements.length, 1);
});

test('the production bootstrap is self contained and runs before the module script', async () => {
  const plugin = recovery();
  assert.equal(plugin.apply, 'build');
  plugin.configResolved({ base: '/studio/' });
  const [script] = plugin.transformIndexHtml.handler();
  assert.equal(script.injectTo, 'head-prepend');
  const f = fixture();
  new Function('window', script.children)(f.win);
  f.handlers.get('vite:preloadError')({ preventDefault() {} });
  await settled();
  assert.equal(f.replacements.length, 1);
});
