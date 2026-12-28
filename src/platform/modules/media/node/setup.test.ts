// Setup against a stand-in Cloudflare and GitHub, with the real gateway answering at the address it "deploys": it stops where a
// person is needed, carries on when run again, makes nothing twice, and never takes over something it didn't make. And
// `pnpm media test`'s rules: the real gateway passes, and one that's careless about each thing is caught.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import worker from '../gateway/worker.js';
import { Stop, type Wrangler } from './cloudflare.ts';
import { configProblems, readConfig } from './config.ts';
import { testGateway } from './conformance.ts';
import { setup } from './setup.ts';

process.env.GITHUB_TOKEN = 'mine';
delete process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
delete process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
// As on a computer, whatever network these tests run on.
delete process.env.HTTPS_PROXY;
delete process.env.https_proxy;

const REPO = 'someone/My.Studio';
const ACCOUNT = 'a'.repeat(32);
const ADDRESS = 'https://my-studio-media.someone.workers.dev';
Object.assign(globalThis, { caches: { default: { match: async () => undefined, put: async () => {} } } });

function bucket() {
  const objects = new Map<string, Buffer>();
  return {
    objects,
    head: async (key: string) => (objects.has(key) ? { size: objects.get(key)!.length, httpEtag: '"e"' } : null),
    get: async (key: string, { range }: { range?: Headers } = {}) => {
      const body = objects.get(key);
      if (!body) return null;
      const [, from = '0', to = body.length - 1] = /^bytes=(\d+)-(\d+)$/.exec(range?.get('range') ?? '') ?? [];
      const part = body.subarray(Number(from), Number(to) + 1);
      return {
        size: body.length,
        httpEtag: '"e"',
        body: part,
        range: { offset: Number(from), length: part.length },
      };
    },
    async put(key: string, body: BodyInit, { sha256 }: { sha256?: string } = {}) {
      const bytes = Buffer.from(await new Response(body).arrayBuffer());
      if (sha256 && crypto.createHash('sha256').update(bytes).digest('hex') !== sha256)
        throw new Error('hash mismatch');
      objects.set(key, bytes);
    },
    delete: async (key: string) => objects.delete(key),
    list: async ({ prefix }: { prefix: string }) => ({
      objects: [...objects]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, body]) => ({ key, size: body.length, uploaded: new Date(0) })),
      truncated: false,
    }),
  };
}

type Handler = (request: Request) => Promise<Response>;
/** The internet, for one test: GitHub, and whatever answers at each gateway address. */
function world(t: TestContext) {
  const gateways = new Map<string, Handler>();
  const permissions = { pull: true, push: true, admin: true };
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'api.github.com') {
      const known = url.pathname === `/repos/${REPO}` && request.headers.get('authorization') === 'Bearer mine';
      return known
        ? Response.json({ full_name: REPO, default_branch: 'trunk', private: true, permissions })
        : new Response('', { status: 404 });
    }
    const answer = gateways.get(url.origin);
    if (!answer) throw new TypeError('fetch failed');
    return answer(request);
  }) as typeof fetch;
  t.after(() => void (globalThis.fetch = real));
  return { gateways, permissions };
}

/** A Cloudflare account, as far as Wrangler shows it. */
function cloudflare(gateways: Map<string, Handler>) {
  const state = {
    signedIn: true,
    r2: true,
    subdomain: true,
    accounts: [{ id: ACCOUNT, name: 'Someone' }],
    buckets: new Map<string, ReturnType<typeof bucket>>(),
    workers: new Set<string>(),
    deploys: 0,
    calls: [] as string[],
  };
  const ok = (output = '') => ({ ok: true, output });
  const no = (output: string) => ({ ok: false, output });
  const run: Wrangler = args => {
    const said = args.join(' ');
    state.calls.push(said);
    if (said === 'whoami --json')
      return state.signedIn
        ? ok(JSON.stringify({ loggedIn: true, accounts: state.accounts }))
        : no('{"loggedIn":false}');
    if (args[0] === 'login') return no('');
    if (said.startsWith('r2 bucket info')) {
      if (!state.r2) return no('Please enable R2 through the Cloudflare Dashboard. [code: 10042]');
      return state.buckets.has(args[3]!) ? ok('name') : no('The specified bucket does not exist. [code: 10006]');
    }
    if (said.startsWith('r2 bucket create')) return state.buckets.set(args[3]!, bucket()), ok();
    if (said.startsWith('deployments list'))
      return state.workers.has(args[3]!) ? ok('[]') : no('This Worker does not exist. [code: 10007]');
    if (args[0] === 'deploy') {
      if (!state.subdomain) return no('You need to register a workers.dev subdomain before publishing');
      const config = JSON.parse(fs.readFileSync(args[args.indexOf('--config') + 1]!, 'utf8'));
      const env = { ...config.vars, MEDIA: state.buckets.get(config.r2_buckets[0].bucket_name) };
      state.workers.add(config.name);
      state.deploys++;
      const address = `https://${config.name}.someone.workers.dev`;
      gateways.set(address, request => worker.fetch(request, env));
      return ok(`Deployed\n  ${address}\nVersion 1`);
    }
    throw new Error(`Unexpected: wrangler ${said}`);
  };
  return { state, run };
}

function studio(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'media-setup-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['remote', 'add', 'origin', `git@github.com:${REPO}.git`], { cwd: root });
  return root;
}
const quiet = { log: () => {}, patience: 0 };

test('setup makes the bucket and the gateway, tests them, and does nothing twice', async t => {
  const { gateways } = world(t);
  const { state, run } = cloudflare(gateways);
  const root = studio(t);
  await assert.rejects(setup(root, { ...quiet, run, check: true }), /no bucket/);
  assert.equal(readConfig(root), undefined, '--check writes nothing');

  // Work someone put there before there was anywhere to keep it.
  fs.mkdirSync(path.join(root, 'src/thing/hosted-media'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/thing/hosted-media/clip.mp4'), 'a clip');

  await setup(root, { ...quiet, run });
  assert.deepEqual(readConfig(root), {
    formatVersion: 1,
    gateway: ADDRESS,
    visibility: 'private',
    keepDays: 30,
    repo: REPO,
    branch: 'trunk',
    cloudflare: { account: ACCOUNT, bucket: 'my-studio-media', worker: 'my-studio-media' },
  });
  const stored = [...state.buckets.get('my-studio-media')!.objects.keys()].filter(key => key !== 'keys/links');
  assert.equal(stored.length, 1, 'the clip, and not the test files');
  assert.ok(fs.existsSync(path.join(root, '.github/workflows/media-cleanup.yml')));

  await setup(root, { ...quiet, run });
  await setup(root, { ...quiet, run, check: true });
  assert.equal(state.deploys, 1);

  // A changed setting is a different gateway.
  const file = path.join(root, 'media.config.json');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"private"', '"public"'));
  await assert.rejects(setup(root, { ...quiet, run, check: true }), /out of date/);
  await setup(root, { ...quiet, run });
  assert.equal(state.deploys, 2);
});

test('setup stops at each thing only a person can do, and carries on from there', async t => {
  const { gateways, permissions } = world(t);
  const { state, run } = cloudflare(gateways);
  const root = studio(t);
  Object.assign(state, { signedIn: false, r2: false, subdomain: false });
  permissions.push = false;
  const stops = async (what: RegExp) => {
    const error = await setup(root, { ...quiet, run }).then(
      () => assert.fail('It went on'),
      (e: Error) => e,
    );
    assert.ok(error instanceof Stop, error.message);
    assert.match(error.message, what);
  };

  await stops(/can’t push to someone\/My\.Studio/);
  permissions.push = true;
  await stops(/Sign in to Cloudflare/);
  assert.ok(state.calls.includes('login --device'));
  state.signedIn = true;
  await stops(/Turn on R2.*dash\.cloudflare\.com\/a{32}\/r2/s);
  assert.equal(readConfig(root), undefined);
  state.r2 = true;
  await stops(/workers\.dev name.*onboarding/s);
  assert.equal(readConfig(root)!.gateway, '');
  state.subdomain = true;
  await setup(root, { ...quiet, run });
  assert.equal(readConfig(root)!.gateway, ADDRESS);
});

test('setup asks which account, and leaves alone what it didn’t make', async t => {
  const { gateways } = world(t);
  const { state, run } = cloudflare(gateways);
  const root = studio(t);
  state.accounts.push({ id: 'b'.repeat(32), name: 'Work' });
  await assert.rejects(setup(root, { ...quiet, run }), /--account <id>.*Someone.*Work/s);
  const options = { ...quiet, run, account: ACCOUNT };
  state.workers.add('my-studio-media');
  await assert.rejects(setup(root, options), /already has something named my-studio-media/);
  assert.equal(state.deploys, 0);
  assert.equal(state.buckets.size, 0);
  await setup(root, { ...options, name: 'studio-files' });
  assert.equal(readConfig(root)!.cloudflare!.bucket, 'studio-files');
  // From then on the account is the studio's own.
  await setup(root, { ...quiet, run });
  await assert.rejects(setup(root, { ...options, account: 'b'.repeat(32) }), /in the account a{32}/);
});

test('a studio moves to a gateway of its own with its files', async t => {
  const { gateways } = world(t);
  const { run } = cloudflare(gateways);
  const root = studio(t);
  await setup(root, { ...quiet, run });
  const folder = path.join(root, 'src/thing/hosted-media');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'clip.mp4'), 'a clip');
  const { push } = await import('./media.ts');
  await push(root, { ...quiet, gateway: ADDRESS });
  fs.rmSync(path.join(folder, 'clip.mp4'));

  const MEDIA = bucket();
  const env = { MEDIA, REPO, VISIBILITY: 'private', BRANCH: 'trunk' };
  gateways.set('https://media.example', request => worker.fetch(request, env));
  await setup(root, { ...quiet, run, gateway: 'https://media.example/' });
  const config = readConfig(root)!;
  assert.equal(config.gateway, 'https://media.example');
  assert.equal(config.cloudflare, undefined);
  assert.equal([...MEDIA.objects.keys()].filter(key => key.startsWith('sha256/')).length, 1);
  // Run again, it stays there without being told.
  await setup(root, { ...quiet, run, check: true });
});

test('the gateway test catches a careless gateway', async t => {
  const { gateways } = world(t);
  const gateway = 'https://media.example';
  const problems = async (
    change: (request: Request, env: Record<string, unknown>) => Response | undefined | Promise<Response | undefined>,
    visibility: 'private' | 'public' = 'private',
  ) => {
    const env = { MEDIA: bucket(), REPO, VISIBILITY: 'private' };
    gateways.set(gateway, async request => (await change(request, env)) ?? worker.fetch(request, env));
    return (await testGateway(gateway, visibility)).filter(result => result.problem).map(result => result.rule);
  };
  assert.deepEqual(await problems(() => undefined), []);
  assert.deepEqual(await problems(request => (request.url.endsWith('/access') ? new Response('hello') : undefined)), [
    'Says what a caller may do',
  ]);
  // Anyone may read a private studio's files.
  assert.deepEqual(
    await problems((request, env) => {
      const reads = request.method === 'GET' && request.url.includes('/files/');
      return reads ? worker.fetch(request, { ...env, VISIBILITY: 'public' }) : undefined;
    }),
    ['Refuses a reader who is unknown'],
  );
  assert.deepEqual(await problems(() => undefined, 'public'), ['Lets anyone read']);
  // Anyone may upload, and whatever they like.
  assert.deepEqual(
    await problems(async (request, env) => {
      if (request.method !== 'PUT' || !request.url.includes('/files/')) return undefined;
      const hash = request.url.split('/').at(-1)!;
      (env.MEDIA as ReturnType<typeof bucket>).objects.set(`sha256/${hash}`, Buffer.from(await request.arrayBuffer()));
      return new Response('', { status: 201 });
    }),
    ['Refuses an upload from someone unknown', 'Refuses bytes that aren’t the file named'],
  );
  // Plays from the start only, as a host that ignores range requests does.
  assert.deepEqual(
    await problems((request, env) =>
      request.url.includes('/play/') ? worker.fetch(new Request(request.url), env) : undefined,
    ),
    ['Plays a file on a published site'],
  );
  // The first picture of a page stays when it's taken again.
  assert.deepEqual(
    await problems(async (request, env) => {
      const key = new URL(request.url).pathname.slice(1);
      const kept = (env.MEDIA as ReturnType<typeof bucket>).objects.has(key);
      return request.method === 'PUT' && kept && key.startsWith('pictures/')
        ? new Response('', { status: 200 })
        : undefined;
    }),
    ['Keeps cards’ pictures, and replaces one'],
  );
  assert.deepEqual(
    await problems(request => (request.method === 'DELETE' ? new Response(null, { status: 204 }) : undefined)),
    ['Lists what’s stored, and deletes'],
  );
});

test('a network that adds the credential itself leaves the rules about strangers untried', async t => {
  const { gateways } = world(t);
  const env = { MEDIA: bucket(), REPO, VISIBILITY: 'private' };
  gateways.set('https://media.example', request => {
    const headers = new Headers(request.headers);
    headers.set('authorization', 'Bearer mine');
    return worker.fetch(new Request(request, { headers }), env);
  });
  const before = process.env.HTTPS_PROXY;
  t.after(() => void (before === undefined ? delete process.env.HTTPS_PROXY : (process.env.HTTPS_PROXY = before)));
  process.env.HTTPS_PROXY = 'http://127.0.0.1:9';
  const results = await testGateway('https://media.example', 'private');
  assert.deepEqual(
    results.filter(result => result.problem),
    [],
  );
  assert.equal(results.filter(result => result.untried).length, 2);
});

test('settings are checked, each problem as a sentence', () => {
  const good = { formatVersion: 1, gateway: '', repo: 'a/b', branch: 'main', visibility: 'private', keepDays: 30 };
  assert.deepEqual(configProblems(good), []);
  assert.equal(configProblems({ ...good, gateway: 'https://media.example/path' }).length, 1);
  assert.equal(configProblems({ ...good, gateway: 'http://media.example' }).length, 1);
  assert.equal(configProblems({ ...good, keepDays: 0, visibility: 'open' }).length, 2);
  assert.equal(configProblems({ ...good, bucket: 'x' }).length, 1);
  assert.equal(
    configProblems({ ...good, cloudflare: { account: ACCOUNT, bucket: 'Big', worker: 'ok-name' } }).length,
    1,
  );
});
