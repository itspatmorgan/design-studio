// Cards' pictures against a stand-in gateway, with a GitHub Actions job's credential: a token that's good for only a few
// minutes. Taking pictures can outlast it, so keeping them must ask for a new one, and say plainly when it's refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { fetchPictures, savePictures } from './pictures.ts';

const LIFETIME = 300; // seconds
const picture = (n: number) => `${String(n).padStart(64, '0')}-light.webp`;

// GitHub, which gives out the tokens, and the gateway, which takes one until it expires. `mayKeep` is whether the job is
// the one allowed to keep pictures.
async function studio({ mayKeep = true } = {}) {
  const store = new Map<string, Buffer>();
  let issued = 0;
  const server = http.createServer(async (req, res) => {
    if (req.url!.startsWith('/token')) {
      issued++;
      const claims = Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + LIFETIME, n: issued })).toString(
        'base64url',
      );
      return res.end(JSON.stringify({ value: `head.${claims}.signature` }));
    }
    const claims = /^Bearer head\.(.+)\.signature$/.exec(req.headers.authorization ?? '')?.[1];
    if (!claims || JSON.parse(Buffer.from(claims, 'base64url').toString()).exp * 1000 < Date.now())
      return res.writeHead(401).end();
    const name = req.url!.replace('/pictures/', '');
    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      if (!mayKeep) return res.writeHead(403).end();
      store.set(name, Buffer.concat(chunks));
      return res.writeHead(201).end();
    }
    const stored = store.get(name);
    if (!stored) return res.writeHead(404).end();
    res.writeHead(200, { 'content-length': stored.length }).end(req.method === 'HEAD' ? undefined : stored);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.ACTIONS_ID_TOKEN_REQUEST_URL = `${url}/token?job=1`;
  process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN = 'job';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'media-pictures-'));
  const said: string[] = [];
  const out = { log: (m: string) => void said.push(m), warn: (m: string) => void said.push(m) };
  const names = Array.from({ length: 40 }, (_, n) => picture(n));
  for (const name of names) fs.writeFileSync(path.join(dir, name), name);
  return { url, store, dir, names, said, out, taken: false, issued: () => issued, close: () => server.close() };
}

test('pictures that take longer than a token lasts are still kept', async t => {
  const s = await studio();
  t.after(s.close);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  assert.equal(await fetchPictures(s.url, s), 0);
  // The deploy's pictures took 13 minutes on the run this was found in.
  t.mock.timers.tick(13 * 60 * 1000);
  assert.equal(await savePictures(s.url, s), true, s.said.join('\n'));
  assert.equal(s.store.size, s.names.length);
  assert.equal(s.issued(), 2, 'one token for each stretch, shared by every request made at once');
});

test('a token about to run out is replaced before it does', async t => {
  const s = await studio();
  t.after(s.close);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await fetchPictures(s.url, s);
  t.mock.timers.tick((LIFETIME - 5) * 1000);
  assert.equal(await savePictures(s.url, s), true);
  assert.equal(s.issued(), 2);
});

test('a job that may not keep pictures is told so, and the caller knows they are only here', async t => {
  const s = await studio({ mayKeep: false });
  t.after(s.close);
  assert.equal(await savePictures(s.url, s), false);
  assert.deepEqual(s.said, [
    'media: cards’ pictures are only on this machine: keeping them for everyone needs push access to the repository.',
  ]);
});

test('the pictures the bucket has are fetched, the rest are left to take, and only new work is sent again', async t => {
  const s = await studio();
  t.after(s.close);
  const [first, second, third] = s.names as [string, string, string];
  assert.equal(await savePictures(s.url, { ...s, names: [first, second] }), true);
  fs.rmSync(path.join(s.dir, first));
  fs.rmSync(path.join(s.dir, third));
  assert.equal(await fetchPictures(s.url, { ...s, names: [first, third] }), 1);
  assert.equal(fs.readFileSync(path.join(s.dir, first), 'utf8'), first);
  assert.equal(fs.existsSync(path.join(s.dir, third)), false);
  s.said.length = 0;
  assert.equal(await savePictures(s.url, { ...s, names: [first, second] }), true);
  assert.deepEqual(s.said, []);
  // Taken again of the same page (`pnpm studio covers --all`).
  fs.writeFileSync(path.join(s.dir, first), 'again');
  assert.equal(await savePictures(s.url, { ...s, names: [first], taken: true }), true);
  assert.equal(s.store.get(first)!.toString(), 'again');
});
