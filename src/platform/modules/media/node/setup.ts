// `pnpm media setup`: the one-time step, done by whoever turns Media on. It goes as far as it can on its own, and stops at the
// first thing only a person can do, saying what and where. Run again, it carries on: each step looks at what's there
// before making anything. `--check` looks and makes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CONFIG_FILE, readConfig, writeConfig, type Config } from './config.ts';
import {
  accounts,
  createBucket,
  deployGateway,
  gatewayVersion,
  hasBucket,
  hasWorker,
  Stop,
  wrangler,
  type Wrangler,
} from './cloudflare.ts';
import { readAccess, testGateway } from './conformance.ts';
import { authorization, githubToken, pull, push } from './media.ts';

const WORKFLOW = '.github/workflows/media-cleanup.yml';
const WORKFLOW_SOURCE = new URL('../workflows/media-cleanup.yml', import.meta.url);

type Options = {
  /** Look, and make nothing. */
  check?: boolean;
  /** The Cloudflare account's ID, for someone with more than one. */
  account?: string;
  /** What to call the bucket and the gateway; the repository's name and "-media" otherwise. */
  name?: string;
  /** The address of a gateway already running somewhere, in place of one on Cloudflare. */
  gateway?: string;
  log?: (message: string) => void;
  run?: Wrangler;
  /** How long to wait for a new gateway to answer, in milliseconds. */
  patience?: number;
};

/** Sets Media up, or throws Stop with the next thing a person has to do. */
export async function setup(root: string, options: Options = {}) {
  const { check = false, log = console.log, run = wrangler, patience = 90_000 } = options;
  const done = (message: string) => log(`✓ ${message}`);
  // What `--check` finds missing: a run without it makes it.
  const todo = (what: string) => new Stop(what);

  const before = readConfig(root);
  const repository = await findRepository(root);
  done(`GitHub: ${repository.repo}, which you can push to`);
  // What the repository says wins, so a renamed one or a new default branch is put right by running setup again.
  let config: Config = {
    formatVersion: 1,
    gateway: '',
    visibility: 'private',
    keepDays: 30,
    ...before,
    ...repository,
  };
  const save = (next: Config) => {
    if (!check) writeConfig(root, next);
    config = next;
  };

  const elsewhere = options.gateway ?? (before?.gateway && !before.cloudflare ? before.gateway : undefined);
  if (elsewhere !== undefined) {
    const gateway = elsewhere.replace(/\/+$/, '');
    const moving = before?.gateway && before.gateway !== gateway ? before.gateway : undefined;
    if (moving && check) throw todo(`The studio uses ${moving}, not ${gateway}.`);
    // Every hosted file comes here first, since the old gateway may be the only place some are.
    if (moving) await pull(root, { gateway: moving, log });
    await tested(gateway, config.visibility, check, done);
    // The new gateway has none of the files the manifests list.
    if (moving) await push(root, { gateway, log, all: true });
    const { cloudflare: _, ...rest } = config;
    save({ ...rest, gateway });
  } else {
    const account = await findAccount({
      ...options,
      check,
      run,
      wanted: options.account ?? config.cloudflare?.account,
      todo,
    });
    done(`Cloudflare: signed in, using ${account.name}`);
    if (config.cloudflare?.account && config.cloudflare.account !== account.id)
      throw new Stop(
        `${CONFIG_FILE} says this studio’s media is in the account ${config.cloudflare.account}. Sign in to that one.`,
      );

    const name = options.name ?? `${slug(config.repo.split('/')[1]!)}-media`;
    const { bucket, worker } = config.cloudflare ?? { bucket: name, worker: name };
    const there = hasBucket(run, account.id, bucket);
    // Until the settings name them, a bucket or a gateway by this name is something else's, and cleanup deletes from its own.
    if (!config.cloudflare && (there || hasWorker(run, account.id, worker)))
      throw new Stop(
        `This Cloudflare account already has something named ${name}. Choose another name: pnpm media setup --name <name>`,
      );
    if (check && !there) throw todo('There’s no bucket for the media yet.');
    save({ ...config, cloudflare: { account: account.id, bucket, worker } });
    if (!there) createBucket(run, account.id, bucket);
    done(`Bucket: ${bucket}`);

    const version = gatewayVersion(config);
    const running = config.gateway ? await readAccess(config.gateway).catch(() => undefined) : undefined;
    if (running?.version !== version) {
      if (check)
        throw todo(config.gateway ? 'The gateway is out of date, or doesn’t answer.' : 'There’s no gateway yet.');
      log('  Deploying the gateway. A new one can take a minute to answer.');
      save({ ...config, gateway: deployGateway(run, config) });
      await answering(config.gateway, version, patience);
    }
    done(`Gateway: ${config.gateway}`);
    await tested(config.gateway, config.visibility, check, done);
  }

  // Files put in hosted-media/ before there was somewhere to keep them.
  if (!check) await push(root, { gateway: config.gateway, log });

  const workflow = path.join(root, WORKFLOW);
  if (!fs.existsSync(workflow)) {
    if (check) throw todo(`${WORKFLOW}, which deletes files nothing uses any more, is missing.`);
    fs.mkdirSync(path.dirname(workflow), { recursive: true });
    fs.copyFileSync(WORKFLOW_SOURCE, workflow);
  }
  done(`Cleanup: ${WORKFLOW}, weekly`);
}

// The repository on GitHub, as this machine's own credential sees it.
async function findRepository(root: string): Promise<{ repo: string; branch: string }> {
  let url = '';
  try {
    url = execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {}
  const repo = url.match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/)?.[1];
  if (!repo)
    throw new Stop(
      'Put this studio on GitHub first, as the remote "origin". Who can open the repository is who can open its media.',
    );
  const token = githubToken();
  if (!token) throw new Stop('Sign in to GitHub on this machine: gh auth login (get it at https://cli.github.com).');
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'design-studio-media',
    },
  });
  if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 404)
    throw new Error(`GitHub answered ${res.status} for ${repo}. Try again.`);
  const said = res.ok
    ? ((await res.json()) as { full_name: string; default_branch: string; permissions?: { push?: boolean } })
    : undefined;
  if (!said?.permissions?.push)
    throw new Stop(
      `Your GitHub sign-in can’t push to ${repo}. Use an account that can, or point "origin" at your own copy of the studio.`,
    );
  return { repo: said.full_name, branch: said.default_branch };
}

async function findAccount({
  check,
  run,
  wanted,
  todo,
}: {
  check: boolean;
  run: Wrangler;
  wanted?: string;
  todo: (what: string) => Stop;
}) {
  let found = accounts(run);
  if (!found) {
    if (check) throw todo('This machine isn’t signed in to Cloudflare.');
    // A link and a code to approve in any browser, so it works from a cloud agent as well as on this computer.
    run(['login', '--device'], { shown: true });
    found = accounts(run);
    if (!found)
      throw new Stop('Sign in to Cloudflare to go on. A free account is enough: https://dash.cloudflare.com/sign-up');
  }
  if (wanted) {
    const account = found.find(each => each.id === wanted);
    if (!account)
      throw new Stop(`This Cloudflare sign-in can’t reach the account ${wanted}. Sign in as someone who can.`);
    return account;
  }
  if (found.length === 1) return found[0]!;
  if (!found.length)
    throw new Stop('This Cloudflare sign-in has no account. Make one: https://dash.cloudflare.com/sign-up');
  throw new Stop(
    `Choose which Cloudflare account keeps the media: pnpm media setup --account <id>\n${found.map(each => `  ${each.id}  ${each.name}`).join('\n')}`,
  );
}

// A new address takes a moment to reach every part of Cloudflare, and so does a new version. Until it has, some requests
// get the old one, and the test that follows would blame the gateway for it, so several have to agree.
async function answering(gateway: string, version: string, patience: number) {
  const until = Date.now() + patience;
  let why = '';
  for (;;) {
    try {
      const answers = await Promise.all(Array.from({ length: 5 }, () => readAccess(gateway)));
      if (answers.every(answer => answer.version === version)) return;
      why = 'It still answers as the one before.';
    } catch (e) {
      why = (e as Error).message;
    }
    if (Date.now() > until)
      throw new Stop(
        `The gateway is deployed, but ${gateway} doesn’t answer here yet (${why}). Run \`pnpm media setup\` again in a few minutes. If it still doesn’t, this machine’s network may block it.`,
      );
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

async function tested(
  gateway: string,
  visibility: Config['visibility'],
  check: boolean,
  done: (message: string) => void,
) {
  // GitHub has just accepted this machine's sign-in (findRepository), so a gateway that doesn't was sent something else.
  const { read, write } = await readAccess(gateway, await authorization(gateway));
  if (!read || !write)
    throw new Stop(
      `GitHub accepts this machine’s sign-in, and the gateway doesn’t. That's how it goes in a cloud agent that keeps your real GitHub token out of its environment: give it one for ${new URL(gateway).host}. How: src/platform/modules/media/README.md, A cloud agent. Anywhere else, sign in again with gh auth login.`,
    );
  if (check) return done('Access: this machine can read and upload');
  const results = await testGateway(gateway, visibility);
  const failures = results.filter(result => result.problem);
  if (failures.length)
    throw new Error(
      `The gateway doesn’t do what Media needs:\n${failures.map(({ rule, problem }) => `  ✗ ${rule}. ${problem}`).join('\n')}`,
    );
  const untried = results.some(result => result.untried);
  done(
    `Test file: uploaded and read back${untried ? '. This network can’t check that others are refused; `pnpm media test` on a computer can' : ', and refused to anyone else'}`,
  );
}

// A bucket's name and a Worker's: lowercase letters, numbers and dashes.
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'studio';
