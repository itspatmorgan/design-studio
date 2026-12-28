// The gateway's access rules, with GitHub, the bucket and the Workers cache stood in: who may read, write, list and delete,
// and that a GitHub Actions OIDC token counts only when GitHub signed it, for this gateway, from this repository, and
// deletes only as the cleanup workflow on the default branch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const REPO = 'owner/studio';
const ORIGIN = 'https://media.example.workers.dev';
const HASH = 'a'.repeat(64);

globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };

function bucket() {
  const objects = new Map();
  return {
    objects,
    head: async key => (objects.has(key) ? { size: objects.get(key).length } : null),
    // As R2 answers: the part a Range header names, the whole object without one, and an error for a part it doesn't have.
    get: async (key, { range } = {}) => {
      const body = objects.get(key);
      if (!body) return null;
      const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range?.get('range') ?? '') ?? [];
      const offset = from ? Number(from) : to ? Math.max(0, body.length - Number(to)) : 0;
      const end = from && to ? Math.min(Number(to) + 1, body.length) : body.length;
      if (offset >= end) throw new Error('The requested range is not satisfiable (10039)');
      const part = body.subarray(offset, end);
      return { size: body.length, httpEtag: '"e"', body: part, range: { offset, length: part.length } };
    },
    put: async (key, body) => objects.set(key, new Uint8Array(await new Response(body).arrayBuffer())),
    delete: async key => objects.delete(key),
    list: async ({ prefix }) => ({
      objects: [...objects]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, body]) => ({ key, size: body.length, uploaded: new Date(0) })),
      truncated: false,
    }),
  };
}

// GitHub's answer for each token: its repository visibility and permissions, or no access.
let github = {};
let jwks = { keys: [] };
globalThis.fetch = async url => {
  if (String(url).endsWith('/.well-known/jwks')) return Response.json(jwks);
  return new Response('', { status: 404 });
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url) === `https://api.github.com/repos/${REPO}`) {
    const token = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '');
    return github[token] ? Response.json(github[token]) : new Response('', { status: 404 });
  }
  return realFetch(url, init);
};

function call(path, { token, method = 'GET', body, env = {} } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  if (body) headers['content-length'] = String(body.length);
  const request = new Request(`${ORIGIN}${path}`, { method, headers, body });
  return worker.fetch(request, { MEDIA: bucket(), REPO, VISIBILITY: 'private', VERSION: 'v1', ...env });
}

test('no credential: nothing in private mode, reading only in public mode', async () => {
  assert.equal((await call(`/files/${HASH}`)).status, 401);
  assert.deepEqual(await (await call('/access')).json(), {
    read: false,
    write: false,
    pictures: false,
    remove: false,
    public: false,
    version: 'v1',
  });
  const open = await (await call('/access', { env: { VISIBILITY: 'public' } })).json();
  assert.deepEqual(open, { read: true, write: false, pictures: false, remove: false, public: true, version: 'v1' });
});

test('a public repository needs push access to read; a private one needs read access', async () => {
  github = {
    owner: { private: false, permissions: { pull: true, push: true } },
    stranger: { private: false, permissions: { pull: true, push: false } },
  };
  assert.deepEqual(await (await call('/access', { token: 'owner' })).json(), {
    read: true,
    write: true,
    pictures: true,
    remove: false,
    public: false,
    version: 'v1',
  });
  assert.deepEqual(await (await call('/access', { token: 'stranger' })).json(), {
    read: false,
    write: false,
    pictures: false,
    remove: false,
    public: false,
    version: 'v1',
  });
  assert.equal((await call(`/files/${HASH}`, { token: 'stranger' })).status, 401);

  github = { reader: { private: true, permissions: { pull: true, push: false } } };
  assert.deepEqual(await (await call('/access', { token: 'reader' })).json(), {
    read: true,
    write: false,
    pictures: false,
    remove: false,
    public: false,
    version: 'v1',
  });
  assert.equal((await call(`/files/${HASH}`, { token: 'reader', method: 'PUT', body: 'abc' })).status, 403);
  assert.deepEqual(await (await call('/access', { token: 'unknown' })).json(), {
    read: false,
    write: false,
    pictures: false,
    remove: false,
    public: false,
    version: 'v1',
  });
});

test('an upload needs push access and is stored under its hash', async () => {
  github = { owner: { private: false, permissions: { pull: true, push: true } } };
  const MEDIA = bucket();
  const put = new Request(`${ORIGIN}/files/${HASH}`, {
    method: 'PUT',
    headers: { authorization: 'Bearer owner', 'content-length': '3' },
    body: 'abc',
  });
  assert.equal((await worker.fetch(put, { MEDIA, REPO, VISIBILITY: 'private' })).status, 201);
  assert.ok(MEDIA.objects.has(`sha256/${HASH}`));
});

async function actionsToken(claims, { sign = true } = {}) {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  jwks = { keys: [{ ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' }] };
  const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${part({ alg: 'RS256', kid: 'k1' })}.${part(claims)}`;
  const signature = sign
    ? Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(body))).toString(
        'base64url',
      )
    : 'AAAA';
  return `${body}.${signature}`;
}

const claims = {
  iss: 'https://token.actions.githubusercontent.com',
  aud: ORIGIN,
  repository: REPO,
  exp: Math.floor(Date.now() / 1000) + 300,
};

test('a GitHub Actions token reads only when signed, for this gateway, from this repository', async () => {
  const access = async token => (await call('/access', { token })).json();
  assert.deepEqual(await access(await actionsToken(claims)), {
    read: true,
    write: false,
    pictures: false,
    remove: false,
    public: false,
    version: 'v1',
  });
  assert.equal((await access(await actionsToken({ ...claims, repository: 'someone/fork' }))).read, false);
  assert.equal((await access(await actionsToken({ ...claims, aud: 'https://elsewhere.example' }))).read, false);
  assert.equal((await access(await actionsToken({ ...claims, exp: 1 }))).read, false);
  assert.equal((await access(await actionsToken(claims, { sign: false }))).read, false);
});

test('only an Admin lists and deletes; pushing to the repository is not enough', async () => {
  github = {
    admin: { private: true, permissions: { pull: true, push: true, admin: true } },
    writer: { private: true, permissions: { pull: true, push: true, admin: false } },
  };
  const MEDIA = bucket();
  MEDIA.objects.set(`sha256/${HASH}`, new Uint8Array([1, 2, 3]));
  const as = (token, method, path = `/files/${HASH}`) =>
    worker.fetch(new Request(`${ORIGIN}${path}`, { method, headers: { authorization: `Bearer ${token}` } }), {
      MEDIA,
      REPO,
      VISIBILITY: 'private',
    });
  assert.equal((await (await as('admin', 'GET', '/access')).json()).remove, true);
  assert.equal((await as('writer', 'GET', '/files')).status, 403);
  assert.equal((await as('writer', 'DELETE')).status, 403);
  assert.ok(MEDIA.objects.has(`sha256/${HASH}`));
  const listed = await (await as('admin', 'GET', '/files')).json();
  assert.deepEqual(listed, { files: [{ sha256: HASH, size: 3, uploaded: new Date(0).toISOString() }], cursor: null });
  assert.equal((await as('admin', 'DELETE')).status, 204);
  assert.ok(!MEDIA.objects.has(`sha256/${HASH}`));
});

test('a GitHub Actions token deletes only as the cleanup workflow, run from the default branch', async () => {
  const workflow = ref => `${REPO}/.github/workflows/media-cleanup.yml@${ref}`;
  const remove = async (extra, env) =>
    (await (await call('/access', { token: await actionsToken({ ...claims, ...extra }), env })).json()).remove;
  assert.equal(await remove({ ref: 'refs/heads/main', workflow_ref: workflow('refs/heads/main') }), true);
  // The same workflow from a branch, where anyone with push access could change what it deletes.
  assert.equal(await remove({ ref: 'refs/heads/feature', workflow_ref: workflow('refs/heads/feature') }), false);
  // Another workflow on the default branch, such as the deploy.
  assert.equal(
    await remove({ ref: 'refs/heads/main', workflow_ref: `${REPO}/.github/workflows/deploy.yml@refs/heads/main` }),
    false,
  );
  // A studio whose default branch isn't main says so (media.config.json "branch").
  assert.equal(
    await remove({ ref: 'refs/heads/trunk', workflow_ref: workflow('refs/heads/trunk') }, { BRANCH: 'trunk' }),
    true,
  );
  assert.equal(
    await remove({ ref: 'refs/heads/main', workflow_ref: workflow('refs/heads/main') }, { BRANCH: 'trunk' }),
    false,
  );
});

test('a workflow run from the default branch keeps pictures, never files; one a stranger can start keeps nothing', async () => {
  const run = async extra => (await call('/access', { token: await actionsToken({ ...claims, ...extra }) })).json();
  const at = ref => ({ ref, workflow_ref: `${REPO}/.github/workflows/publish.yml@${ref}` });
  const main = { ...at('refs/heads/main'), event_name: 'push' };
  assert.deepEqual(await run(main), {
    read: true,
    write: false,
    pictures: true,
    remove: false,
    public: false,
    version: 'v1',
  });
  assert.equal((await run({ ...at('refs/heads/feature'), event_name: 'push' })).pictures, false);
  assert.equal((await run({ ...at('refs/pull/1/merge'), event_name: 'pull_request' })).pictures, false);
  // These run on the default branch, started by anyone.
  assert.equal((await run({ ...main, event_name: 'pull_request_target' })).pictures, false);
  assert.equal((await run({ ...main, event_name: 'issue_comment' })).pictures, false);
  // Another repository's reusable workflow.
  assert.equal(
    (await run({ ...main, workflow_ref: 'someone/else/.github/workflows/publish.yml@refs/heads/main' })).pictures,
    false,
  );
});

test('a picture: writers keep and replace it, readers read it, and only an Admin lists and deletes', async () => {
  github = {
    admin: { private: true, permissions: { pull: true, push: true, admin: true } },
    writer: { private: true, permissions: { pull: true, push: true } },
    reader: { private: true, permissions: { pull: true, push: false } },
  };
  const MEDIA = bucket();
  const NAME = `${HASH}-darksmall.webp`;
  const as = (token, method, { path = `/pictures/${NAME}`, body } = {}) =>
    worker.fetch(
      new Request(`${ORIGIN}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body && { 'content-length': String(body.length) }) },
        body,
      }),
      { MEDIA, REPO, VISIBILITY: 'private' },
    );
  assert.equal((await as('reader', 'GET')).status, 404);
  assert.equal((await as('reader', 'PUT', { body: 'abc' })).status, 403);
  assert.equal((await as('unknown', 'GET')).status, 401);
  assert.equal((await as('writer', 'PUT', { body: 'abc' })).status, 201);
  assert.equal((await as('writer', 'PUT', { body: 'abcd' })).status, 201);
  assert.equal(MEDIA.objects.get(`pictures/${NAME}`).length, 4);
  assert.equal((await as('writer', 'PUT', { body: 'a'.repeat(4 * 1024 * 1024 + 1) })).status, 413);
  const read = await as('reader', 'GET');
  assert.equal(read.status, 200);
  assert.equal(read.headers.get('content-type'), 'image/webp');
  assert.equal((await as('writer', 'PUT', { path: '/pictures/anything.webp', body: 'abc' })).status, 404);
  assert.equal((await as('writer', 'GET', { path: '/pictures' })).status, 403);
  assert.equal((await as('writer', 'DELETE')).status, 403);
  assert.deepEqual(await (await as('admin', 'GET', { path: '/pictures' })).json(), {
    pictures: [{ name: NAME, size: 4, uploaded: new Date(0).toISOString() }],
    cursor: null,
  });
  assert.deepEqual((await (await as('admin', 'GET', { path: '/files' })).json()).files, [], 'not a file');
  assert.equal((await as('admin', 'DELETE')).status, 204);
  assert.equal(MEDIA.objects.size, 0);
});

test('a reader gets an address anyone can play a file at, whole or in part, until it is deleted', async () => {
  github = {
    reader: { private: true, permissions: { pull: true, push: false } },
    other: { private: true, permissions: { pull: true, push: false } },
  };
  const MEDIA = bucket();
  MEDIA.objects.set(`sha256/${HASH}`, new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  const get = (path, headers = {}, method = 'GET') =>
    worker.fetch(new Request(new URL(path, ORIGIN), { method, headers }), { MEDIA, REPO, VISIBILITY: 'private' });
  const link = async (token, name = `${HASH}.mp4`) => {
    const answer = await get(`/links/${name}`, { authorization: `Bearer ${token}` });
    return answer.ok ? (await answer.json()).address : answer.status;
  };
  assert.equal((await get(`/links/${HASH}.mp4`)).status, 401);
  assert.equal(await link('reader', `${'b'.repeat(64)}.mp4`), 404, 'only for a file that is here');
  const address = await link('reader');
  assert.ok(address.startsWith(`${ORIGIN}/play/`));
  assert.equal(await link('other'), address, 'the same each time, so a build changes only when the file does');

  const whole = await get(address);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('content-type'), 'video/mp4');
  assert.equal(whole.headers.get('content-length'), '10');
  assert.equal((await whole.arrayBuffer()).byteLength, 10);
  const parts = [
    ['bytes=0-1', 'bytes 0-1/10', [0, 1]],
    ['bytes=7-', 'bytes 7-9/10', [7, 8, 9]],
    ['bytes=-2', 'bytes 8-9/10', [8, 9]],
    ['bytes=8-100', 'bytes 8-9/10', [8, 9]],
  ];
  for (const [range, said, bytes] of parts) {
    const part = await get(address, { range });
    assert.equal(part.status, 206, range);
    assert.equal(part.headers.get('content-range'), said);
    assert.equal(part.headers.get('content-length'), String(bytes.length));
    assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], bytes);
  }
  const past = await get(address, { range: 'bytes=10-' });
  assert.equal(past.status, 416);
  assert.equal(past.headers.get('content-range'), 'bytes */10');
  assert.equal((await get(address, { range: 'bytes=0-1,4-5' })).status, 200, 'several parts at once: the whole file');
  const head = await get(address, {}, 'HEAD');
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal((await get(address, {}, 'DELETE')).status, 405);

  // The signature is for this file, played as this.
  assert.equal((await get(address.replace(/\/play\/[0-9a-f]{64}/, `/play/${'0'.repeat(64)}`))).status, 404);
  assert.equal((await get(address.replace('.mp4', '.html'))).status, 404);
  assert.equal((await get(address.replace(HASH, 'b'.repeat(64)))).status, 404);
  const page = await get(await link('reader', `${HASH}.html`));
  assert.equal(page.headers.get('content-type'), 'application/octet-stream', 'never a page');

  MEDIA.objects.delete(`sha256/${HASH}`);
  assert.equal((await get(address)).status, 404);
});
