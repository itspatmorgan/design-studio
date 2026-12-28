// Which hosted files a build leaves to the gateway, and which it carries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { publishedAddress } from './links.ts';

test('video, sound and files too big for a site play from the gateway; the rest go with the site', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-media-links-'));
  const folder = path.join(root, 'src/thing/hosted-media');
  fs.mkdirSync(path.join(folder, 'takes'), { recursive: true });
  let status = 200;
  const server = http.createServer((req, res) => {
    res.writeHead(status).end(JSON.stringify({ address: `https://media.example${req.url}` }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const gateway = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const files: Record<string, { sha256: string; size: number }> = {};
  const host = (name: string, bytes: Buffer) => {
    fs.writeFileSync(path.join(folder, name), bytes);
    files[name] = { sha256: crypto.createHash('sha256').update(bytes).digest('hex'), size: bytes.length };
    fs.writeFileSync(path.join(folder, 'media.json'), JSON.stringify({ files }));
  };
  const address = (name: string) => publishedAddress(gateway, path.join(folder, name));
  host('takes/one.MP4', Buffer.from('a clip'));
  host('photo.png', Buffer.from('a photo'));
  host('scan.glb', Buffer.alloc(25 * 1000 * 1000 + 1));
  assert.equal(await address('takes/one.MP4'), `https://media.example/links/${files['takes/one.MP4']!.sha256}.mp4`);
  assert.equal(await address('scan.glb'), `https://media.example/links/${files['scan.glb']!.sha256}.glb`);
  assert.equal(await address('photo.png'), undefined);
  assert.equal(await publishedAddress(gateway, path.join(root, 'src/thing/clip.mp4')), undefined, 'not a hosted file');

  status = 401;
  await assert.rejects(address('takes/one.MP4'), /no address to publish one\.MP4 at: 401/);
  // A version the bucket doesn't have can only be carried.
  fs.writeFileSync(path.join(folder, 'takes/one.MP4'), 'a newer clip');
  assert.equal(await address('takes/one.MP4'), undefined);
});
