// Media's round trip against a stand-in gateway: a hosted file is uploaded once, recorded in its folder's manifest and
// .gitignore, restored on pull, refused when it comes back different, and dropped from the manifest when deleted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { spawn } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { forget, hostedFolderOf, pull, push, readManifest, status, updateManifest } from './media.ts';

// The stand-in gateway's credential. A GitHub Actions job that may ask for an OIDC token (the build job, to pull hosted
// files) would otherwise send that first, which the stand-in doesn't know.
process.env.GITHUB_TOKEN = 'test-token';
delete process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
delete process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;

async function gateway(corrupt = false, onUpload = () => {}) {
  const store = new Map<string, Buffer>();
  const server = http.createServer(async (req, res) => {
    const hash = req.url!.replace('/files/', '');
    if (req.headers.authorization !== 'Bearer test-token') return res.writeHead(401).end();
    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = Buffer.concat(chunks);
      if (crypto.createHash('sha256').update(body).digest('hex') !== hash) return res.writeHead(400).end();
      store.set(hash, body);
      onUpload();
      return res.writeHead(201).end();
    }
    const stored = store.get(hash);
    if (!stored) return res.writeHead(404).end();
    const body = corrupt ? Buffer.from('not it') : stored;
    res.writeHead(200, { 'content-length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, store, close: () => server.close() };
}

function studio() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'media-test-'));
  const folder = path.join(root, 'src/prototypes/someone/demo/hosted-media');
  fs.mkdirSync(folder, { recursive: true });
  const clip = path.join(folder, 'clip.mp4');
  fs.writeFileSync(clip, crypto.randomBytes(200_000));
  return { root, folder, clip };
}

const quiet = () => {};

test('push uploads once, records the file and ignores it in Git; pull restores it', async t => {
  const gw = await gateway();
  t.after(gw.close);
  const { root, folder, clip } = studio();

  assert.deepEqual(
    (await status(root)).map(r => r.state),
    ['not uploaded'],
  );
  assert.equal(await push(root, { gateway: gw.url, log: quiet }), 1);
  assert.equal(await push(root, { gateway: gw.url, log: quiet }), 0, 'an unchanged file is not sent again');
  const entry = readManifest(folder).files['clip.mp4'];
  assert.equal(entry.size, 200_000);
  assert.equal(gw.store.size, 1);
  assert.ok(readManifest(folder).about, 'the manifest says what the folder is');
  assert.match(fs.readFileSync(path.join(folder, '.gitignore'), 'utf8'), /^\*$/m);

  const original = fs.readFileSync(clip);
  fs.rmSync(clip);
  assert.deepEqual(
    (await status(root)).map(r => r.state),
    ['missing here'],
  );
  assert.equal(await pull(root, { gateway: gw.url, log: quiet }), 1);
  assert.deepEqual(fs.readFileSync(clip), original);
  assert.deepEqual(
    (await status(root)).map(r => r.state),
    ['uploaded'],
  );
});

test('pull refuses a file that comes back different from its manifest', async t => {
  const good = await gateway();
  t.after(good.close);
  const { root, clip } = studio();
  await push(root, { gateway: good.url, log: quiet });
  const bad = await gateway(true);
  t.after(bad.close);
  for (const [hash, body] of good.store) bad.store.set(hash, body);
  fs.rmSync(clip);
  await assert.rejects(pull(root, { gateway: bad.url, log: quiet }), /different from its manifest/);
  assert.equal(fs.existsSync(clip), false);
});

test('a file over Cloudflare’s limit is named, and the rest still upload', async t => {
  const { root, folder, clip } = studio();
  const big = path.join(folder, 'a-big-one.mov');
  fs.writeFileSync(big, '');
  fs.truncateSync(big, 101_000_000);
  const gw = await gateway();
  t.after(gw.close);
  // Hangs up partway, as Cloudflare does.
  const real = globalThis.fetch;
  t.after(() => void (globalThis.fetch = real));
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const length = Number(new Headers(init?.headers).get('content-length'));
    if (init?.method === 'PUT' && length > 100_000_000) throw new TypeError('fetch failed');
    return real(url, init);
  }) as typeof fetch;
  await assert.rejects(push(root, { gateway: gw.url, log: quiet }), /Too big to upload: .*a-big-one\.mov.*100 MB/);
  assert.deepEqual(Object.keys(readManifest(folder).files), [path.basename(clip)]);
  await assert.rejects(
    pull(root, { gateway: 'http://127.0.0.1:9', log: quiet }).then(() =>
      push(root, { gateway: 'http://127.0.0.1:9', log: quiet, all: true }),
    ),
    /127\.0\.0\.1:9 doesn’t answer/,
  );
});

test('switching branches leaves files behind: old versions are replaced, new work never is', async t => {
  const gw = await gateway();
  t.after(gw.close);
  const { root, folder, clip } = studio();
  const options = { gateway: gw.url, log: quiet };
  const manifest = path.join(folder, 'media.json');
  const states = async () => (await status(root)).map(row => row.state);
  const [older, newer, mine] = ['older', 'newer version', 'mine alone'];
  fs.writeFileSync(clip, older);
  await push(root, options);
  const before = fs.readFileSync(manifest, 'utf8');
  fs.writeFileSync(clip, newer);
  await push(root, options);

  // To the branch with the older version, and back.
  const after = fs.readFileSync(manifest, 'utf8');
  fs.writeFileSync(manifest, before);
  assert.deepEqual(await states(), ['out of date']);
  assert.equal(await push(root, options), 0);
  assert.equal(fs.readFileSync(manifest, 'utf8'), before, 'the old branch keeps its version');
  await pull(root, options);
  assert.equal(fs.readFileSync(clip, 'utf8'), older);

  // To a branch without the file.
  fs.rmSync(manifest);
  assert.deepEqual(await states(), ['left over']);
  await push(root, options);
  assert.deepEqual(readManifest(folder).files, {});
  await push(root, options, [clip]);
  assert.deepEqual(await states(), ['uploaded'], 'saving or naming it adds it');

  // Changed while the dev server was off.
  fs.writeFileSync(manifest, after);
  fs.writeFileSync(clip, mine);
  assert.deepEqual(await states(), ['changed here']);
  assert.equal(await pull(root, options), 0);
  assert.equal(fs.readFileSync(clip, 'utf8'), mine);
  await push(root, options);
  assert.deepEqual(await states(), ['uploaded']);
});

test('deleting a hosted file drops it from the manifest; the manifest and .gitignore are not hosted files', async t => {
  const gw = await gateway();
  t.after(gw.close);
  const { root, folder, clip } = studio();
  await push(root, { gateway: gw.url, log: quiet });
  assert.equal(hostedFolderOf(path.join(folder, 'media.json')), undefined);
  assert.equal(hostedFolderOf(path.join(folder, '.gitignore')), undefined);
  assert.equal(hostedFolderOf(clip), folder);
  fs.rmSync(clip);
  assert.equal(forget(clip), true);
  assert.deepEqual(readManifest(folder).files, {});
});

test('a push keeps what another writer changes in the manifest while it uploads', async t => {
  const { root, folder, clip } = studio();
  const gone = path.join(folder, 'gone.mp4');
  const other = { sha256: 'a'.repeat(64), size: 1 };
  fs.writeFileSync(path.join(folder, 'media.json'), JSON.stringify({ files: { 'gone.mp4': other } }));
  const gw = await gateway(false, () => {
    updateManifest(folder, files => Boolean((files['other.mp4'] = other)));
    forget(gone);
  });
  t.after(gw.close);
  await push(root, { gateway: gw.url, log: quiet });
  const { files } = readManifest(folder);
  assert.deepEqual(Object.keys(files), ['clip.mp4', 'other.mp4']);
  assert.equal(files['clip.mp4'].size, fs.statSync(clip).size);
  assert.deepEqual(files['other.mp4'], other);
});

test('a file deleted while it uploads is not recorded', async t => {
  const { root, folder, clip } = studio();
  const gw = await gateway(false, () => fs.rmSync(clip));
  t.after(gw.close);
  await push(root, { gateway: gw.url, log: quiet });
  assert.deepEqual(readManifest(folder).files, {});
});

test('processes changing one manifest at once keep every entry, and a lock left behind is cleared', async () => {
  const { folder } = studio();
  const lock = path.join(folder, '.media.json.lock');
  fs.writeFileSync(lock, '');
  fs.utimesSync(lock, new Date(0), new Date(0));
  assert.equal(
    updateManifest(folder, files => Boolean((files.first = { sha256: 'a', size: 1 }))),
    true,
  );
  const script = `
    const { updateManifest } = await import(${JSON.stringify(new URL('./media.ts', import.meta.url).href)});
    const [folder, writer] = process.argv.slice(1);
    for (let i = 0; i < 50; i++) updateManifest(folder, files => Boolean((files[writer + i] = { sha256: 'a', size: 1 })));
  `;
  const codes = await Promise.all(
    ['a', 'b', 'c'].map(
      writer =>
        new Promise(resolve =>
          spawn(
            process.execPath,
            [
              ...process.execArgv.filter(a => !a.startsWith('--test')),
              '--input-type=module',
              '-e',
              script,
              folder,
              writer,
            ],
            { stdio: 'inherit' },
          ).on('exit', resolve),
        ),
    ),
  );
  assert.deepEqual(codes, [0, 0, 0]);
  assert.equal(Object.keys(readManifest(folder).files).length, 151);
  assert.equal(fs.existsSync(lock), false);
});

test('hosted files keep Media from being turned off; an empty studio does not', async t => {
  const { default: uses } = await import('../uses.ts');
  const gw = await gateway();
  t.after(gw.close);
  const { root } = studio();
  assert.deepEqual(uses({ root }), [], 'files not uploaded yet are not hosted');
  await push(root, { gateway: gw.url, log: quiet });
  const [reason] = uses({ root });
  assert.match(reason, /hosts 1 file in src\/prototypes\/someone\/demo\/hosted-media/);
});

test('files that are alike in one folder all arrive', async t => {
  const gw = await gateway();
  t.after(gw.close);
  const { root, folder, clip } = studio();
  const names = Array.from({ length: 8 }, (_, i) => path.join(folder, `same-${i}.mp4`));
  for (const file of names) fs.copyFileSync(clip, file);
  await push(root, { gateway: gw.url, log: quiet });
  for (const file of names) fs.rmSync(file);
  assert.equal(await pull(root, { gateway: gw.url, log: quiet }), names.length);
  for (const file of names) assert.deepEqual(fs.readFileSync(file), fs.readFileSync(clip));
  assert.deepEqual(
    fs.readdirSync(folder).filter(name => name.startsWith('.media-')),
    [],
  );
});
