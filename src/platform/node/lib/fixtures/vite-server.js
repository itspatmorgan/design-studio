import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';

// A Vite server on the studio's own config, for tests that load browser modules through it. It keeps its optimized
// dependencies in a cache of its own: in the studio's node_modules/.vite it would replace a running dev server's, under a
// new hash, and the next package a view needed would fail to load there.
export async function studioViteServer() {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-test-vite-'));
  const server = await createServer({
    configFile: path.resolve('vite.config.ts'),
    configLoader: 'native',
    cacheDir,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const close = server.close.bind(server);
  server.close = async () => {
    await close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  };
  return server;
}
