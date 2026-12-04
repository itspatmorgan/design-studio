// Render: opens a prototype's views the way a person would, in light and dark, and reports what went wrong.
// It is the agent's way to "inspect rendered results": each view loads in a headless browser on a
// temporary dev server (or one already running, with url), console errors, page errors and failed requests
// are collected, and a screenshot of each view is saved for the agent to look at.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const SCHEMES = ['light', 'dark'];
const SETTLED =
  '[data-preview-state="ready"], [data-preview-state="error"], [data-artifact-phase="ready"], [data-artifact-phase="error"]';
const INSTALL_BROWSER = 'Install the browser once with `pnpm exec playwright install chromium`, then run this again.';

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

async function waitForServer(url, child, timeout = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) throw new Error('The dev server stopped.');
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not listening yet */
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error(`The dev server did not answer at ${url}.`);
}

// The prototype's renderable files from the manifest, refreshed first so new files and identities are in it.
// New files get their permanent identity first, as the dev server would give them.
function artifactsOf(key, id) {
  const quiet = { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' };
  let identifyProblem = '';
  try {
    execFileSync(
      process.execPath,
      ['src/platform/node/cli/studio.js', 'identify', `src/prototypes/${key}/${id}`, '--yes'],
      quiet,
    );
  } catch (error) {
    identifyProblem = /Error: (.+)/.exec(error.stderr ?? '')?.[1] ?? '';
  }
  execFileSync(process.execPath, ['src/platform/node/build/build-manifest.js'], quiet);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/prototypes/manifest.json'), 'utf8'));
  const prototype = manifest.prototypes.find(p => p.contributorKey === key && p.id === id);
  if (!prototype) throw new Error(`src/prototypes/${key}/${id} is not in the manifest. Run pnpm build to see why.`);
  const artifacts = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public/prototypes/artifacts', key, `${id}.json`), 'utf8'),
  );
  return { prototype, artifacts, identifyProblem };
}

// Renders the views of src/prototypes/<key>/<id> (or only `only`, a path inside the prototype, of any file type).
// Returns { results: [{ path, scheme, state, problems, screenshot }], outDir }.
export async function renderPrototype({ key, id, only, url, outDir }) {
  const { prototype, artifacts, identifyProblem } = artifactsOf(key, id);
  const targets = only ? artifacts.filter(a => a.path === only) : artifacts.filter(a => a.fileType === 'view');
  if (!targets.length)
    throw new Error(
      only
        ? `${only} is not a file Studio shows in src/prototypes/${key}/${id}. ${identifyProblem || 'Run pnpm build to see why.'}`
        : 'The prototype has no views.',
    );

  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    throw new Error(`Playwright is not installed. Run pnpm install. ${INSTALL_BROWSER}`);
  }
  let browser;
  try {
    browser = await chromium.launch();
  } catch (error) {
    throw new Error(/Executable doesn't exist|install/i.test(error.message) ? INSTALL_BROWSER : error.message);
  }

  let server = null;
  const out = outDir ?? fs.mkdtempSync(path.join(os.tmpdir(), `studio-render-${id}-`));
  fs.mkdirSync(out, { recursive: true });
  try {
    let base = url?.replace(/\/$/, '');
    if (!base) {
      const port = await freePort();
      base = `http://127.0.0.1:${port}`;
      server = spawn(
        process.execPath,
        [
          path.join(ROOT, 'node_modules/vite/bin/vite.js'),
          '--host',
          '127.0.0.1',
          '--port',
          String(port),
          '--strictPort',
        ],
        { cwd: ROOT, stdio: 'ignore', detached: process.platform !== 'win32' },
      );
      await waitForServer(base, server);
    }
    const results = [];
    for (const artifact of targets)
      for (const scheme of SCHEMES) {
        const problems = [];
        const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, colorScheme: scheme });
        page.on('console', message => {
          if (message.type() === 'error')
            problems.push(
              `console: ${message
                .text()
                .replace(/%[osdifcO]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 300)}`,
            );
        });
        page.on('pageerror', error => problems.push(`error: ${String(error.message ?? error).slice(0, 300)}`));
        page.on('response', response => {
          if (response.status() >= 400 && response.url().startsWith(base))
            problems.push(`request: ${response.status()} ${response.url().slice(base.length)}`);
        });
        const address = `${base}/prototypes/${prototype.studioId}/artifacts/${artifact.studioId}`;
        let state = 'timeout';
        try {
          await page.goto(address, { waitUntil: 'load', timeout: 60000 });
          const settled = await page.waitForSelector(SETTLED, { timeout: 45000 });
          state =
            (await settled.getAttribute('data-preview-state')) ??
            (await settled.getAttribute('data-artifact-phase')) ??
            'ready';
          // Let effects, fonts and late requests finish before judging.
          await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
          await page.waitForTimeout(500);
        } catch (error) {
          problems.push(`load: ${error.message.split('\n')[0]}`);
        }
        if (state === 'error') problems.push('The view reported an error state. Its message is in the screenshot.');
        const screenshot = path.join(out, `${artifact.path.replace(/[\\/]/g, '__')}-${scheme}.png`);
        const frame = await page.$('[data-preview-state]');
        await (frame ?? page).screenshot({ path: screenshot }).catch(() => page.screenshot({ path: screenshot }));
        await page.close();
        results.push({ path: artifact.path, scheme, state, problems: [...new Set(problems)], screenshot });
      }
    return { results, outDir: out, address: base };
  } finally {
    await browser.close();
    if (server) {
      try {
        if (process.platform === 'win32') server.kill();
        else process.kill(-server.pid);
      } catch {
        /* already stopped */
      }
    }
  }
}
